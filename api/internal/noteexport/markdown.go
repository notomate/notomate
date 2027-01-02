package noteexport

import (
	"encoding/json"
	"fmt"
	"regexp"
	"strconv"
	"strings"
)

type mark struct {
	Type  string         `json:"type"`
	Attrs map[string]any `json:"attrs"`
}

type node struct {
	Type    string         `json:"type"`
	Text    string         `json:"text"`
	Attrs   map[string]any `json:"attrs"`
	Marks   []mark         `json:"marks"`
	Content []node         `json:"content"`
}

// Links says where the things a note points at are, relative to the note.
// Each returns "" for one that isn't exported.
type Links struct {
	// URL maps a link or media address; it returns the address itself when it
	// is not of an exported file.
	URL  func(url string) string
	Note func(id string) string
	View func(id string) string
}

// Markdown converts a note's TipTap JSON. Content that isn't JSON is kept as is.
func Markdown(content string, links Links) string {
	if strings.TrimSpace(content) == "" {
		return ""
	}
	var doc node
	// Decode reads the first value only: old notes may hold duplicated content.
	if err := json.NewDecoder(strings.NewReader(content)).Decode(&doc); err != nil {
		return content
	}
	return converter{links}.blocks(doc.Content)
}

type converter struct{ links Links }

func (c converter) blocks(nodes []node) string {
	parts := make([]string, 0, len(nodes))
	for _, n := range nodes {
		if s := c.block(n); s != "" {
			parts = append(parts, s)
		}
	}
	return strings.Join(parts, "\n\n")
}

func (c converter) block(n node) string {
	attr := func(key string) string { return str(n.Attrs[key]) }
	switch n.Type {
	case "paragraph":
		return escapeLineStart(c.inline(n.Content))
	case "heading":
		level, _ := n.Attrs["level"].(float64)
		return strings.Repeat("#", min(max(int(level), 1), 6)) + " " + oneLine(c.inline(n.Content))
	case "bulletList":
		return c.list(n, func(int, node) string { return "- " })
	case "orderedList":
		start := 1
		if s, ok := n.Attrs["start"].(float64); ok {
			start = int(s)
		}
		return c.list(n, func(i int, _ node) string { return strconv.Itoa(start+i) + ". " })
	case "taskList":
		return c.list(n, func(_ int, item node) string {
			if done, _ := item.Attrs["checked"].(bool); done {
				return "- [x] "
			}
			return "- [ ] "
		})
	case "blockquote":
		return prefixLines(c.blocks(n.Content), "> ", "> ")
	case "callout":
		body := c.blocks(n.Content)
		if icon := attr("icon"); icon != "" {
			body = icon + " " + body
		}
		return prefixLines(body, "> ", "> ")
	case "details":
		var summary, body string
		for _, child := range n.Content {
			if child.Type == "detailsSummary" {
				summary = oneLine(c.inline(child.Content))
			} else {
				body = c.blocks(child.Content)
			}
		}
		return "<details>\n<summary>" + summary + "</summary>\n\n" + body + "\n\n</details>"
	case "codeBlock":
		var text strings.Builder
		for _, t := range n.Content {
			text.WriteString(t.Text)
		}
		fence := "```"
		for strings.Contains(text.String(), fence) {
			fence += "`"
		}
		return fence + attr("language") + "\n" + text.String() + "\n" + fence
	case "horizontalRule":
		return "---"
	case "table":
		return c.table(n)
	case "image":
		return c.media("image", attr("src"), first(attr("alt"), attr("name")))
	case "video", "audio", "attachment":
		return c.media(n.Type, attr("src"), attr("name"))
	case "carouselNode":
		var items []string
		for _, item := range objects(n.Attrs["items"]) {
			if s := c.media(str(item["type"]), str(item["src"]), str(item["name"])); s != "" {
				items = append(items, s)
			}
		}
		return strings.Join(items, "\n\n")
	case "youtubeEmbed", "threadsEmbed", "instagramEmbed", "facebookEmbed", "xEmbed", "tiktokEmbed":
		return autolink(attr("url"))
	case "wikipediaNode":
		article, _ := n.Attrs["article"].(map[string]any)
		return link(str(article["title"]), str(article["url"]))
	case "tagsNode":
		tags, _ := n.Attrs["tags"].([]any)
		var out []string
		for _, t := range tags {
			if s := str(t); s != "" {
				out = append(out, "#"+strings.ReplaceAll(strings.TrimLeft(s, "#"), " ", "-"))
			}
		}
		if len(out) == 0 {
			return ""
		}
		// Escaped, or a first tag would read as a heading in some apps.
		return "\\" + strings.Join(out, " ")
	case "calendarNode":
		when := strings.TrimSpace(attr("date") + " " + attr("startTime"))
		if end := strings.TrimSpace(attr("endDate") + " " + attr("endTime")); end != "" {
			when += " – " + end
		}
		return join(": ", "**"+first(escape(attr("title")), "Event")+"**", when)
	case "locationNode":
		return c.place(n.Attrs)
	case "googleMapNode":
		return c.places(attr("title"), n.Attrs["markers"], "- ")
	case "googlePlacesNode":
		return c.places(attr("query"), n.Attrs["places"], "- ")
	case "googleDirectionsNode":
		return c.places("", n.Attrs["waypoints"], "1. ")
	case "ratingNode":
		return join(": ", escape(attr("label")), str(n.Attrs["rating"])+"/"+first(str(n.Attrs["maxRating"]), "5"))
	case "viewNode":
		return link(first(attr("name"), attr("viewType"), "View"), c.links.View(attr("viewId")))
	case "subPage":
		return link(first(attr("title"), "Untitled"), c.links.Note(attr("noteId")))
	case "text", "hardBreak", "mention":
		return c.inline([]node{n})
	}
	return c.blocks(n.Content)
}

