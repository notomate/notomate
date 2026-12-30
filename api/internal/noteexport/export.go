// Package noteexport writes a workspace as a zip archive that is useful
// without Notomate: each note as a Markdown file, the attachments, and the
// views (kanban boards, calendars, ...) as JSON. A manifest and each note's own
// content are added for noteimport, as Markdown can't hold every block.
package noteexport

import (
	"archive/zip"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"net/url"
	"path"
	"regexp"
	"strconv"
	"strings"
	"time"
	"unicode"

	"github.com/notomate/notomate/internal/db"
	"github.com/notomate/notomate/internal/model"
	"github.com/notomate/notomate/internal/storage"
)

const pageSize = 100

// ManifestName is the archive's manifest. The content of its notes is in
// ContentFolder, which is hidden as only noteimport reads it.
const (
	ManifestName    = "notomate.json"
	ManifestVersion = 1
	ContentFolder   = ".notomate"
	ProblemsName    = "export-problems.txt"
)

// Manifest says what the files of an archive were in the workspace.
type Manifest struct {
	Version     int            `json:"notomate_export"`
	WorkspaceID string         `json:"workspace_id"`
	Notes       []ManifestNote `json:"notes"`
	Files       []ManifestFile `json:"files"`
	Views       []ManifestView `json:"views"`
}

type ManifestNote struct {
	ID       string `json:"id"`
	ParentID string `json:"parent_id,omitempty"`
	Path     string `json:"path"`
	// SHA256 is of the Markdown file: once that is edited, it is what counts,
	// not the content beside it.
	SHA256  string `json:"sha256"`
	Content string `json:"content"` // path of the TipTap JSON
}

type ManifestFile struct {
	Name string `json:"name"` // the stored name, as in the file's address
	Path string `json:"path"`
}

type ManifestView struct {
	ID   string `json:"id"`
	Path string `json:"path"`
}

type exporter struct {
	db          db.DB
	storage     storage.Storage
	workspaceID string
	userID      string
	zip         *zip.Writer

	used     map[string]bool   // paths taken, lower case
	notes    map[string]string // note id -> path
	views    map[string]string // view id -> path
	files    map[string]string // stored file name -> path
	problems []string
	manifest Manifest
}

// Write writes the archive of what the user can see in the workspace: its
// notes except other people's private ones and the trash, every attachment
// and every view.
func Write(w io.Writer, database db.DB, store storage.Storage, workspaceID, userID string) error {
	e := &exporter{
		db: database, storage: store, workspaceID: workspaceID, userID: userID, zip: zip.NewWriter(w),
		used: map[string]bool{}, notes: map[string]string{}, views: map[string]string{}, files: map[string]string{},
		manifest: Manifest{
			Version: ManifestVersion, WorkspaceID: workspaceID,
			Notes: []ManifestNote{}, Files: []ManifestFile{}, Views: []ManifestView{},
		},
	}
	for _, name := range []string{ManifestName, ProblemsName, ContentFolder} {
		e.used[strings.ToLower(name)] = true
	}
	// Names first, as notes link to each other, to files and to views.
	noteIDs, err := e.nameNotes()
	if err != nil {
		return err
	}
	views, err := e.nameViews()
	if err != nil {
		return err
	}
	files, err := e.nameFiles()
	if err != nil {
		return err
	}
	for _, id := range noteIDs {
		if err := e.writeNote(id); err != nil {
			return err
		}
	}
	for _, v := range views {
		if err := e.writeView(v); err != nil {
			return err
		}
	}
	for _, f := range files {
		if err := e.writeFile(f); err != nil {
			return err
		}
	}
	if len(e.problems) > 0 {
		if err := e.write(ProblemsName, "", []byte(strings.Join(e.problems, "\n")+"\n")); err != nil {
			return err
		}
	}
	manifest, err := json.MarshalIndent(e.manifest, "", "  ")
	if err != nil {
		return err
	}
	if err := e.write(ManifestName, "", manifest); err != nil {
		return err
	}
	return e.zip.Close()
}

