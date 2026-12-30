package noteimport

import (
	"encoding/json"
	"fmt"
	"net/url"
	"path"
	"regexp"
	"strings"
	"time"

	"gopkg.in/yaml.v3"

	"github.com/notomate/notomate/internal/model"
	"github.com/notomate/notomate/internal/util"
)

type node = util.TipTapNode

func (im *importer) fileURL(f model.File) string {
	return "/api/v1/workspaces/" + im.WorkspaceID + "/files/" + url.PathEscape(f.Name)
}

func (im *importer) noteURL(n *note) string {
	return "/workspaces/" + im.WorkspaceID + "/notes/" + n.id
}

// ---------------------------------------------------------------- front matter

var frontMatter = regexp.MustCompile(`(?s)\A---[ \t]*\n(?:(.*?)\n)?---[ \t]*(?:\n|\z)`)

// Two rules around ordinary text are not properties.
var property = regexp.MustCompile(`\A\s*(?:#[^\n]*\n\s*)*["'\p{L}_][^\n:]*:(?:\s|$)`)

// readMarkdown takes a note's properties and leaves its body.
func (im *importer) readMarkdown(n *note, raw []byte) {
	n.title = path.Base(stem(n.path))
	body := validText(raw)
	if m := frontMatter.FindStringSubmatch(body); m != nil && (strings.TrimSpace(m[1]) == "" || property.MatchString(m[1])) {
		props := map[string]interface{}{}
		if yaml.Unmarshal([]byte(m[1]), &props) != nil {
			n.badFront = m[1]
		} else {
			im.readProperties(n, props)
		}
		body = body[len(m[0]):]
	}
	n.markdown = body
}

func (im *importer) readProperties(n *note, props map[string]interface{}) {
	take := func(key string) interface{} {
		v := props[key]
		delete(props, key)
		return v
	}
	date := func(keys ...string) string {
		for _, key := range keys {
			if at := parseDate(props[key]); at != "" {
				delete(props, key)
				return at
			}
		}
		return ""
	}
	if title, ok := props["title"].(string); ok && strings.TrimSpace(title) != "" {
		n.title = title
		delete(props, "title")
	}
	created, updated := date("created", "date"), date("updated", "modified")
	if created != "" {
		n.created = created
		if updated == "" && n.updated < created {
			updated = created
		}
	}
	if updated != "" {
		n.updated = updated
	}
	if _, ok := props["pinned"].(bool); ok {
		n.pinned = take("pinned").(bool)
	}
	if at := date("archived"); at != "" {
		n.archived = &at
	}
	// All notes get the visibility chosen for the import.
	if _, ok := props["visibility"].(string); ok {
		delete(props, "visibility")
	}
	for _, key := range []string{"tags", "tag"} {
		switch v := props[key].(type) {
		case string:
			n.tags = append(n.tags, strings.FieldsFunc(v, func(r rune) bool { return r == ',' || r == ' ' })...)
			delete(props, key)
		case []interface{}:
			for _, t := range v {
				if t != nil {
					n.tags = append(n.tags, fmt.Sprint(t))
				}
			}
			delete(props, key)
		}
	}
	for key, v := range props {
		if v == nil || v == "" {
			delete(props, key)
		}
	}
	n.front = props
}

func parseDate(v interface{}) string {
	switch v := v.(type) {
	case time.Time:
		return v.UTC().Format(time.RFC3339)
	case string:
		for _, layout := range []string{
			time.RFC3339, "2006-01-02 15:04:05.999999999 -0700 MST", "2006-01-02T15:04:05", "2006-01-02 15:04:05",
			"2006-01-02T15:04", "2006-01-02 15:04", "2006-01-02",
		} {
			// Go's own layout may end in a monotonic clock reading.
			s, _, _ := strings.Cut(strings.TrimSpace(v), " m=")
			if at, err := time.Parse(layout, s); err == nil {
				return at.UTC().Format(time.RFC3339)
			}
		}
	}
	return ""
}

// ---------------------------------------------------------------- notes

func text(s string) node { return node{Type: "text", Text: s} }

func paragraph(content ...node) node { return node{Type: "paragraph", Content: content} }