func (c converter) list(n node, marker func(i int, item node) string) string {
	items := make([]string, len(n.Content))
	for i, item := range n.Content {
		m := marker(i, item)
		var body strings.Builder
		for j, child := range item.Content {
			s := c.block(child)
			if s == "" {
				continue
			}
			if body.Len() > 0 {
				// A list right below its item keeps the list tight.
				if j > 0 && strings.HasSuffix(child.Type, "List") {
					body.WriteString("\n")
				} else {
					body.WriteString("\n\n")
				}
			}
			body.WriteString(s)
		}
		// What follows lines up with the text of the item, past "- [ ]" 's dash.
		indent := strings.Repeat(" ", strings.Index(m, " ")+1)
		items[i] = strings.TrimRight(prefixLines(body.String(), m, indent), " ")
	}
	return strings.Join(items, "\n")
}

func (c converter) table(n node) string {
	var lines []string
	for i, row := range n.Content {
		cells := make([]string, len(row.Content))
		for j, cell := range row.Content {
			paragraphs := make([]string, len(cell.Content))
			for k, p := range cell.Content {
				paragraphs[k] = c.inline(p.Content)
			}
			text := strings.Join(paragraphs, "<br>")
			text = strings.ReplaceAll(strings.ReplaceAll(text, "\\\n", "<br>"), "\n", " ")
			cells[j] = strings.ReplaceAll(text, "|", "\\|")
		}
		lines = append(lines, "| "+strings.Join(cells, " | ")+" |")
		if i == 0 {
			lines = append(lines, "|"+strings.Repeat(" --- |", len(cells)))
		}
	}
	return strings.Join(lines, "\n")
}

func (c converter) media(kind, src, name string) string {
	if src == "" {
		return ""
	}
	if strings.HasPrefix(src, "data:") && kind != "image" {
		return escape(name)
	}
	url := c.links.URL(src)
	if kind == "image" {
		return "!" + "[" + escape(name) + "](" + destination(url) + ")"
	}
	return link(first(name, kind), url)
}

func (c converter) places(title string, list any, marker string) string {
	var lines []string
	for _, p := range objects(list) {
		if s := c.place(p); s != "" {
			lines = append(lines, marker+s)
		}
	}
	return join("\n\n", escape(title), strings.Join(lines, "\n"))
}

// place is a named point: a location block, a map marker, a waypoint or a
// Google place.
func (c converter) place(p map[string]any) string {
	name := first(str(p["name"]), str(p["displayName"]), str(p["address"]))
	lat, lng := p["lat"], p["lng"]
	if loc, ok := p["location"].(map[string]any); ok && lat == nil {
		lat, lng = first2(loc["lat"], loc["latitude"]), first2(loc["lng"], loc["longitude"])
	}
	url := str(p["googleMapsUri"])
	if url == "" && lat != nil && lng != nil {
		url = fmt.Sprintf("https://www.openstreetmap.org/?mlat=%s&mlon=%s", str(lat), str(lng))
		name = first(name, str(lat)+", "+str(lng))
	}
	address := first(str(p["address"]), str(p["formattedAddress"]))
	if address == name {
		address = ""
	}
	return join(" – ", link(name, url), escape(address), escape(str(p["note"])))
}

