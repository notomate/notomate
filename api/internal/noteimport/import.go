// Package noteimport creates notes from a zip archive of Markdown files, or
// from one such file. It takes back what noteexport writes, blocks Markdown
// can't hold and views included, and folders of notes from other apps, such
// as an Obsidian vault.
package noteimport

import (
	"archive/zip"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"path"
	"regexp"
	"slices"
	"sort"
	"strings"
	"time"
	"unicode/utf8"

	"golang.org/x/text/encoding"
	"golang.org/x/text/encoding/simplifiedchinese"
	"golang.org/x/text/encoding/traditionalchinese"
	"golang.org/x/text/unicode/norm"

	"github.com/notomate/notomate/internal/db"
	"github.com/notomate/notomate/internal/model"
	"github.com/notomate/notomate/internal/noteexport"
	"github.com/notomate/notomate/internal/notefile"
	"github.com/notomate/notomate/internal/util"
)

// Limits on what is held in memory, and on archives that unpack to far more
// than their own size.
const (
	maxEntries     = 100_000
	maxNoteSize    = 8 << 20
	maxTextTotal   = 256 << 20
	unpackedFloor  = 1 << 30
	unpackedFactor = 20
	maxProblems    = 200
)

// Errors that mean the file itself can't be imported.
var (
	ErrNotArchive = errors.New("the file is not a readable zip archive")
	ErrNoNotes    = errors.New("the file holds no Markdown notes")
	ErrTooLarge   = errors.New("the archive is too large")
)

// Target is where the notes go.
type Target struct {
	DB          db.DB
	WorkspaceID string
	UserID      string
	Visibility  string // of every note and view: "private" or "workspace"
	// MaxFileSize is the largest attachment to keep; 0 for any.
	MaxFileSize int64
	SaveFile    func(originalName string, size int64, r io.Reader) (model.File, error)
	DeleteFile  func(f model.File)
}

// Result says what was imported. Problems lists what was left out.
type Result struct {
	Notes    int      `json:"notes"`
	Files    int      `json:"files"`
	Views    int      `json:"views"`
	Problems []string `json:"problems"`
}

type note struct {
	id, path   string
	parent     *note
	title      string
	created    string
	updated    string
	pinned     bool
	archived   *string
	content    string
	folder     bool                   // made for a folder without a note of its own
	markdown   string                 // for notes without their own content
	front      map[string]interface{} // properties left over
	tags       []string
	badFront   string
	linked     map[*note]bool
	hasContent bool
}

type view struct {
	path    string
	model   model.View
	objects []model.ViewObject
}

// target is what a path in the archive became; one field is set.
type target struct {
	note *note
	file *model.File
	view *view
}

type importer struct {
	Target
	now      string
	manifest *noteexport.Manifest

	entries map[string]*zip.File // by path
	files   []string             // paths of the attachments
	notes   []*note
	views   []*view

	exact map[string]target // by path
	fold  map[string]target // by path in lower case
	base  map[string]target // by file name in lower case, for wiki links

	ids       map[string]string // old note, view and object ids to new ones
	oldFiles  map[string]string // stored file name to the new address
	textLeft  int64
	bytesLeft int64
	result    Result
}

// Run imports a file. Everything is created, or nothing is.
func Run(r io.ReaderAt, size int64, filename string, t Target) (Result, error) {
	im := &importer{
		Target: t, now: time.Now().UTC().Format(time.RFC3339),
		entries: map[string]*zip.File{},
		exact:   map[string]target{}, fold: map[string]target{}, base: map[string]target{},
		ids: map[string]string{}, oldFiles: map[string]string{},
		textLeft:  maxTextTotal,
		bytesLeft: max(unpackedFloor, size*unpackedFactor),
		result:    Result{Problems: []string{}},
	}
	var err error
	if isMarkdown(filename) {
		err = im.readSingle(r, size, filename)
	} else {
		err = im.readArchive(r, size)
	}
	if err != nil {
		return Result{}, err
	}

	var saved []model.File
	undo := func() {
		for _, f := range saved {
			t.DeleteFile(f)
		}
	}
	if err := im.saveFiles(&saved); err != nil {
		undo()
		return Result{}, err
	}
	for _, n := range im.notes {
		im.convert(n)
	}
	im.linkChildren()
	if err := im.store(); err != nil {
		undo()
		return Result{}, err
	}
	im.result.Notes, im.result.Files, im.result.Views = len(im.notes), len(saved), len(im.views)
	return im.result, nil
}

