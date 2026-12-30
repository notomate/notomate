package util

import (
	"bytes"
	"encoding/json"
	"errors"
	"reflect"
	"regexp"
	"strings"

	"github.com/yuin/goldmark"
	"github.com/yuin/goldmark/ast"
	"github.com/yuin/goldmark/extension"
	extast "github.com/yuin/goldmark/extension/ast"
	"github.com/yuin/goldmark/text"
	"github.com/yuin/goldmark/util"
)

// TipTapNode represents a node in the TipTap JSON structure
type TipTapNode struct {
	Type    string                 `json:"type"`
	Content []TipTapNode           `json:"content,omitempty"`
	Marks   []TipTapMark           `json:"marks,omitempty"`
	Text    string                 `json:"text,omitempty"`
	Attrs   map[string]interface{} `json:"attrs,omitempty"`
}

// TipTapMark represents a mark (formatting) in TipTap
type TipTapMark struct {
	Type  string                 `json:"type"`
	Attrs map[string]interface{} `json:"attrs,omitempty"`
}

// ErrMarkdownTooDeep is returned for Markdown nested deeper than any note is;
// converting it could exhaust the stack.
var ErrMarkdownTooDeep = errors.New("the Markdown is nested too deeply")

const (
	maxMarkdownDepth = 300
	// <details> on one line are parsed again for each level.
	maxDetailsDepth = 10
)

// MarkdownToTipTap converts markdown text to TipTap JSON format
func MarkdownToTipTap(markdown string) (string, error) {
	nodes, err := ParseMarkdown(markdown, false)
	if err != nil {
		return "", err
	}
	// If there's no content, add an empty paragraph
	if len(nodes) == 0 {
		nodes = []TipTapNode{{Type: "paragraph"}}
	}
	jsonBytes, err := json.Marshal(TipTapNode{Type: "doc", Content: nodes})
	if err != nil {
		return "", err
	}
	return string(jsonBytes), nil
}

// ParseMarkdown converts markdown text to the blocks of a TipTap document.
//
// With wiki, bare web addresses become links, and Obsidian's [[links]] and
// ![[embeds]] become nodes for the caller to resolve: a WikiLinkType node with
// attrs target and label, or an image with the target as src and wiki: true.
func ParseMarkdown(markdown string, wiki bool) ([]TipTapNode, error) {
	return parseMarkdown(markdown, wiki, 0)
}

func parseMarkdown(markdown string, wiki bool, detailsDepth int) ([]TipTapNode, error) {
	if deepContainers.MatchString(markdown) {
		return nil, ErrMarkdownTooDeep
	}
	extensions := []goldmark.Extender{extension.Table, extension.TaskList, strikethrough{}}
	if wiki {
		extensions = append(extensions, extension.Linkify, wikiLinks{})
	}
	source := []byte(markdown)
	doc := goldmark.New(goldmark.WithExtensions(extensions...)).Parser().Parse(text.NewReader(source))
	if tooDeep(doc) {
		return nil, ErrMarkdownTooDeep
	}
	c := converter{wiki: wiki, detailsDepth: detailsDepth}
	return c.convertChildren(doc, source), nil
}

// Quotes and lists opened on one line.
var deepContainers = regexp.MustCompile(`(?m)^[ \t]*(?:(?:>|[-+*][ \t]|\d+[.)][ \t])[ \t]*){50}`)

// tooDeep walks the tree without recursion, which is what it guards.
func tooDeep(root ast.Node) bool {
	depth := 0
	for n := root; ; {
		if child := n.FirstChild(); child != nil {
			if depth++; depth > maxMarkdownDepth {
				return true
			}
			n = child
			continue
		}
		for n != root && n.NextSibling() == nil {
			n = n.Parent()
			depth--
		}
		if n == root {
			return false
		}
		n = n.NextSibling()
	}
}

type converter struct {
	wiki         bool
	detailsDepth int
}

// convertChildren converts the blocks inside a block.
func (c converter) convertChildren(parent ast.Node, source []byte) []TipTapNode {
	out := []TipTapNode{}
	for child := parent.FirstChild(); child != nil; child = child.NextSibling() {
		if child.Kind() == ast.KindHTMLBlock {
			nodes, last := c.convertHTML(child, source)
			out = append(out, nodes...)
			child = last
			continue
		}
		out = append(out, c.convertBlock(child, source)...)
	}
	return out
}

