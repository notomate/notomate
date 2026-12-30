package util

import (
	"regexp"
	"strings"

	"github.com/yuin/goldmark"
	"github.com/yuin/goldmark/ast"
	extast "github.com/yuin/goldmark/extension/ast"
	"github.com/yuin/goldmark/parser"
	"github.com/yuin/goldmark/text"
	"github.com/yuin/goldmark/util"
)

// strikethrough reads ~~text~~ only. Goldmark's own also takes one tilde,
// which would strike out part of a range like "10~20~30".
type strikethrough struct{}

func (strikethrough) Extend(m goldmark.Markdown) {
	m.Parser().AddOptions(parser.WithInlineParsers(util.Prioritized(strikethroughParser{}, 500)))
}

type strikethroughParser struct{}

func (strikethroughParser) Trigger() []byte { return []byte{'~'} }

func (p strikethroughParser) Parse(_ ast.Node, block text.Reader, pc parser.Context) ast.Node {
	before := block.PrecendingCharacter()
	line, segment := block.PeekLine()
	node := parser.ScanDelimiter(line, before, 2, p)
	if node == nil || node.OriginalLength != 2 || before == '~' {
		return nil
	}
	node.Segment = segment.WithStop(segment.Start + node.OriginalLength)
	block.Advance(node.OriginalLength)
	pc.PushDelimiter(node)
	return node
}

func (strikethroughParser) IsDelimiter(b byte) bool { return b == '~' }

func (strikethroughParser) CanOpenCloser(opener, closer *parser.Delimiter) bool {
	return opener.Char == closer.Char
}

func (strikethroughParser) OnMatch(int) ast.Node { return extast.NewStrikethrough() }

// WikiLinkType is the node ParseMarkdown makes of [[target|label]].
const WikiLinkType = "wikiLink"

var (
	wikiSyntax = regexp.MustCompile(`^!?\[\[([^\[\]|\n]+)(?:\|([^\[\]\n]*))?\]\]`)
	imageName  = regexp.MustCompile(`(?i)\.(?:png|jpe?g|gif|webp|svg|avif|bmp|heic|heif|tiff?|ico)$`)
)

type wikiLinks struct{}

func (wikiLinks) Extend(m goldmark.Markdown) {
	// Before links, which are 200.
	m.Parser().AddOptions(parser.WithInlineParsers(util.Prioritized(wikiLinks{}, 150)))
}

func (wikiLinks) Trigger() []byte { return []byte{'!', '['} }

func (wikiLinks) Parse(_ ast.Node, block text.Reader, _ parser.Context) ast.Node {
	line, _ := block.PeekLine()
	m := wikiSyntax.FindSubmatch(line)
	if m == nil {
		return nil
	}
	block.Advance(len(m[0]))
	return &wikiLink{
		// Inside a table the separator is written "\|".
		target: strings.TrimSpace(strings.TrimSuffix(string(m[1]), `\`)),
		label:  strings.TrimSpace(string(m[2])),
		embed:  line[0] == '!',
	}
}

type wikiLink struct {
	ast.BaseInline
	target, label string
	embed         bool
}

var kindWikiLink = ast.NewNodeKind("WikiLink")

func (*wikiLink) Kind() ast.NodeKind { return kindWikiLink }

func (n *wikiLink) Dump(source []byte, level int) {
	ast.DumpHelper(n, source, level, map[string]string{"Target": n.target}, nil)
}