func block(kind string, attrs map[string]interface{}) node { return node{Type: kind, Attrs: attrs} }

func subPage(n *note) node {
	return block("subPage", map[string]interface{}{"noteId": n.id, "title": n.title})
}

// convert sets a note's content.
func (im *importer) convert(n *note) {
	if n.hasContent {
		n.content = im.remapJSON(n.content)
		return
	}
	if n.folder {
		return
	}
	var blocks []node
	if tags := cleanTags(n.tags); len(tags) > 0 {
		blocks = append(blocks, block("tagsNode", map[string]interface{}{"tags": tags}))
	}
	body, err := util.ParseMarkdown(n.markdown, true)
	if err != nil {
		im.problem("%s: imported as plain text, as %v", n.path, err)
		body = []node{{Type: "codeBlock", Content: []node{text(n.markdown)}}}
	} else {
		body = im.blocks(n, withoutTitle(body, n.title))
	}
	blocks = append(blocks, body...)
	// Properties there is no place for are kept as they were written.
	if len(n.front) > 0 {
		if rest, err := yaml.Marshal(n.front); err == nil {
			n.badFront = strings.TrimSpace(string(rest))
		}
	}
	if n.badFront != "" {
		blocks = append(blocks, node{
			Type: "codeBlock", Attrs: map[string]interface{}{"language": "yaml"}, Content: []node{text(n.badFront)},
		})
	}
	n.setBlocks(blocks)
	n.markdown = ""
}

func (n *note) setBlocks(blocks []node) {
	if len(blocks) == 0 {
		blocks = []node{paragraph()}
	}
	content, _ := json.Marshal(node{Type: "doc", Content: blocks})
	n.content = string(content)
}

// linkChildren makes sure every page can be reached from its parent.
func (im *importer) linkChildren() {
	missing := map[*note][]node{}
	for _, n := range im.notes {
		if n.parent != nil && !n.parent.linked[n] {
			missing[n.parent] = append(missing[n.parent], subPage(n))
		}
	}
	for _, n := range im.notes {
		switch {
		case n.hasContent:
			// As it was exported.
		case n.folder:
			n.setBlocks(missing[n])
		case len(missing[n]) > 0:
			var doc node
			if json.Unmarshal([]byte(n.content), &doc) == nil {
				n.setBlocks(append(doc.Content, missing[n]...))
			}
		}
	}
}

// withoutTitle drops a first heading that repeats the title.
func withoutTitle(blocks []node, title string) []node {
	if len(blocks) > 0 && blocks[0].Type == "heading" && blocks[0].Attrs["level"] == 1 {
		if oneLine(plain(blocks[0].Content)) == oneLine(title) {
			return blocks[1:]
		}
	}
	return blocks
}

func oneLine(s string) string { return strings.Join(strings.Fields(s), " ") }

func plain(nodes []node) string {
	var b strings.Builder
	for _, n := range nodes {
		b.WriteString(n.Text)
		if label, _ := n.Attrs["label"].(string); label != "" {
			b.WriteString(label)
		} else if target, _ := n.Attrs["target"].(string); target != "" {
			b.WriteString(target)
		}
	}
	return b.String()
}

func (im *importer) blocks(n *note, nodes []node) []node {
	out := make([]node, 0, len(nodes))
	for _, b := range nodes {
		switch b.Type {
		case "paragraph":
			if tags := tagLine(b); tags != nil {
				out = append(out, block("tagsNode", map[string]interface{}{"tags": tags}))
				continue
			}
			if special := im.linkBlock(n, b); special != nil {
				out = append(out, *special)
				continue
			}
			b.Content = im.inline(n, b.Content)
		case "heading", "detailsSummary":
			b.Content = im.inline(n, b.Content)
		case "image":
			b = im.image(n, b)
		case "blockquote":
			b = callout(b)
			b.Content = im.blocks(n, b.Content)
		case "codeBlock":
		case "listItem", "taskItem", "tableHeader", "tableCell":
			// The first paragraph is the item's own text, and cells hold no blocks.
			first := []node{}
			if len(b.Content) > 0 && b.Content[0].Type == "paragraph" {
				first = append(first, paragraph(im.inline(n, b.Content[0].Content)...))
				b.Content = b.Content[1:]
			}
			b.Content = append(first, im.blocks(n, b.Content)...)
		default:
			b.Content = im.blocks(n, b.Content)
		}
		out = append(out, b)
	}
	return out
}