// convertBlock converts a block to zero or more TipTap nodes: a list mixing
// to-dos and plain items becomes several lists, and the editor's image is a
// block, so one inside a paragraph splits it.
func (c converter) convertBlock(n ast.Node, source []byte) []TipTapNode {
	switch n.Kind() {
	case ast.KindList:
		return c.convertList(n, source)
	case ast.KindHeading, ast.KindParagraph, ast.KindTextBlock:
		return splitImages(*c.convertNode(n, source))
	}
	if node := c.convertNode(n, source); node != nil {
		return []TipTapNode{*node}
	}
	return nil
}

// splitImages takes the images out of a paragraph or heading: what is before,
// the image and what is after become blocks of their own.
func splitImages(n TipTapNode) []TipTapNode {
	var out []TipTapNode
	rest := []TipTapNode{}
	flush := func() {
		part := trimInline(rest)
		if len(part) > 0 {
			block := n
			block.Content = part
			out = append(out, block)
		}
		rest = []TipTapNode{}
	}
	images := false
	for _, child := range n.Content {
		if child.Type != "image" {
			rest = append(rest, child)
			continue
		}
		images = true
		flush()
		child.Marks = nil
		out = append(out, child)
	}
	if !images {
		return []TipTapNode{n}
	}
	flush()
	return out
}

// trimInline drops line breaks and spaces at both ends.
func trimInline(nodes []TipTapNode) []TipTapNode {
	blank := func(n TipTapNode) bool {
		return n.Type == "hardBreak" || (n.Type == "text" && strings.TrimSpace(n.Text) == "")
	}
	for len(nodes) > 0 && blank(nodes[0]) {
		nodes = nodes[1:]
	}
	for len(nodes) > 0 && blank(nodes[len(nodes)-1]) {
		nodes = nodes[:len(nodes)-1]
	}
	if len(nodes) > 0 && nodes[0].Type == "text" {
		nodes[0].Text = strings.TrimLeft(nodes[0].Text, " \n")
	}
	if last := len(nodes) - 1; last >= 0 && nodes[last].Type == "text" {
		nodes[last].Text = strings.TrimRight(nodes[last].Text, " \n")
	}
	return nodes
}

// convertNode converts a goldmark AST node to a TipTap node
func (c converter) convertNode(n ast.Node, source []byte) *TipTapNode {
	switch n.Kind() {
	case extast.KindTable:
		return c.convertTable(n, source)
	case ast.KindParagraph:
		return c.convertParagraph(n, source)
	case ast.KindHeading:
		return c.convertHeading(n, source)
	case ast.KindBlockquote:
		return c.convertBlockquote(n, source)
	case ast.KindCodeBlock:
		return c.convertCodeBlock(n, source)
	case ast.KindFencedCodeBlock:
		return c.convertFencedCodeBlock(n, source)
	case ast.KindThematicBreak:
		return &TipTapNode{Type: "horizontalRule"}
	default:
		// For other block-level nodes, try to process children
		return c.convertParagraph(n, source)
	}
}

func (c converter) convertTable(n ast.Node, source []byte) *TipTapNode {
	table := &TipTapNode{Type: "table"}
	for row := n.FirstChild(); row != nil; row = row.NextSibling() {
		tableRow := TipTapNode{Type: "tableRow"}
		cellType := "tableCell"
		if row.Kind() == extast.KindTableHeader {
			cellType = "tableHeader"
		}
		for cell := row.FirstChild(); cell != nil; cell = cell.NextSibling() {
			// TipTap cells require block content, even when the cell is empty.
			tableRow.Content = append(tableRow.Content, TipTapNode{
				Type:    cellType,
				Content: []TipTapNode{linkImages(*c.convertParagraph(cell, source))},
			})
		}
		table.Content = append(table.Content, tableRow)
	}
	return table
}

func (c converter) convertParagraph(n ast.Node, source []byte) *TipTapNode {
	node := &TipTapNode{
		Type:    "paragraph",
		Content: []TipTapNode{},
	}

	node.Content = c.convertInline(n, source)

	return node
}

func (c converter) convertHeading(n ast.Node, source []byte) *TipTapNode {
	heading := n.(*ast.Heading)
	node := &TipTapNode{
		Type: "heading",
		Attrs: map[string]interface{}{
			"level": heading.Level,
		},
		Content: []TipTapNode{},
	}

	node.Content = c.convertInline(n, source)

	return node
}

