package search

import (
	"strings"
	"testing"
)

const fixture = `{"type":"doc","content":[
 {"type":"paragraph","content":[{"type":"text","text":"Hel"},{"type":"text","marks":[{"type":"bold"}],"text":"lo"},{"type":"text","text":" Ｗｏｒｌｄ"}]},
 {"type":"paragraph","content":[{"type":"text","text":"second block"}]},
 {"type":"table","content":[{"type":"tableRow","content":[{"type":"tableCell","attrs":{"colspan":1,"colwidth":null},"content":[{"type":"paragraph","content":[{"type":"text","text":"cell text"}]}]}]}]},
 {"type":"image","attrs":{"src":"/api/v1/workspaces/demo/files/x.png","name":"example.png","uploadId":"up-123"}},
 {"type":"youtubeEmbed","attrs":{"url":"https://www.youtube.com/watch?v=abc"}},
 {"type":"calendarNode","attrs":{"date":"2026-07-15","title":"Team sync","description":"Weekly planning"}},
 {"type":"locationNode","attrs":{"lat":25.033,"lng":121.5654,"name":"Taipei 101","address":"信義區","zoom":15}},
 {"type":"locationNode","attrs":{"lat":null,"lng":null,"name":"Somewhere","address":""}},
 {"type":"tagsNode","attrs":{"tags":["Work","#urgent","work","  旅行 "]}},
 {"type":"googleMapNode","attrs":{"title":"Trip","markers":[{"id":"m1","lat":35.68,"lng":139.76,"name":"Tokyo Station","note":"meet here"}]}},
 {"type":"googlePlacesNode","attrs":{"query":"coffee","places":[{"id":"p1","displayName":{"text":"Cafe A"},"formattedAddress":"Main St","location":{"latitude":1.5,"longitude":2.5}}]}},
 {"type":"googleDirectionsNode","attrs":{"waypoints":[{"id":"w1","lat":10,"lng":20,"name":"Start"}],"result":null}},
 {"type":"subPage","attrs":{"noteId":"n-secret-id","title":"Sub note"}}
]}`

func TestExtract(t *testing.T) {
	idx := Extract("ws", "n1", "My Title", fixture, []string{"Comment BODY"})

	for _, want := range []string{
		"my title", "hello world", "second block", "cell text", "example.png",
		"team sync", "weekly planning", "2026-07-15", "taipei 101", "信義區", "somewhere",
		"urgent", "旅行", "trip", "tokyo station", "meet here", "coffee", "cafe a", "main st",
		"start", "sub note", "comment body",
	} {
		if !strings.Contains(idx.Body, want) {
			t.Errorf("body missing %q:\n%s", want, idx.Body)
		}
	}
	for _, unwanted := range []string{"up-123", "youtube", "/api/v1", "n-secret-id", "bold", "paragraph", "colspan", "hel lo", "second blockcell"} {
		if strings.Contains(idx.Body, unwanted) {
			t.Errorf("body should not contain %q:\n%s", unwanted, idx.Body)
		}
	}

	var tags []string
	for _, tg := range idx.Tags {
		if tg.WorkspaceID != "ws" || tg.NoteID != "n1" {
			t.Errorf("tag ids not set: %+v", tg)
		}
		tags = append(tags, tg.Tag+"="+tg.TagNorm)
	}
	if got := strings.Join(tags, ","); got != "Work=work,urgent=urgent,旅行=旅行" {
		t.Errorf("tags: %s", got)
	}

	if len(idx.Locations) != 4 {
		t.Fatalf("locations: %+v", idx.Locations)
	}
	want := []struct {
		source   string
		name     string
		lat, lng float64
	}{
		{"locationNode", "Taipei 101", 25.033, 121.5654},
		{"googleMapNode", "Tokyo Station", 35.68, 139.76},
		{"googlePlacesNode", "Cafe A", 1.5, 2.5},
		{"googleDirectionsNode", "Start", 10, 20},
	}
	for i, w := range want {
		l := idx.Locations[i]
		if l.Source != w.source || l.Name != w.name || l.Lat != w.lat || l.Lng != w.lng || l.Seq != i || l.NoteID != "n1" {
			t.Errorf("location %d: %+v, want %+v", i, l, w)
		}
	}
}

func TestExtractInvalidJSONFallsBackToText(t *testing.T) {
	idx := Extract("ws", "n1", "", "plain *markdown* text", nil)
	if !strings.Contains(idx.Body, "plain *markdown* text") {
		t.Fatalf("body: %q", idx.Body)
	}
}

func TestExtractRejectsOutOfRangeCoordinates(t *testing.T) {
	idx := Extract("ws", "n1", "", `{"type":"doc","content":[{"type":"locationNode","attrs":{"lat":95,"lng":10,"name":"Bad"}}]}`, nil)
	if len(idx.Locations) != 0 || !strings.Contains(idx.Body, "bad") {
		t.Fatalf("got %+v", idx)
	}
}

func TestNormalize(t *testing.T) {
	if got := Normalize("  Ａｂｃ\n\tDEF  "); got != "abc def" {
		t.Errorf("Normalize: %q", got)
	}
	if got := NormalizeTag(" ##Ｔａｇ "); got != "tag" {
		t.Errorf("NormalizeTag: %q", got)
	}
	if got := Terms("  foo  BAR "); len(got) != 2 || got[0] != "foo" || got[1] != "bar" {
		t.Errorf("Terms: %q", got)
	}
	if Terms("   ") != nil {
		t.Error("blank query should have no terms")
	}
}

