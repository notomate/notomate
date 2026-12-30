package util

import (
	"encoding/json"
	"errors"
	"strings"
	"testing"
)

func TestParseMarkdown(t *testing.T) {
	for _, tc := range []struct{ name, in, want string }{
		{"the text before a line break stays", "one\\\ntwo  \nthree<br>four",
			`[{"type":"paragraph","content":[{"type":"text","text":"one"},{"type":"hardBreak"},{"type":"text","text":"two"},{"type":"hardBreak"},{"type":"text","text":"three"},{"type":"hardBreak"},{"type":"text","text":"four"}]}]`},
		{"formatting in a link", "[**b** l](http://a.b)",
			`[{"type":"paragraph","content":[{"type":"text","marks":[{"type":"link","attrs":{"href":"http://a.b","target":"_blank"}},{"type":"bold"}],"text":"b"},{"type":"text","marks":[{"type":"link","attrs":{"href":"http://a.b","target":"_blank"}}],"text":" l"}]}]`},
		{"strikethrough", "~~no~~ 10~20~30",
			`[{"type":"paragraph","content":[{"type":"text","marks":[{"type":"strike"}],"text":"no"},{"type":"text","text":" 10~20~30"}]}]`},
		{"escapes and entities", `\#a \[\[b\]\] c&amp;d`,
			`[{"type":"paragraph","content":[{"type":"text","text":"#a [[b]] c\u0026d"}]}]`},
		{"an image splits its paragraph", "a ![i](x.png) b",
			`[{"type":"paragraph","content":[{"type":"text","text":"a"}]},{"type":"image","attrs":{"alt":"i","src":"x.png"}},{"type":"paragraph","content":[{"type":"text","text":"b"}]}]`},
		{"a toggle", "<details>\n<summary>S **b**</summary>\n\none\n\n- two\n\n</details>\n\nafter",
			`[{"type":"details","content":[{"type":"detailsSummary","content":[{"type":"text","text":"S "},{"type":"text","marks":[{"type":"bold"}],"text":"b"}]},{"type":"detailsContent","content":[{"type":"paragraph","content":[{"type":"text","text":"one"}]},{"type":"bulletList","content":[{"type":"listItem","content":[{"type":"paragraph","content":[{"type":"text","text":"two"}]}]}]}]}]},{"type":"paragraph","content":[{"type":"text","text":"after"}]}]`},
		{"a nested toggle", "<details><summary>A</summary>\n\n<details><summary>B</summary>\n\nx\n\n</details>\n\ny\n\n</details>",
			`[{"type":"details","content":[{"type":"detailsSummary","content":[{"type":"text","text":"A"}]},{"type":"detailsContent","content":[{"type":"details","content":[{"type":"detailsSummary","content":[{"type":"text","text":"B"}]},{"type":"detailsContent","content":[{"type":"paragraph","content":[{"type":"text","text":"x"}]}]}]},{"type":"paragraph","content":[{"type":"text","text":"y"}]}]}]}]`},
		{"a toggle in one block", "<details><summary>A</summary>\n  *x*\n</details>",
			`[{"type":"details","content":[{"type":"detailsSummary","content":[{"type":"text","text":"A"}]},{"type":"detailsContent","content":[{"type":"paragraph","content":[{"type":"text","marks":[{"type":"italic"}],"text":"x"}]}]}]}]`},
		{"other HTML keeps its text", "<div>\na &lt;b\n<img src=\"p.png\" alt='P'>\n</div>\n\n<!-- hidden -->",
			`[{"type":"paragraph","content":[{"type":"text","text":"a \u003cb"}]},{"type":"image","attrs":{"alt":"P","src":"p.png"}}]`},
		{"wiki links", "[[A b#c|d]] ![[p.png|300]] `[[code]]`",
			`[{"type":"paragraph","content":[{"type":"wikiLink","attrs":{"label":"d","target":"A b#c"}}]},{"type":"image","attrs":{"alt":"","src":"p.png","wiki":true}},{"type":"paragraph","content":[{"type":"text","marks":[{"type":"code"}],"text":"[[code]]"}]}]`},
		{"a bare address", "see https://a.b/c",
			`[{"type":"paragraph","content":[{"type":"text","text":"see "},{"type":"text","marks":[{"type":"link","attrs":{"href":"https://a.b/c","target":"_blank"}}],"text":"https://a.b/c"}]}]`},
	} {
		nodes, err := ParseMarkdown(tc.in, true)
		if err != nil {
			t.Errorf("%s: %v", tc.name, err)
			continue
		}
		got, _ := json.Marshal(nodes)
		if string(got) != tc.want {
			t.Errorf("%s:\n got %s\nwant %s", tc.name, got, tc.want)
		}
	}
}

func TestParseMarkdown_TooDeep(t *testing.T) {
	for name, in := range map[string]string{
		"quotes":   strings.Repeat("> ", 100_000) + "x",
		"emphasis": strings.Repeat("*a **b ", 2_000) + strings.Repeat("c** d* ", 2_000),
	} {
		if _, err := ParseMarkdown(in, false); !errors.Is(err, ErrMarkdownTooDeep) {
			t.Errorf("%s: %v", name, err)
		}
	}
	if _, err := ParseMarkdown(strings.Repeat("<details>", 5_000), true); err != nil {
		t.Errorf("details: %v", err)
	}
	if _, err := ParseMarkdown(strings.Repeat("-", 5_000), true); err != nil {
		t.Errorf("a long rule: %v", err)
	}
}
