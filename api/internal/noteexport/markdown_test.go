package noteexport

import (
	"strings"
	"testing"

	"github.com/notomate/notomate/internal/util"
)

var testLinks = Links{
	URL:  func(u string) string { return strings.Replace(u, "/files/", "local/", 1) },
	Note: func(id string) string { return map[string]string{"n2": "Sub%20page.md"}[id] },
	View: func(id string) string { return map[string]string{"v1": "../views/Board.json"}[id] },
}

func TestMarkdown(t *testing.T) {
	text := func(s, marks string) string {
		return `{"type":"text","text":"` + s + `","marks":[` + marks + `]}`
	}
	p := func(inner string) string { return `{"type":"paragraph","content":[` + inner + `]}` }
	for name, c := range map[string]struct{ in, want string }{
		"paragraphs":   {p(text("one", "")) + "," + p("") + "," + p(text("two", "")), "one\n\ntwo"},
		"marks":        {p(text("a ", `{"type":"bold"}`) + "," + text("b", `{"type":"italic"},{"type":"strike"}`) + "," + text("c`d", `{"type":"code"}`)), "**a** *~~b~~*`` c`d ``"},
		"link to file": {p(text("doc", `{"type":"link","attrs":{"href":"/files/a b.pdf"}}`)), "[doc](<local/a b.pdf>)"},
		"escaping":     {p(text("2 * 3 [x] snake_case _y_ <b>", "")), `2 \* 3 \[x\] snake_case \_y\_ \<b>`},
		"line starts":  {p(text("# not a title", "")) + "," + p(text("1. not a list", "")) + "," + p(text("- nor this", "")), "\\# not a title\n\n1\\. not a list\n\n\\- nor this"},
		"hard break":   {p(text("a", "") + `,{"type":"hardBreak"},` + text("b", "")), "a\\\nb"},
		"heading":      {`{"type":"heading","attrs":{"level":2},"content":[` + text("Plan", "") + `]}`, "## Plan"},
		"nested lists": {`{"type":"bulletList","content":[{"type":"listItem","content":[` + p(text("a", "")) + `,{"type":"orderedList","attrs":{"start":3},"content":[{"type":"listItem","content":[` + p(text("b", "")) + `]},{"type":"listItem","content":[` + p(text("c", "")) + `]}]}]},{"type":"listItem","content":[` + p(text("d", "")) + `]}]}`, "- a\n  3. b\n  4. c\n- d"},
		"to-dos":       {`{"type":"taskList","content":[{"type":"taskItem","attrs":{"checked":true},"content":[` + p(text("done", "")) + `]},{"type":"taskItem","content":[` + p(text("open", "")) + `]}]}`, "- [x] done\n- [ ] open"},
		"quote":        {`{"type":"blockquote","content":[` + p(text("a", "")) + `,` + p(text("b", "")) + `]}`, "> a\n>\n> b"},
		"code":         {"{\"type\":\"codeBlock\",\"attrs\":{\"language\":\"md\"},\"content\":[{\"type\":\"text\",\"text\":\"```\\n*x*\"}]}", "````md\n```\n*x*\n````"},
		"table":        {`{"type":"table","content":[{"type":"tableRow","content":[{"type":"tableHeader","content":[` + p(text("H", "")) + `]},{"type":"tableHeader","content":[` + p("") + `]}]},{"type":"tableRow","content":[{"type":"tableCell","content":[` + p(text("a|b", "")) + `]},{"type":"tableCell","content":[` + p(text("c", "")) + `,` + p(text("d", "")) + `]}]}]}`, "| H |  |\n| --- | --- |\n| a\\|b | c<br>d |"},
		"media":        {`{"type":"image","attrs":{"src":"/files/a.png","alt":"cat"}},{"type":"attachment","attrs":{"src":"/files/b.pdf","name":"b.pdf"}},{"type":"image","attrs":{}}`, "![cat](local/a.png)\n\n[b.pdf](local/b.pdf)"},
		"embeds":       {`{"type":"youtubeEmbed","attrs":{"url":"https://youtu.be/x"}},{"type":"viewNode","attrs":{"viewId":"v1","name":"Board"}},{"type":"subPage","attrs":{"noteId":"n2","title":"Sub page"}},{"type":"subPage","attrs":{"noteId":"gone","title":"Gone"}}`, "<https://youtu.be/x>\n\n[Board](../views/Board.json)\n\n[Sub page](Sub%20page.md)\n\nGone"},
		"facts":        {`{"type":"tagsNode","attrs":{"tags":["trip","two words"]}},{"type":"calendarNode","attrs":{"title":"Fly","date":"2026-01-02","startTime":"09:00","endTime":"11:00"}},{"type":"ratingNode","attrs":{"rating":4,"maxRating":5,"label":"Food"}},{"type":"locationNode","attrs":{"name":"Station","lat":35.68,"lng":139.76}}`, "\\#trip #two-words\n\n**Fly**: 2026-01-02 09:00 – 11:00\n\nFood: 4/5\n\n[Station](https://www.openstreetmap.org/?mlat=35.68&mlon=139.76)"},
		"toggle":       {`{"type":"details","content":[{"type":"detailsSummary","content":[` + text("More", "") + `]},{"type":"detailsContent","content":[` + p(text("inside", "")) + `]}]}`, "<details>\n<summary>More</summary>\n\ninside\n\n</details>"},
		"unknown node": {`{"type":"futureNode","content":[` + p(text("kept", "")) + `]}`, "kept"},
	} {
		if got := Markdown(`{"type":"doc","content":[`+c.in+`]}`, testLinks); got != c.want {
			t.Errorf("%s:\n got %q\nwant %q", name, got, c.want)
		}
	}
	if got := Markdown("plain text", testLinks); got != "plain text" {
		t.Errorf("content that isn't JSON: %q", got)
	}
}

// What is exported reads back as the same note.
func TestMarkdownRoundTrip(t *testing.T) {
	const md = "# Title\n\nSome **bold** and *italic* with `code`.\n\n- a\n- b\n\n1. one\n2. two\n\n> quoted\n\n```go\nx := 1\n```\n\n| A | B |\n| --- | --- |\n| 1 | 2 |"
	tiptap, err := util.MarkdownToTipTap(md)
	if err != nil {
		t.Fatal(err)
	}
	if got := Markdown(tiptap, testLinks); got != md {
		t.Errorf("got:\n%s", got)
	}
}