func (im *importer) problem(format string, args ...interface{}) {
	if len(im.result.Problems) < maxProblems {
		im.result.Problems = append(im.result.Problems, fmt.Sprintf(format, args...))
	}
}

func isMarkdown(name string) bool {
	switch strings.ToLower(path.Ext(name)) {
	case ".md", ".markdown":
		return true
	}
	return false
}

func stem(p string) string { return strings.TrimSuffix(p, path.Ext(p)) }

// ---------------------------------------------------------------- reading

func (im *importer) readSingle(r io.ReaderAt, size int64, filename string) error {
	if size > maxNoteSize {
		return ErrTooLarge
	}
	body, err := io.ReadAll(io.NewSectionReader(r, 0, size))
	if err != nil {
		return err
	}
	n := &note{id: util.NewId(), path: cleanPath(path.Base(filename)), created: im.now, updated: im.now}
	im.readMarkdown(n, body)
	im.addNote(n)
	return nil
}

func (im *importer) readArchive(r io.ReaderAt, size int64) error {
	zr, err := zip.NewReader(r, size)
	// Paths are only names here, nothing is unpacked to disk.
	if err != nil && !errors.Is(err, zip.ErrInsecurePath) {
		return ErrNotArchive
	}
	if len(zr.File) > maxEntries {
		return ErrTooLarge
	}
	var paths []string
	for _, f := range zr.File {
		p := cleanPath(decodeName(f))
		if p == "" || f.FileInfo().IsDir() {
			continue
		}
		for name, i := p, 2; im.entries[p] != nil; i++ {
			p = fmt.Sprintf("%s %d%s", stem(name), i, path.Ext(name))
		}
		if f.Flags&1 != 0 {
			im.problem("%s: encrypted", p)
			continue
		}
		im.entries[p] = f
		paths = append(paths, p)
	}
	sort.Strings(paths)

	if err := im.readManifest(); err != nil {
		return err
	}
	viewPaths := map[string]bool{}
	if im.manifest != nil {
		for _, v := range im.manifest.Views {
			viewPaths[v.Path] = true
		}
	}
	for _, p := range paths {
		switch {
		case p == noteexport.ManifestName && im.manifest != nil, p == noteexport.ProblemsName, isHidden(p):
		case isMarkdown(p):
			if err := im.readNote(p); err != nil {
				return err
			}
		case viewPaths[p], im.manifest == nil && strings.HasPrefix(p, "views/") && path.Ext(p) == ".json":
			isView, err := im.readView(p)
			if err != nil {
				return err
			}
			if !isView {
				im.files = append(im.files, p)
			}
		default:
			im.files = append(im.files, p)
		}
	}
	if len(im.notes) == 0 && len(im.views) == 0 {
		return ErrNoNotes
	}
	im.nest()
	return im.readContents()
}

// decodeName reads names that aren't UTF-8 as Windows writes them in Chinese.
func decodeName(f *zip.File) string {
	if utf8.ValidString(f.Name) {
		return f.Name
	}
	for _, enc := range []encoding.Encoding{traditionalchinese.Big5, simplifiedchinese.GB18030} {
		if name, err := enc.NewDecoder().String(f.Name); err == nil && !strings.ContainsRune(name, utf8.RuneError) {
			return name
		}
	}
	return f.Name
}