func TestExtractBlockFacets(t *testing.T) {
	idx := Extract("ws", "n1", "", `{"type":"doc","content":[
	 {"type":"calendarNode","attrs":{"date":"2026-07-15","title":"Team sync"}},
	 {"type":"calendarNode","attrs":{"date":"not a date","title":"Bad"}},
	 {"type":"calendarNode","attrs":{"date":null,"title":"Undated"}},
	 {"type":"ratingNode","attrs":{"rating":4.5,"maxRating":5,"label":"Food"}},
	 {"type":"ratingNode","attrs":{"rating":8,"maxRating":10,"label":""}},
	 {"type":"ratingNode","attrs":{"rating":0,"maxRating":5,"label":""}},
	 {"type":"taskList","content":[
	  {"type":"taskItem","attrs":{"checked":true},"content":[{"type":"paragraph","content":[{"type":"text","text":"done"}]}]},
	  {"type":"taskItem","attrs":{"checked":false},"content":[{"type":"paragraph"}]},
	  {"type":"taskItem","attrs":{"checked":false},"content":[{"type":"paragraph"}]}
	 ]}
	]}`, nil)

	if len(idx.Events) != 1 || idx.Events[0].Date != "2026-07-15" || idx.Events[0].Title != "Team sync" || idx.Events[0].NoteID != "n1" {
		t.Errorf("events: %+v", idx.Events)
	}
	if len(idx.Ratings) != 2 || idx.Ratings[0].Rating != 4.5 || idx.Ratings[1].MaxRating != 10 || idx.Ratings[1].Seq != 1 {
		t.Errorf("ratings (the unrated 0 one must be skipped): %+v", idx.Ratings)
	}
	if idx.TasksOpen != 2 || idx.TasksDone != 1 {
		t.Errorf("tasks: open %d done %d", idx.TasksOpen, idx.TasksDone)
	}

	counts := map[string]int{}
	for _, b := range idx.Blocks {
		counts[b.Type] = b.Count
	}
	if counts["calendarNode"] != 3 || counts["ratingNode"] != 3 || counts["taskItem"] != 3 || counts["taskList"] != 1 || counts["paragraph"] != 3 {
		t.Errorf("blocks: %+v", idx.Blocks)
	}
	if _, ok := counts["doc"]; ok {
		t.Error("doc should not count as a block")
	}
	if _, ok := counts["text"]; ok {
		t.Error("text should not count as a block")
	}
	// The text of these blocks is still searchable.
	if !strings.Contains(idx.Body, "team sync") || !strings.Contains(idx.Body, "food") || !strings.Contains(idx.Body, "done") {
		t.Errorf("body: %s", idx.Body)
	}
}

func TestExtractEventTimes(t *testing.T) {
	for _, c := range []struct{ name, attrs, want string }{
		{"all day", `"date":"2026-07-15"`, "2026-07-15|2026-07-15||"},
		{"unset times", `"date":"2026-07-15","endDate":null,"startTime":null,"endTime":null`, "2026-07-15|2026-07-15||"},
		{"timed", `"date":"2026-07-15","startTime":"09:30","endTime":"10:45"`, "2026-07-15|2026-07-15|09:30|10:45"},
		{"open-ended", `"date":"2026-07-15","startTime":"09:30"`, "2026-07-15|2026-07-15|09:30|"},
		{"several days", `"date":"2026-07-15","endDate":"2026-07-17","startTime":"22:00","endTime":"06:00"`, "2026-07-15|2026-07-17|22:00|06:00"},
		{"end before start", `"date":"2026-07-15","endDate":"2026-07-14","startTime":"09:30","endTime":"08:00"`, "2026-07-15|2026-07-15|09:30|"},
		{"invalid times", `"date":"2026-07-15","endDate":"soon","startTime":"9:5","endTime":"10:00"`, "2026-07-15|2026-07-15||"},
	} {
		idx := Extract("ws", "n1", "", `{"type":"doc","content":[{"type":"calendarNode","attrs":{`+c.attrs+`}}]}`, nil)
		if len(idx.Events) != 1 {
			t.Errorf("%s: events: %+v", c.name, idx.Events)
			continue
		}
		e := idx.Events[0]
		if got := strings.Join([]string{e.Date, e.EndDate, e.StartTime, e.EndTime}, "|"); got != c.want {
			t.Errorf("%s: got %s, want %s", c.name, got, c.want)
		}
	}
}

func TestExtractViewRefs(t *testing.T) {
	idx := Extract("ws", "n1", "", `{"type":"doc","content":[
	 {"type":"viewNode","attrs":{"viewId":"v1","viewType":"map","name":"Trip"}},
	 {"type":"viewNode","attrs":{"viewId":"v2","viewType":"kanban"}},
	 {"type":"viewNode","attrs":{"viewId":"v1","viewType":"map"}},
	 {"type":"viewNode","attrs":{"viewId":null,"pick":true}}
	]}`, nil)

	if len(idx.ViewRefs) != 2 || idx.ViewRefs[0].ViewID != "v1" || idx.ViewRefs[1].ViewID != "v2" {
		t.Fatalf("view refs (a repeated view once, a block without a view skipped): %+v", idx.ViewRefs)
	}
	if r := idx.ViewRefs[0]; r.WorkspaceID != "ws" || r.NoteID != "n1" {
		t.Errorf("view ref ids: %+v", r)
	}
}