// nameNotes gives every note a path. A sub-page goes in a folder named after
// its parent, when that is exported too.
func (e *exporter) nameNotes() ([]string, error) {
	type info struct{ title, parent string }
	infos := map[string]info{}
	var ids []string
	for page := 1; ; page++ {
		notes, err := e.db.FindNotes(model.NoteFilter{
			WorkspaceID: e.workspaceID, UserID: e.userID, Archived: model.ArchivedInclude,
			SortAsc: true, PageNumber: page, PageSize: pageSize,
		})
		if err != nil {
			return nil, err
		}
		for _, n := range notes {
			if _, seen := infos[n.ID]; !seen {
				infos[n.ID] = info{n.Title, n.ParentID}
				ids = append(ids, n.ID)
			}
		}
		if len(notes) < pageSize {
			break
		}
	}

	var name func(id string, visiting map[string]bool)
	name = func(id string, visiting map[string]bool) {
		n, ok := infos[id]
		if !ok || e.notes[id] != "" || visiting[id] {
			return
		}
		visiting[id] = true
		name(n.parent, visiting)
		folder := "notes"
		if parent := e.notes[n.parent]; parent != "" {
			folder = strings.TrimSuffix(parent, ".md")
		}
		e.notes[id] = e.path(folder, first(n.title, "Untitled"), ".md")
	}
	for _, id := range ids {
		name(id, map[string]bool{})
	}
	return ids, nil
}

func (e *exporter) nameViews() ([]model.View, error) {
	var all []model.View
	for page := 1; ; page++ {
		views, err := e.db.FindViews(model.ViewFilter{WorkspaceID: e.workspaceID, PageNumber: page, PageSize: pageSize})
		if err != nil {
			return nil, err
		}
		for _, v := range views {
			if e.views[v.ID] == "" {
				e.views[v.ID] = e.path("views", first(v.Name, v.Type), ".json")
				all = append(all, v)
			}
		}
		if len(views) < pageSize {
			return all, nil
		}
	}
}

func (e *exporter) nameFiles() ([]model.File, error) {
	files, err := e.db.FindFiles(model.FileFilter{WorkspaceID: e.workspaceID})
	if err != nil {
		return nil, err
	}
	for _, f := range files {
		original := first(f.OriginalFilename, f.Name)
		ext := path.Ext(original)
		e.files[f.Name] = e.path("files", strings.TrimSuffix(original, ext), ext)
	}
	return files, nil
}

func (e *exporter) writeNote(id string) error {
	n, err := e.db.FindNote(model.Note{ID: id})
	if err != nil {
		// Deleted or made private while the export runs.
		e.problems = append(e.problems, fmt.Sprintf("%s: the note could not be read", e.notes[id]))
		return nil
	}
	if n.Visibility == "private" && n.CreatedBy != e.userID {
		return nil
	}
	at := e.notes[id]

	var b strings.Builder
	b.WriteString("---\n")
	field := func(key, value string) {
		if value != "" {
			// A JSON string is a valid YAML one.
			quoted, _ := json.Marshal(value)
			fmt.Fprintf(&b, "%s: %s\n", key, quoted)
		}
	}
	field("title", n.Title)
	field("created", n.CreatedAt)
	field("updated", n.UpdatedAt)
	field("visibility", n.Visibility)
	if n.Pinned {
		b.WriteString("pinned: true\n")
	}
	if n.ArchivedAt != nil {
		field("archived", *n.ArchivedAt)
	}
	b.WriteString("---\n\n")
	if n.Title != "" {
		b.WriteString("# " + escape(oneLine(n.Title)) + "\n\n")
	}
	b.WriteString(Markdown(n.Content, Links{
		URL:  func(u string) string { return e.link(at, u) },
		Note: func(id string) string { return relative(at, e.notes[id]) },
		View: func(id string) string { return relative(at, e.views[id]) },
	}))
	b.WriteString("\n")
	if err := e.write(at, n.UpdatedAt, []byte(b.String())); err != nil {
		return err
	}
	content := path.Join(ContentFolder, safeName(n.ID)+".json")
	if err := e.write(content, n.UpdatedAt, []byte(n.Content)); err != nil {
		return err
	}
	sum := sha256.Sum256([]byte(b.String()))
	e.manifest.Notes = append(e.manifest.Notes, ManifestNote{
		ID: n.ID, ParentID: n.ParentID, Path: at, SHA256: hex.EncodeToString(sum[:]), Content: content,
	})
	return nil
}

type viewFile struct {
	model.View
	Data    json.RawMessage `json:"data,omitempty"`
	Objects []objectFile    `json:"objects"`
}

type objectFile struct {
	model.ViewObject
	Data json.RawMessage `json:"data,omitempty"`
}