// cleanPath makes an entry's name a relative path with "/"; "" if it can't be.
func cleanPath(name string) string {
	name = strings.ReplaceAll(strings.ToValidUTF8(name, "_"), `\`, "/")
	// macOS writes accents and Hangul decomposed, links to them don't.
	name = strings.TrimPrefix(path.Clean("/"+norm.NFC.String(name)), "/")
	if len(name) > 4096 {
		return ""
	}
	return name
}

// isHidden reports what an app or system keeps for itself, like .obsidian.
func isHidden(p string) bool {
	for _, part := range strings.Split(p, "/") {
		if strings.HasPrefix(part, ".") || part == "__MACOSX" {
			return true
		}
	}
	switch strings.ToLower(path.Base(p)) {
	case "thumbs.db", "desktop.ini":
		return true
	}
	return false
}

// readText reads an entry that is kept in memory; nil if it can't be read.
func (im *importer) readText(p string) ([]byte, error) {
	f := im.entries[p]
	if f == nil {
		return nil, nil
	}
	src, err := f.Open()
	if err != nil {
		im.problem("%s: could not be read", p)
		return nil, nil
	}
	defer src.Close()
	body, err := io.ReadAll(io.LimitReader(src, maxNoteSize+1))
	if err != nil {
		im.problem("%s: could not be read", p)
		return nil, nil
	}
	if len(body) > maxNoteSize {
		im.problem("%s: too large", p)
		return nil, nil
	}
	if im.textLeft -= int64(len(body)); im.textLeft < 0 {
		return nil, ErrTooLarge
	}
	return body, nil
}

func (im *importer) readManifest() error {
	if im.entries[noteexport.ManifestName] == nil {
		return nil
	}
	body, err := im.readText(noteexport.ManifestName)
	if err != nil {
		return err
	}
	var m noteexport.Manifest
	if json.Unmarshal(body, &m) != nil || m.Version < 1 {
		return nil
	}
	if m.Version > noteexport.ManifestVersion {
		im.problem("%s: from a newer version, so only the Markdown was imported", noteexport.ManifestName)
		return nil
	}
	im.manifest = &m
	return nil
}

func (im *importer) readNote(p string) error {
	body, err := im.readText(p)
	if err != nil || body == nil {
		return err
	}
	at := im.now
	if m := im.entries[p].Modified; m.Year() > 1980 && m.Before(time.Now()) {
		at = m.UTC().Format(time.RFC3339)
	}
	n := &note{id: util.NewId(), path: p, created: at, updated: at}
	im.readMarkdown(n, body)
	im.addNote(n)
	return nil
}

func (im *importer) addNote(n *note) {
	n.linked = map[*note]bool{}
	im.notes = append(im.notes, n)
	im.index(n.path, target{note: n})
}

func (im *importer) index(p string, t target) {
	im.exact[p] = t
	add := func(m map[string]target, key string) {
		if _, taken := m[key]; !taken {
			m[key] = t
		}
	}
	add(im.fold, strings.ToLower(p))
	add(im.base, strings.ToLower(path.Base(p)))
}

// nest gives notes their parents: the note a folder is named after, and a new
// page for a folder without one.
func (im *importer) nest() {
	if im.manifest != nil {
		byID := map[string]*note{}
		for _, m := range im.manifest.Notes {
			if n := im.exact[m.Path].note; n != nil && byID[m.ID] == nil {
				byID[m.ID] = n
				im.ids[m.ID] = n.id
			}
		}
		for _, m := range im.manifest.Notes {
			if n, parent := byID[m.ID], byID[m.ParentID]; n != nil && parent != nil && !parent.isInside(n) {
				n.parent = parent
			}
		}
	}

	top := commonFolder(im.notes)
	folders := map[string]*note{}
	var folder func(dir string) *note
	folder = func(dir string) *note {
		if dir == top || dir == "." || !strings.HasPrefix(dir+"/", prefix(top)) {
			return nil
		}
		if n := folders[dir]; n != nil {
			return n
		}
		for _, ext := range []string{".md", ".markdown"} {
			if n := im.exact[dir+ext].note; n != nil {
				folders[dir] = n
				return n
			}
		}
		n := &note{
			id: util.NewId(), path: dir, title: path.Base(dir), folder: true,
			created: im.now, updated: im.now, linked: map[*note]bool{},
		}
		folders[dir] = n
		n.parent = folder(path.Dir(dir))
		im.notes = append(im.notes, n)
		return n
	}
	inManifest := map[string]bool{}
	if im.manifest != nil {
		for _, m := range im.manifest.Notes {
			inManifest[m.Path] = true
		}
	}
	for _, n := range slices.Clone(im.notes) {
		if !inManifest[n.path] {
			if parent := folder(path.Dir(n.path)); parent != nil && !parent.isInside(n) {
				n.parent = parent
			}
		}
	}
}

func (n *note) isInside(other *note) bool {
	for p := n; p != nil; p = p.parent {
		if p == other {
			return true
		}
	}
	return false
}

func prefix(dir string) string {
	if dir == "." {
		return ""
	}
	return dir + "/"
}

// commonFolder is the innermost folder all notes are in.
func commonFolder(notes []*note) string {
	if len(notes) == 0 {
		return "."
	}
	top := path.Dir(notes[0].path)
	for _, n := range notes[1:] {
		for top != "." && !strings.HasPrefix(n.path, top+"/") {
			top = path.Dir(top)
		}
	}
	return top
}

// readContents reads the notes' own content, for those whose Markdown is as
// it was exported.
func (im *importer) readContents() error {
	if im.manifest == nil {
		return nil
	}
	for _, m := range im.manifest.Notes {
		n := im.exact[m.Path].note
		if n == nil || n.hasContent || im.ids[m.ID] != n.id {
			continue
		}
		if im.hash(m.Path) != m.SHA256 {
			continue
		}
		body, err := im.readText(m.Content)
		if err != nil {
			return err
		}
		if body == nil {
			continue
		}
		if len(strings.TrimSpace(string(body))) > 0 {
			var doc map[string]interface{}
			dec := json.NewDecoder(strings.NewReader(string(body)))
			dec.UseNumber()
			// Decode reads the first value only: old notes may hold duplicated content.
			if dec.Decode(&doc) != nil || doc["type"] != "doc" {
				continue
			}
		}
		n.content, n.hasContent = string(body), true
	}
	return nil
}

func (im *importer) hash(p string) string {
	f := im.entries[p]
	if f == nil {
		return ""
	}
	src, err := f.Open()
	if err != nil {
		return ""
	}
	defer src.Close()
	h := sha256.New()
	if _, err := io.Copy(h, io.LimitReader(src, maxNoteSize)); err != nil {
		return ""
	}
	return hex.EncodeToString(h.Sum(nil))
}

var viewTypes = map[string]bool{
	"map": true, "calendar": true, "kanban": true, "whiteboard": true, "spreadsheet": true, "tierlist": true,
}

func (im *importer) readView(p string) (bool, error) {
	body, err := im.readText(p)
	if err != nil || body == nil {
		return false, err
	}
	var in struct {
		model.View
		Data    json.RawMessage `json:"data"`
		Objects []struct {
			model.ViewObject
			Data json.RawMessage `json:"data"`
		} `json:"objects"`
	}
	if json.Unmarshal(body, &in) != nil || !viewTypes[in.Type] || in.Objects == nil {
		return false, nil
	}
	v := &view{path: p, model: in.View}
	v.model.ID = util.NewId()
	v.model.Data = stored(in.Data)
	v.model.CreatedAt, v.model.UpdatedAt = im.dates(in.CreatedAt, in.UpdatedAt)
	if in.ID != "" {
		im.ids[in.ID] = v.model.ID
	}
	for _, o := range in.Objects {
		object := o.ViewObject
		object.ID, object.ViewID = util.NewId(), v.model.ID
		object.Data = stored(o.Data)
		object.CreatedAt, object.UpdatedAt = im.dates(o.CreatedAt, o.UpdatedAt)
		if o.ID != "" {
			im.ids[o.ID] = object.ID
		}
		v.objects = append(v.objects, object)
	}
	im.views = append(im.views, v)
	im.index(p, target{view: v})
	return true, nil
}

// stored is the text noteexport embedded in a view's JSON.
func stored(data json.RawMessage) string {
	if len(data) == 0 || string(data) == "null" {
		return ""
	}
	var s string
	if json.Unmarshal(data, &s) == nil && !json.Valid([]byte(s)) {
		return s
	}
	return string(data)
}

var timestamp = regexp.MustCompile(`^\d{4}-\d\d-\d\d[T ]\d\d:\d\d:\d\d`)

func (im *importer) dates(created, updated string) (string, string) {
	valid := func(s string) bool { return len(s) <= 64 && timestamp.MatchString(s) }
	if !valid(created) {
		created = im.now
	}
	if !valid(updated) {
		updated = created
	}
	return created, updated
}

// ---------------------------------------------------------------- storing

// capped fails once an archive has unpacked to more than allowed.
type capped struct {
	r    io.Reader
	left *int64
}

func (c capped) Read(p []byte) (int, error) {
	n, err := c.r.Read(p)
	if *c.left -= int64(n); *c.left < 0 {
		return 0, ErrTooLarge
	}
	return n, err
}

func (im *importer) saveFiles(saved *[]model.File) error {
	names := map[string]string{}
	if im.manifest != nil {
		for _, f := range im.manifest.Files {
			names[f.Path] = f.Name
		}
	}
	for _, p := range im.files {
		f := im.entries[p]
		if im.MaxFileSize > 0 && f.UncompressedSize64 > uint64(im.MaxFileSize) {
			im.problem("%s: larger than uploads may be", p)
			continue
		}
		src, err := f.Open()
		if err != nil {
			im.problem("%s: could not be read", p)
			continue
		}
		in := &failures{r: capped{src, &im.bytesLeft}}
		file, err := im.SaveFile(shorten(path.Base(p), 200), int64(f.UncompressedSize64), in)
		src.Close()
		if in.err != nil && err == nil {
			// The storage took what there was of a damaged file.
			im.DeleteFile(file)
		}
		switch {
		case errors.Is(in.err, ErrTooLarge):
			return ErrTooLarge
		case in.err != nil:
			im.problem("%s: could not be read", p)
			continue
		case err != nil:
			return fmt.Errorf("save %s: %w", p, err)
		}
		*saved = append(*saved, file)
		im.index(p, target{file: &file})
		if name := names[p]; name != "" {
			im.oldFiles[name] = im.fileURL(file)
		}
	}
	return nil
}

// failures remembers an error of reading, to tell it from one of writing.
type failures struct {
	r   io.Reader
	err error
}

func (f *failures) Read(p []byte) (int, error) {
	n, err := f.r.Read(p)
	if err != nil && err != io.EOF {
		f.err = err
	}
	return n, err
}

func shorten(name string, runes int) string {
	r := []rune(name)
	if len(r) <= runes {
		return name
	}
	ext := []rune(path.Ext(name))
	if len(ext) > 20 {
		ext = nil
	}
	return string(r[:runes-len(ext)]) + string(ext)
}

func (im *importer) store() error {
	tx, err := im.DB.Begin(context.Background())
	if err != nil {
		return err
	}
	done := false
	defer func() {
		// Also on a panic, or the open transaction would keep SQLite locked.
		if !done {
			tx.Rollback()
		}
	}()
	stored, err := im.create(tx)
	if err != nil {
		return err
	}
	if err := tx.Commit(); err != nil {
		return err
	}
	done = true
	for _, n := range stored {
		notefile.SyncNote(im.DB, n)
	}
	return nil
}

func (im *importer) create(tx db.DB) ([]model.Note, error) {
	var out []model.Note
	created := map[*note]bool{}
	var add func(n *note) error
	add = func(n *note) error {
		if created[n] {
			return nil
		}
		created[n] = true
		m := model.Note{
			WorkspaceID: im.WorkspaceID, ID: n.id, Title: n.title, Content: n.content,
			Visibility: im.Visibility, Pinned: n.pinned, ArchivedAt: n.archived,
			CreatedAt: n.created, CreatedBy: im.UserID, UpdatedAt: n.updated, UpdatedBy: im.UserID,
		}
		if n.parent != nil {
			if err := add(n.parent); err != nil {
				return err
			}
			m.ParentID = n.parent.id
		}
		if err := tx.CreateNote(m); err != nil {
			return fmt.Errorf("create note %s: %w", n.path, err)
		}
		out = append(out, m)
		return nil
	}
	for _, n := range im.notes {
		if err := add(n); err != nil {
			return nil, err
		}
	}
	for _, v := range im.views {
		m := v.model
		m.WorkspaceID, m.Visibility = im.WorkspaceID, im.Visibility
		m.CreatedBy, m.UpdatedBy = im.UserID, im.UserID
		m.NoteID = im.ids[m.NoteID]
		m.Name = shorten(m.Name, 250)
		m.Data = im.remapJSON(m.Data)
		if err := tx.CreateView(m); err != nil {
			return nil, fmt.Errorf("create view %s: %w", v.path, err)
		}
		for _, o := range v.objects {
			o.CreatedBy, o.UpdatedBy = im.UserID, im.UserID
			o.Name = shorten(o.Name, 250)
			o.Data = im.remapJSON(o.Data)
			if err := tx.CreateViewObject(o); err != nil {
				return nil, fmt.Errorf("create view %s: %w", v.path, err)
			}
		}
	}
	return out, nil
}

func validText(b []byte) string {
	s := strings.TrimPrefix(string(b), "\ufeff")
	if !utf8.ValidString(s) {
		s = strings.ToValidUTF8(s, "\ufffd")
	}
	// PostgreSQL has no NUL in text.
	return strings.ReplaceAll(strings.ReplaceAll(s, "\x00", ""), "\r\n", "\n")
}