var (
	tagWord      = regexp.MustCompile(`^#[\p{L}\p{N}_/-]*[\p{L}_][\p{L}\p{N}_/-]*$`)
	calloutStart = regexp.MustCompile(`^\[!([\w-]+)\][-+]?[ \t]*([^\n]*)(?:\n|$)`)
)

// tagLine reads a line of nothing but #tags; nil if it isn't one.
func tagLine(b node) []string {
	if len(b.Content) != 1 || b.Content[0].Type != "text" || len(b.Content[0].Marks) > 0 {
		return nil
	}
	var tags []string
	for _, word := range strings.Fields(b.Content[0].Text) {
		if !tagWord.MatchString(word) {
			return nil
		}
		tags = append(tags, word)
	}
	return cleanTags(tags)
}

func cleanTags(tags []string) []string {
	var out []string
	seen := map[string]bool{}
	for _, t := range tags {
		if t = strings.TrimSpace(strings.TrimLeft(strings.TrimSpace(t), "#")); t != "" && !seen[t] {
			seen[t] = true
			out = append(out, t)
		}
	}
	return out
}

// callout turns the "[!note] Title" of an Obsidian callout into a bold line.
func callout(quote node) node {
	if len(quote.Content) == 0 || quote.Content[0].Type != "paragraph" || len(quote.Content[0].Content) == 0 {
		return quote
	}
	first := quote.Content[0].Content[0]
	m := calloutStart.FindStringSubmatchIndex(first.Text)
	if m == nil || len(first.Marks) > 0 {
		return quote
	}
	title := strings.TrimSpace(first.Text[m[4]:m[5]])
	rest := append([]node{}, quote.Content[0].Content[1:]...)
	ended := m[1] < len(first.Text) || strings.HasSuffix(first.Text, "\n") || len(rest) == 0
	if title == "" && ended {
		kind := first.Text[m[2]:m[3]]
		title = strings.ToUpper(kind[:1]) + strings.ToLower(kind[1:])
	}
	var head []node
	if title != "" {
		head = append(head, node{Type: "text", Text: title, Marks: []util.TipTapMark{{Type: "bold"}}})
	}
	if after := first.Text[m[1]:]; after != "" {
		head = append(head, text("\n"+after))
	} else if ended && len(rest) > 0 {
		head = append(head, text("\n"))
	} else if len(rest) > 0 {
		head = append(head, text(" "))
	}
	out := quote
	out.Content = append([]node{paragraph(append(head, rest...)...)}, quote.Content[1:]...)
	return out
}

// linkBlock turns a paragraph that is only a link to something in the archive
// into the block that shows it.
func (im *importer) linkBlock(n *note, b node) *node {
	if len(b.Content) != 1 {
		return nil
	}
	link := b.Content[0]
	t, ok := im.linkTarget(n, link)
	if !ok {
		return nil
	}
	label := link.Text
	if label == "" {
		label, _ = link.Attrs["label"].(string)
	}
	switch {
	case t.file != nil:
		if label == "" {
			label = t.file.OriginalFilename
		}
		made := im.fileBlock(*t.file, label)
		return &made
	case t.view != nil:
		v := t.view.model
		made := block("viewNode", map[string]interface{}{"viewId": v.ID, "viewType": v.Type, "name": v.Name})
		return &made
	case t.note.parent == n:
		n.linked[t.note] = true
		made := subPage(t.note)
		return &made
	}
	return nil
}

func (im *importer) fileBlock(f model.File, name string) node {
	kind := "attachment"
	switch strings.ToLower(f.Ext) {
	case ".png", ".jpg", ".jpeg", ".gif", ".webp", ".svg", ".avif", ".bmp":
		kind = "image"
	case ".mp4", ".webm", ".mov", ".m4v", ".ogv":
		kind = "video"
	case ".mp3", ".wav", ".ogg", ".m4a", ".flac", ".aac", ".opus":
		kind = "audio"
	}
	return block(kind, map[string]interface{}{"src": im.fileURL(f), "name": name})
}