func (c converter) convertBlockquote(n ast.Node, source []byte) *TipTapNode {
	node := &TipTapNode{
		Type:    "blockquote",
		Content: []TipTapNode{},
	}

	node.Content = c.convertChildren(n, source)

	return node
}

func (c converter) convertCodeBlock(n ast.Node, source []byte) *TipTapNode {
	var buf bytes.Buffer
	lines := n.Lines()
	for i := 0; i < lines.Len(); i++ {
		line := lines.At(i)
		buf.Write(line.Value(source))
	}

	return &TipTapNode{
		Type: "codeBlock",
		Content: []TipTapNode{
			{
				Type: "text",
				Text: strings.TrimSuffix(buf.String(), "\n"),
			},
		},
	}
}

func (c converter) convertFencedCodeBlock(n ast.Node, source []byte) *TipTapNode {
	fenced := n.(*ast.FencedCodeBlock)
	var buf bytes.Buffer
	lines := n.Lines()
	for i := 0; i < lines.Len(); i++ {
		line := lines.At(i)
		buf.Write(line.Value(source))
	}

	node := &TipTapNode{
		Type: "codeBlock",
		Content: []TipTapNode{
			{
				Type: "text",
				Text: strings.TrimSuffix(buf.String(), "\n"),
			},
		},
	}

	// Add language attribute if specified
	if fenced.Language(source) != nil {
		if node.Attrs == nil {
			node.Attrs = make(map[string]interface{})
		}
		node.Attrs["language"] = string(fenced.Language(source))
	}

	return node
}

// convertList converts a list. The editor keeps to-dos in lists of their own,
// so a new list starts wherever to-dos and plain items meet.
func (c converter) convertList(n ast.Node, source []byte) []TipTapNode {
	list := n.(*ast.List)
	plainType := "bulletList"
	if list.IsOrdered() {
		plainType = "orderedList"
	}

	var lists []TipTapNode
	number := list.Start
	for child := n.FirstChild(); child != nil; child = child.NextSibling() {
		item := c.convertListItem(child, source)
		listType := plainType
		if item.Type == "taskItem" {
			listType = "taskList"
		}
		if len(lists) == 0 || lists[len(lists)-1].Type != listType {
			node := TipTapNode{Type: listType}
			if listType == "orderedList" && number != 1 {
				node.Attrs = map[string]interface{}{"start": number}
			}
			lists = append(lists, node)
		}
		last := &lists[len(lists)-1]
		last.Content = append(last.Content, *item)
		number++
	}
	return lists
}

// taskCheckBox returns the box that starts a to-do ("- [ ] text"), or nil.
func taskCheckBox(item ast.Node) *extast.TaskCheckBox {
	if item.FirstChild() == nil {
		return nil
	}
	box, _ := item.FirstChild().FirstChild().(*extast.TaskCheckBox)
	return box
}

func (c converter) convertListItem(n ast.Node, source []byte) *TipTapNode {
	node := &TipTapNode{
		Type:    "listItem",
		Content: []TipTapNode{},
	}
	if box := taskCheckBox(n); box != nil {
		node.Type = "taskItem"
		node.Attrs = map[string]interface{}{"checked": box.IsChecked}
	}

	node.Content = c.convertChildren(n, source)

	// If list item has no block content, wrap inline content in a paragraph
	if len(node.Content) == 0 {
		node.Content = append(node.Content, TipTapNode{
			Type: "paragraph",
		})
	}

	return node
}

// convertInline converts the inline content of a block or a span, joining
// neighbouring text with the same formatting.
func (c converter) convertInline(n ast.Node, source []byte) []TipTapNode {
	out := []TipTapNode{}
	for child := n.FirstChild(); child != nil; child = child.NextSibling() {
		for _, node := range c.convertInlineNode(child, source) {
			last := len(out) - 1
			switch {
			case node.Type == "text" && node.Text == "":
			case last >= 0 && node.Type == "text" && out[last].Type == "text" && reflect.DeepEqual(node.Marks, out[last].Marks):
				out[last].Text += node.Text
			default:
				out = append(out, node)
			}
		}
	}
	return out
}