func (c converter) inline(nodes []node) string {
	var b strings.Builder
	for _, n := range nodes {
		switch n.Type {
		case "hardBreak":
			b.WriteString("\\\n")
		case "mention":
			b.WriteString("@" + escape(first(str(n.Attrs["label"]), str(n.Attrs["id"]))))
		case "text":
			b.WriteString(c.text(n))
		default:
			b.WriteString(c.inline(n.Content))
		}
	}
	return b.String()
}

func (c converter) text(n node) string {
	// Emphasis can't start or end with a space, so those stay outside it.
	core := strings.TrimSpace(n.Text)
	if core == "" {
		return n.Text
	}
	i := strings.Index(n.Text, core)
	before, after := n.Text[:i], n.Text[i+len(core):]

	var href string
	marks := map[string]bool{}
	for _, m := range n.Marks {
		marks[m.Type] = true
		if m.Type == "link" {
			href = str(m.Attrs["href"])
		}
	}
	var out string
	if marks["code"] {
		fence := "`"
		for strings.Contains(core, fence) {
			fence += "`"
		}
		if len(fence) > 1 {
			core = " " + core + " "
		}
		out = fence + core + fence
	} else {
		out = escape(core)
	}
	if marks["strike"] {
		out = "~~" + out + "~~"
	}
	if marks["italic"] {
		out = "*" + out + "*"
	}
	if marks["bold"] {
		out = "**" + out + "**"
	}
	if href != "" {
		out = "[" + out + "](" + destination(c.links.URL(href)) + ")"
	}
	return before + out + after
}

var (
	special = regexp.MustCompile("[\\\\*`\\[\\]~<]")
	// An underscore inside a word is only text.
	underscore = regexp.MustCompile(`(^|[^\p{L}\p{N}])_|_($|[^\p{L}\p{N}])`)
	lineStart  = regexp.MustCompile(`(?m)^(\s*)(#{1,6}(?:\s|$)|[-+](?:\s|$)|>|---)`)
	numbered   = regexp.MustCompile(`(?m)^(\s*\d+)([.)](?:\s|$))`)
)

func escape(s string) string {
	s = special.ReplaceAllString(s, `\$0`)
	return underscore.ReplaceAllStringFunc(s, func(m string) string { return strings.Replace(m, "_", `\_`, 1) })
}

// escapeLineStart keeps a paragraph that begins like a heading, a list or a
// quote a paragraph.
func escapeLineStart(s string) string {
	return numbered.ReplaceAllString(lineStart.ReplaceAllString(s, `$1\$2`), `$1\$2`)
}

func destination(url string) string {
	if strings.ContainsAny(url, " ()<>\n") {
		return "<" + strings.NewReplacer("<", "%3C", ">", "%3E", "\n", "").Replace(url) + ">"
	}
	return url
}

func link(text, url string) string {
	if url == "" {
		return escape(text)
	}
	return "[" + escape(first(text, url)) + "](" + destination(url) + ")"
}

func autolink(url string) string {
	if url == "" {
		return ""
	}
	return "<" + url + ">"
}

func oneLine(s string) string {
	return strings.ReplaceAll(strings.ReplaceAll(s, "\\\n", " "), "\n", " ")
}

func prefixLines(s, firstPrefix, rest string) string {
	lines := strings.Split(s, "\n")
	for i, l := range lines {
		p := rest
		if i == 0 {
			p = firstPrefix
		}
		if l == "" {
			p = strings.TrimRight(p, " ")
		}
		lines[i] = p + l
	}
	return strings.Join(lines, "\n")
}

func str(v any) string {
	switch v := v.(type) {
	case string:
		return v
	case float64:
		return strconv.FormatFloat(v, 'f', -1, 64)
	case map[string]any: // Google's localized text
		return str(v["text"])
	}
	return ""
}

func objects(v any) []map[string]any {
	list, _ := v.([]any)
	out := make([]map[string]any, 0, len(list))
	for _, item := range list {
		if m, ok := item.(map[string]any); ok {
			out = append(out, m)
		}
	}
	return out
}

func first(values ...string) string {
	for _, v := range values {
		if v != "" {
			return v
		}
	}
	return ""
}

func first2(a, b any) any {
	if a != nil {
		return a
	}
	return b
}

func join(sep string, parts ...string) string {
	var out []string
	for _, p := range parts {
		if p != "" {
			out = append(out, p)
		}
	}
	return strings.Join(out, sep)
}