// linkTarget finds what a link or wiki link points at in the archive.
func (im *importer) linkTarget(n *note, link node) (target, bool) {
	if link.Type == util.WikiLinkType {
		name, _ := link.Attrs["target"].(string)
		return im.wiki(n, name)
	}
	for _, m := range link.Marks {
		if href, ok := m.Attrs["href"].(string); ok && m.Type == "link" {
			return im.relative(n, href)
		}
	}
	return target{}, false
}

func (im *importer) image(n *note, b node) node {
	src, _ := b.Attrs["src"].(string)
	name, _ := b.Attrs["alt"].(string)
	name = imageSize.ReplaceAllString(name, "")
	var t target
	var ok bool
	if b.Attrs["wiki"] == true {
		t, ok = im.wiki(n, src)
	} else {
		t, ok = im.relative(n, src)
	}
	if ok && t.file != nil {
		if name == "" {
			name = t.file.OriginalFilename
		}
		return im.fileBlock(*t.file, name)
	}
	if webImage.MatchString(src) {
		return block("image", map[string]interface{}{"src": src, "name": name})
	}
	im.problem("%s: image not found: %s", n.path, shorten(src, 200))
	if name == "" {
		name = src
	}
	return paragraph(text(shorten(name, 200)))
}

var (
	// Obsidian writes the width of an image into its text.
	imageSize = regexp.MustCompile(`(?:^|\|)\d+(?:x\d+)?$`)
	webImage  = regexp.MustCompile(`(?i)^(?:https?://|data:image/)`)
	webLink   = regexp.MustCompile(`(?i)^(?:https?://|mailto:|tel:)`)
	hasScheme = regexp.MustCompile(`(?i)^[a-z][a-z0-9+.-]*:|^//`)
)

// inline resolves the links of a line. One that leads nowhere is left as text.
func (im *importer) inline(n *note, nodes []node) []node {
	out := make([]node, 0, len(nodes))
	for _, c := range nodes {
		if c.Type == util.WikiLinkType {
			name, _ := c.Attrs["target"].(string)
			label, _ := c.Attrs["label"].(string)
			if label == "" {
				label = name
			}
			made := node{Type: "text", Text: label, Marks: c.Marks}
			if href := im.href(n, c); href != "" {
				made.Marks = append([]util.TipTapMark{linkTo(href)}, c.Marks...)
			}
			out = append(out, made)
			continue
		}
		var marks []util.TipTapMark
		for _, m := range c.Marks {
			if m.Type == "link" {
				href, _ := m.Attrs["href"].(string)
				if !webLink.MatchString(href) {
					href = im.href(n, c)
				}
				if href == "" {
					continue
				}
				m = linkTo(href)
			}
			marks = append(marks, m)
		}
		c.Marks = marks
		out = append(out, c)
	}
	return out
}

func linkTo(href string) util.TipTapMark {
	return util.TipTapMark{Type: "link", Attrs: map[string]interface{}{"href": href, "target": "_blank"}}
}

func (im *importer) href(n *note, link node) string {
	t, ok := im.linkTarget(n, link)
	switch {
	case !ok:
		return ""
	case t.file != nil:
		return im.fileURL(*t.file)
	case t.note != nil:
		if t.note.parent == n {
			n.linked[t.note] = true
		}
		return im.noteURL(t.note)
	}
	return ""
}

func (im *importer) find(p string) (target, bool) {
	p = cleanPath(p)
	if p == "" {
		return target{}, false
	}
	extensions := []string{"", ".md", ".markdown"}
	for _, ext := range extensions {
		if t, ok := im.exact[p+ext]; ok {
			return t, true
		}
	}
	for _, ext := range extensions {
		if t, ok := im.fold[strings.ToLower(p+ext)]; ok {
			return t, true
		}
	}
	return target{}, false
}

