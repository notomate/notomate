package handler

import (
	"io"
	"mime"
	"net/http"
	"path/filepath"
	"strings"
)

// setFileHeaders keeps an uploaded file from running as a page of this site,
// where it could act as whoever opens it. Media, PDFs and plain text open in
// the browser; an SVG opens without its scripts; the rest, HTML included, is
// downloaded. Images, players and fetches on our own pages are not affected.
func setFileHeaders(header http.Header, name string, f io.ReadSeeker) error {
	contentType := mime.TypeByExtension(strings.ToLower(filepath.Ext(name)))
	if contentType == "" {
		head := make([]byte, 512)
		n, err := io.ReadFull(f, head)
		if err != nil && err != io.EOF && err != io.ErrUnexpectedEOF {
			return err
		}
		if _, err := f.Seek(0, io.SeekStart); err != nil {
			return err
		}
		contentType = http.DetectContentType(head[:n])
	}
	mediaType, _, _ := mime.ParseMediaType(contentType)

	// Source code and data are shown as the text they are.
	if isTextExt(name) {
		contentType, mediaType = "text/plain; charset=utf-8", "text/plain"
	}

	header.Set("Content-Type", contentType)
	header.Set("X-Content-Type-Options", "nosniff")
	switch {
	case mediaType == "image/svg+xml":
		header.Set("Content-Security-Policy", "sandbox; default-src 'none'; img-src data:; style-src 'unsafe-inline'")
	case mediaType == "text/plain", mediaType == "application/pdf",
		strings.HasPrefix(mediaType, "image/"), strings.HasPrefix(mediaType, "audio/"), strings.HasPrefix(mediaType, "video/"):
	default:
		header.Set("Content-Security-Policy", "sandbox; default-src 'none'")
		header.Set("Content-Disposition", "attachment")
	}
	return nil
}

// isTextExt matches the text files that the files page previews
// (web/src/pages/workspace/files/FilesPage.tsx).
func isTextExt(name string) bool {
	switch strings.ToLower(filepath.Ext(name)) {
	case ".txt", ".md", ".json", ".xml", ".csv", ".log", ".js", ".ts", ".tsx", ".jsx", ".css", ".html",
		".py", ".go", ".java", ".c", ".cpp", ".h":
		return true
	}
	return false
}
