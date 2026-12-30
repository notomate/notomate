package util

import (
	"html"
	"regexp"
	"strings"

	"github.com/yuin/goldmark/ast"
)

var (
	lineBreak    = regexp.MustCompile(`(?i)^<br\s*/?>$`)
	detailsOpen  = regexp.MustCompile(`(?i)<details\b[^>]*>`)
	detailsClose = regexp.MustCompile(`(?i)</details\s*>`)
	summaryTag   = regexp.MustCompile(`(?is)<summary\b[^>]*>(.*?)</summary\s*>`)
	imgTag       = regexp.MustCompile(`(?is)<img\b[^>]*>`)
	imgAttr      = regexp.MustCompile(`(?is)\s(src|alt)\s*=\s*(?:"([^"]*)"|'([^']*)')`)
	htmlHidden   = regexp.MustCompile(`(?is)<!--.*?-->|<(?:script|style)\b.*?</(?:script|style)\s*>`)
	htmlBreak    = regexp.MustCompile(`(?i)<br\s*/?>|</(?:p|div|li|tr|h[1-6])\s*>`)
	htmlTag      = regexp.MustCompile(`</?[A-Za-z][^>]*>|<[!?][^>]*>`)
)

// convertHTML converts an HTML block. A <details> becomes a toggle, with the
// Markdown up to its end tag inside; of anything else the text and images
// stay. It returns the last sibling it used up.
func (c converter) convertHTML(n ast.Node, source []byte) ([]TipTapNode, ast.Node) {
	raw := rawHTML(n, source)
	open := detailsOpen.FindStringIndex(raw)
	if open == nil || strings.TrimSpace(raw[:open[0]]) != "" || c.detailsDepth >= maxDetailsDepth {
		return c.htmlContent(raw), n
	}

	level := len(detailsOpen.FindAllString(raw, -1)) - len(detailsClose.FindAllString(raw, -1))
	inner := raw[open[1]:]
	c.detailsDepth++
	if level <= 0 {
		// All of it in one block.
		after := ""
		if ends := detailsClose.FindAllStringIndex(inner, -1); len(ends) > 0 {
			end := ends[len(ends)-1]
			inner, after = inner[:end[0]], inner[end[1]:]
		}
		summary, body := splitSummary(inner)
		content, err := parseMarkdown(dedent(body), c.wiki, c.detailsDepth)
		if err != nil {
			content = c.htmlContent(body)
		}
		return append([]TipTapNode{c.details(summary, content)}, c.htmlContent(after)...), n
	}

	summary, body := splitSummary(inner)
	content := c.htmlContent(body)
	last := n
	for child := n.NextSibling(); child != nil; child = child.NextSibling() {
		last = child
		if child.Kind() != ast.KindHTMLBlock {
			content = append(content, c.convertBlock(child, source)...)
			continue
		}
		raw := rawHTML(child, source)
		ends := detailsClose.FindAllStringIndex(raw, -1)
		if len(ends) > 0 && len(detailsOpen.FindAllString(raw, -1)) == 0 {
			content = append(content, c.htmlContent(raw[:ends[0][0]])...)
			break
		}
		nodes, end := c.convertHTML(child, source)
		content = append(content, nodes...)
		child, last = end, end
	}
	return []TipTapNode{c.details(summary, content)}, last
}

func rawHTML(n ast.Node, source []byte) string {
	block := n.(*ast.HTMLBlock)
	var b strings.Builder
	for i := 0; i < block.Lines().Len(); i++ {
		line := block.Lines().At(i)
		b.Write(line.Value(source))
	}
	if block.HasClosure() {
		b.Write(block.ClosureLine.Value(source))
	}
	return b.String()
}

func splitSummary(s string) (summary, rest string) {
	m := summaryTag.FindStringSubmatchIndex(s)
	if m == nil {
		return "", s
	}
	return s[m[2]:m[3]], s[:m[0]] + s[m[1]:]
}

// dedent keeps indented HTML from reading as a code block.
func dedent(s string) string {
	lines := strings.Split(strings.Trim(s, "\r\n"), "\n")
	indent := len(lines[0]) - len(strings.TrimLeft(lines[0], " \t"))
	for i, l := range lines {
		cut := min(indent, len(l)-len(strings.TrimLeft(l, " \t")))
		lines[i] = l[cut:]
	}
	return strings.Join(lines, "\n")
}

func (c converter) details(summary string, content []TipTapNode) TipTapNode {
	title := TipTapNode{Type: "detailsSummary"}
	if nodes, err := parseMarkdown(strings.TrimSpace(summary), c.wiki, maxDetailsDepth); err == nil {
		for _, n := range nodes {
			if n.Type == "paragraph" || n.Type == "heading" {
				title.Content = append(title.Content, n.Content...)
			}
		}
	}
	if len(content) == 0 {
		content = []TipTapNode{{Type: "paragraph"}}
	}
	return TipTapNode{Type: "details", Content: []TipTapNode{title, {Type: "detailsContent", Content: content}}}
}

// htmlContent is the text and the images of a piece of HTML.
func (c converter) htmlContent(raw string) []TipTapNode {
	var out []TipTapNode
	text := func(s string) {
		s = htmlTag.ReplaceAllString(htmlBreak.ReplaceAllString(s, "\n"), "")
		var lines []string
		for _, l := range strings.Split(s, "\n") {
			if l = strings.TrimSpace(html.UnescapeString(l)); l != "" {
				lines = append(lines, l)
			}
		}
		if len(lines) > 0 {
			out = append(out, TipTapNode{Type: "paragraph", Content: []TipTapNode{{Type: "text", Text: strings.Join(lines, "\n")}}})
		}
	}
	raw = htmlHidden.ReplaceAllString(raw, "")
	at := 0
	for _, m := range imgTag.FindAllStringIndex(raw, -1) {
		image := htmlImage(raw[m[0]:m[1]])
		if image == nil {
			continue
		}
		text(raw[at:m[0]])
		out = append(out, *image)
		at = m[1]
	}
	text(raw[at:])
	return out
}

func htmlImage(tag string) *TipTapNode {
	if !imgTag.MatchString(tag) {
		return nil
	}
	attrs := map[string]interface{}{"src": "", "alt": ""}
	for _, m := range imgAttr.FindAllStringSubmatch(tag, -1) {
		attrs[strings.ToLower(m[1])] = html.UnescapeString(m[2] + m[3])
	}
	if attrs["src"] == "" {
		return nil
	}
	return &TipTapNode{Type: "image", Attrs: attrs}
}