// relative finds what a Markdown link points at, from the note it is in.
func (im *importer) relative(n *note, href string) (target, bool) {
	if href == "" || hasScheme.MatchString(href) {
		return target{}, false
	}
	bare, _, _ := strings.Cut(href, "#")
	bare, _, _ = strings.Cut(bare, "?")
	// The name itself may hold a "%", "#" or "?" that was not escaped.
	for _, p := range []string{bare, href} {
		if decoded, err := url.PathUnescape(p); err == nil && decoded != "" {
			if t, ok := im.find(path.Join(path.Dir(n.path), decoded)); ok {
				return t, true
			}
			if t, ok := im.find(decoded); ok {
				return t, true
			}
		}
		if p != "" {
			if t, ok := im.find(path.Join(path.Dir(n.path), p)); ok {
				return t, true
			}
		}
	}
	return target{}, false
}

// wiki finds what [[name]] means: a path, or the name of a file anywhere.
func (im *importer) wiki(n *note, name string) (target, bool) {
	name, _, _ = strings.Cut(name, "#")
	name = strings.TrimSpace(name)
	if name == "" {
		return target{}, false
	}
	for _, p := range []string{path.Join(path.Dir(n.path), name), name} {
		if t, ok := im.find(p); ok {
			return t, true
		}
	}
	key := strings.ToLower(path.Base(cleanPath(name)))
	for _, k := range []string{key, key + ".md", key + ".markdown"} {
		if t, ok := im.base[k]; ok {
			return t, true
		}
	}
	return target{}, false
}

// ---------------------------------------------------------------- exported JSON

var (
	oldFileURL = regexp.MustCompile(`(?:https?://[^/\s"'<>()]+)?/api/v1/workspaces/([^/\s"']+)/files/([^/?#"'\s\\)<>]+)`)
	oldNoteURL = regexp.MustCompile(`(?:https?://[^/\s"'<>()]+)?/workspaces/([^/\s"']+)/notes/([A-Za-z0-9_-]+)`)
	safeURL    = regexp.MustCompile(`(?i)^(?:https?:|mailto:|tel:|data:image/|[/#]|$)`)
)

var urlKeys = map[string]bool{"href": true, "src": true, "url": true, "googleMapsUri": true}

// remapJSON points a note's or view's JSON at what was imported. The archive
// may come from anyone, so addresses that run code are dropped.
func (im *importer) remapJSON(content string) string {
	if strings.TrimSpace(content) == "" {
		return content
	}
	var doc interface{}
	dec := json.NewDecoder(strings.NewReader(content))
	dec.UseNumber()
	if dec.Decode(&doc) != nil {
		return content
	}
	out, err := json.Marshal(im.remap("", doc))
	if err != nil {
		return content
	}
	return string(out)
}

func (im *importer) remap(key string, v interface{}) interface{} {
	switch v := v.(type) {
	case map[string]interface{}:
		for k, inner := range v {
			v[k] = im.remap(k, inner)
		}
		return v
	case []interface{}:
		out := v[:0]
		for _, inner := range v {
			// Comments aren't exported, so neither is what they are attached to.
			if m, ok := inner.(map[string]interface{}); ok && key == "marks" && m["type"] == "comment" {
				continue
			}
			out = append(out, im.remap(key, inner))
		}
		return out
	case string:
		if key == "text" {
			return v
		}
		if id := im.ids[v]; id != "" {
			return id
		}
		v = im.remapURLs(v)
		if urlKeys[key] && !safeURL.MatchString(strings.TrimSpace(v)) {
			return ""
		}
		return v
	}
	return v
}

func (im *importer) remapURLs(s string) string {
	if im.manifest == nil || !strings.Contains(s, "/workspaces/") {
		return s
	}
	s = oldFileURL.ReplaceAllStringFunc(s, func(match string) string {
		m := oldFileURL.FindStringSubmatch(match)
		name, err := url.PathUnescape(m[2])
		if err != nil || m[1] != im.manifest.WorkspaceID || im.oldFiles[name] == "" {
			return match
		}
		return im.oldFiles[name]
	})
	return oldNoteURL.ReplaceAllStringFunc(s, func(match string) string {
		m := oldNoteURL.FindStringSubmatch(match)
		if m[1] != im.manifest.WorkspaceID || im.ids[m[2]] == "" {
			return match
		}
		return "/workspaces/" + im.WorkspaceID + "/notes/" + im.ids[m[2]]
	})
}