func (e *exporter) writeView(v model.View) error {
	objects, err := e.db.FindViewObjects(model.ViewObjectFilter{ViewID: v.ID})
	if err != nil {
		return err
	}
	out := viewFile{View: v, Data: raw(v.Data), Objects: make([]objectFile, len(objects))}
	for i, o := range objects {
		out.Objects[i] = objectFile{ViewObject: o, Data: raw(o.Data)}
	}
	body, err := json.MarshalIndent(out, "", "  ")
	if err != nil {
		return err
	}
	e.manifest.Views = append(e.manifest.Views, ManifestView{ID: v.ID, Path: e.views[v.ID]})
	return e.write(e.views[v.ID], v.UpdatedAt, body)
}

func (e *exporter) writeFile(f model.File) error {
	at := e.files[f.Name]
	src, err := e.storage.Load([]string{e.workspaceID, f.Name})
	if err != nil {
		e.problems = append(e.problems, at+": the file is missing from storage")
		return nil
	}
	defer src.Close()
	// Images, audio and video don't get smaller, and make up most of it.
	dst, err := e.create(at, f.UpdatedAt, zip.Store)
	if err != nil {
		return err
	}
	e.manifest.Files = append(e.manifest.Files, ManifestFile{Name: f.Name, Path: at})
	_, err = io.Copy(dst, src)
	return err
}

func (e *exporter) write(name, modified string, body []byte) error {
	w, err := e.create(name, modified, zip.Deflate)
	if err != nil {
		return err
	}
	_, err = w.Write(body)
	return err
}

func (e *exporter) create(name, modified string, method uint16) (io.Writer, error) {
	at, err := time.Parse(time.RFC3339, modified)
	if err != nil {
		at = time.Now().UTC()
	}
	return e.zip.CreateHeader(&zip.FileHeader{Name: name, Method: method, Modified: at})
}

// path picks a free path in folder for a name. Compared in lower case, as
// Windows and macOS do.
func (e *exporter) path(folder, name, ext string) string {
	base := path.Join(folder, safeName(name))
	ext = safeExt.ReplaceAllString(ext, "")
	p := base + ext
	for i := 2; e.used[strings.ToLower(p)]; i++ {
		p = base + " " + strconv.Itoa(i) + ext
	}
	e.used[strings.ToLower(p)] = true
	return p
}

// link maps the address of one of the workspace's files or notes to where it
// is in the archive.
func (e *exporter) link(from, address string) string {
	u, err := url.Parse(address)
	if err != nil {
		return address
	}
	if m := filePath.FindStringSubmatch(u.Path); m != nil && m[1] == e.workspaceID && e.files[m[2]] != "" {
		return relative(from, e.files[m[2]])
	}
	if m := notePath.FindStringSubmatch(u.Path); m != nil && m[1] == e.workspaceID && e.notes[m[2]] != "" {
		return relative(from, e.notes[m[2]])
	}
	return address
}

var (
	filePath = regexp.MustCompile(`/api/v1/workspaces/([^/]+)/files/([^/]+)$`)
	notePath = regexp.MustCompile(`/workspaces/([^/]+)/notes/([^/]+)$`)
	safeExt  = regexp.MustCompile(`[^.\p{L}\p{N}_-]`)
	// Names Windows keeps for devices.
	reserved = regexp.MustCompile(`(?i)^(con|prn|aux|nul|com\d|lpt\d)$`)
)

const maxNameRunes = 80

// safeName makes a title usable as a file name on every system. It never
// contains a path separator, so no title can place a file outside its folder.
func safeName(s string) string {
	s = strings.Map(func(r rune) rune {
		if unicode.IsControl(r) || strings.ContainsRune(`/\:*?"<>|`, r) {
			return ' '
		}
		return r
	}, s)
	s = strings.Join(strings.Fields(s), " ")
	if r := []rune(s); len(r) > maxNameRunes {
		s = string(r[:maxNameRunes])
	}
	// "." and ".." too; Windows also drops trailing dots.
	s = strings.Trim(s, " .")
	if s == "" {
		return "Untitled"
	}
	if reserved.MatchString(s) {
		return s + "_"
	}
	return s
}

// relative is the link from one file of the archive to another.
func relative(from, to string) string {
	if to == "" {
		return ""
	}
	parts := strings.Split(to, "/")
	for i, p := range parts {
		parts[i] = url.PathEscape(p)
	}
	return strings.Repeat("../", strings.Count(from, "/")) + strings.Join(parts, "/")
}

// raw embeds a stored JSON document, or its text when it isn't one.
func raw(s string) json.RawMessage {
	if s == "" {
		return nil
	}
	if json.Valid([]byte(s)) {
		return json.RawMessage(s)
	}
	quoted, _ := json.Marshal(s)
	return quoted
}