// convertInlineNode converts one inline AST node to zero or more TipTap
// nodes: a span can hold several, e.g. a literal delimiter character goldmark
// couldn't pair (as in "workflow_dispatch" inside "_..._") or a nested mark
// like a link inside italic text, and a line break follows its text.
func (c converter) convertInlineNode(n ast.Node, source []byte) []TipTapNode {
	switch n := n.(type) {
	case *ast.Text:
		value := string(plain(n.Segment.Value(source)))
		if n.HardLineBreak() {
			return []TipTapNode{{Type: "text", Text: value}, {Type: "hardBreak"}}
		}
		if n.SoftLineBreak() {
			value += "\n"
		}
		return []TipTapNode{{Type: "text", Text: value}}
	case *ast.String:
		return []TipTapNode{{Type: "text", Text: string(n.Value)}}
	case *ast.Emphasis:
		if n.Level == 2 {
			return c.convertMarked(n, source, TipTapMark{Type: "bold"})
		}
		return c.convertMarked(n, source, TipTapMark{Type: "italic"})
	case *extast.Strikethrough:
		return c.convertMarked(n, source, TipTapMark{Type: "strike"})
	case *ast.CodeSpan:
		var buf strings.Builder
		for child := n.FirstChild(); child != nil; child = child.NextSibling() {
			if t, ok := child.(*ast.Text); ok {
				buf.Write(t.Segment.Value(source))
			}
		}
		return []TipTapNode{{Type: "text", Text: buf.String(), Marks: []TipTapMark{{Type: "code"}}}}
	case *ast.Link:
		return c.convertMarked(n, source, linkMark(string(plain(n.Destination))))
	case *ast.AutoLink:
		url := string(n.URL(source))
		return []TipTapNode{{Type: "text", Text: string(n.Label(source)), Marks: []TipTapMark{linkMark(url)}}}
	case *ast.Image:
		return []TipTapNode{{Type: "image", Attrs: map[string]interface{}{
			"src": string(plain(n.Destination)),
			"alt": plainText(c.convertInline(n, source)),
		}}}
	case *ast.RawHTML:
		var raw strings.Builder
		for i := 0; i < n.Segments.Len(); i++ {
			segment := n.Segments.At(i)
			raw.Write(segment.Value(source))
		}
		if lineBreak.MatchString(raw.String()) {
			return []TipTapNode{{Type: "hardBreak"}}
		}
		if image := htmlImage(raw.String()); image != nil {
			return []TipTapNode{*image}
		}
		// Only the tag: the text it is around stays.
		return nil
	case *wikiLink:
		if n.embed && imageName.MatchString(n.target) {
			return []TipTapNode{{Type: "image", Attrs: map[string]interface{}{"src": n.target, "alt": "", "wiki": true}}}
		}
		return []TipTapNode{{Type: WikiLinkType, Attrs: map[string]interface{}{"target": n.target, "label": n.label}}}
	}
	return nil
}

// convertMarked converts the children of a formatted span and prepends mark
// to each, so nested spans (e.g. a link or a nested emphasis for bold+italic)
// keep their own marks in addition to it.
func (c converter) convertMarked(n ast.Node, source []byte, mark TipTapMark) []TipTapNode {
	nodes := c.convertInline(n, source)
	for i := range nodes {
		if nodes[i].Type == "text" || nodes[i].Type == WikiLinkType {
			nodes[i].Marks = append([]TipTapMark{mark}, nodes[i].Marks...)
		}
	}
	return nodes
}

func linkMark(href string) TipTapMark {
	return TipTapMark{Type: "link", Attrs: map[string]interface{}{"href": href, "target": "_blank"}}
}

// plain resolves backslash escapes and HTML entities.
func plain(source []byte) []byte {
	return util.ResolveEntityNames(util.ResolveNumericReferences(util.UnescapePunctuations(source)))
}

func plainText(nodes []TipTapNode) string {
	var b strings.Builder
	for _, n := range nodes {
		if n.Type == "hardBreak" {
			b.WriteByte(' ')
		}
		b.WriteString(n.Text)
	}
	return b.String()
}

// linkImages turns the images in a table cell, which holds only text, into
// links to them.
func linkImages(n TipTapNode) TipTapNode {
	for i, child := range n.Content {
		if child.Type != "image" {
			continue
		}
		src, _ := child.Attrs["src"].(string)
		label, _ := child.Attrs["alt"].(string)
		if label == "" {
			label = src
		}
		if child.Attrs["wiki"] == true {
			n.Content[i] = TipTapNode{Type: WikiLinkType, Attrs: map[string]interface{}{"target": src, "label": ""}}
		} else {
			n.Content[i] = TipTapNode{Type: "text", Text: label, Marks: []TipTapMark{linkMark(src)}}
		}
	}
	return n
}
