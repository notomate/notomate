package handler

import (
	"io"
	"net/http"
	"strings"
	"testing"
)

func TestSetFileHeaders(t *testing.T) {
	const page = "<html><script>alert(1)</script></html>"
	for _, c := range []struct {
		name, body, contentType string
		download, sandbox       bool
	}{
		{"a.html", page, "text/plain; charset=utf-8", false, false},
		{"a.HTML", page, "text/plain; charset=utf-8", false, false},
		{"a.xml", page, "text/plain; charset=utf-8", false, false},
		{"a.htm", page, "", true, true},
		{"a.xhtml", page, "", true, true},
		{"noext", page, "text/html; charset=utf-8", true, true},
		{"a.zip", "PK\x03\x04", "application/zip", true, true},
		{"a.svg", "<svg/>", "image/svg+xml", false, true},
		{"a.png", "", "image/png", false, false},
		{"a.pdf", "%PDF-1.7", "application/pdf", false, false},
		{"noext-video", "\x00\x00\x00\x18ftypmp42\x00\x00\x00\x00mp42isom", "video/mp4", false, false},
		{"empty", "", "text/plain; charset=utf-8", false, false},
	} {
		h, f := http.Header{}, strings.NewReader(c.body)
		if err := setFileHeaders(h, c.name, f); err != nil {
			t.Fatal(c.name, err)
		}
		if got := h.Get("Content-Type"); c.contentType != "" && got != c.contentType {
			t.Errorf("%s: type %q, want %q", c.name, got, c.contentType)
		}
		if got := h.Get("Content-Disposition") == "attachment"; got != c.download {
			t.Errorf("%s: download %v, want %v", c.name, got, c.download)
		}
		if got := strings.HasPrefix(h.Get("Content-Security-Policy"), "sandbox"); got != c.sandbox {
			t.Errorf("%s: sandbox %v, want %v", c.name, got, c.sandbox)
		}
		if h.Get("X-Content-Type-Options") != "nosniff" {
			t.Errorf("%s: may be sniffed", c.name)
		}
		if rest, _ := io.ReadAll(f); string(rest) != c.body {
			t.Errorf("%s: the file is no longer at its start", c.name)
		}
	}
}
