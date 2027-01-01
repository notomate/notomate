package model

// NoteSearch is a note's normalized searchable text (see internal/search).
type NoteSearch struct {
	NoteID      string `gorm:"primaryKey"`
	WorkspaceID string
	Body        string
	TasksOpen   int // unchecked to-do items
	TasksDone   int // checked to-do items
}

func (NoteSearch) TableName() string { return "note_search" }

// NoteTag is one tag of a note. TagNorm is the normalized form used for
// matching; Tag keeps the spelling shown to users.
type NoteTag struct {
	WorkspaceID string `json:"-"`
	NoteID      string `json:"-" gorm:"primaryKey"`
	Tag         string `json:"tag"`
	TagNorm     string `json:"-" gorm:"primaryKey"`
}

// NoteLocation is one coordinate found in a note: a location block, a Google
// map marker, place or route waypoint.
type NoteLocation struct {
	WorkspaceID string  `json:"-"`
	NoteID      string  `json:"-" gorm:"primaryKey"`
	Seq         int     `json:"-" gorm:"primaryKey;autoIncrement:false"`
	Source      string  `json:"source"`
	Name        string  `json:"name"`
	Address     string  `json:"address"`
	Lat         float64 `json:"lat"`
	Lng         float64 `json:"lng"`
}

// NoteBlock counts the nodes of one type in a note (e.g. "image": 3).
type NoteBlock struct {
	WorkspaceID string `json:"-"`
	NoteID      string `json:"-" gorm:"primaryKey"`
	Type        string `json:"type" gorm:"primaryKey"`
	Count       int    `json:"count"`
}

// NoteEvent is the time of a calendar block: its days as YYYY-MM-DD and, unless
// it lasts all day, its times as HH:MM. The times are the author's wall clock,
// with no time zone.
type NoteEvent struct {
	WorkspaceID string `json:"-"`
	NoteID      string `json:"-" gorm:"primaryKey"`
	Seq         int    `json:"-" gorm:"primaryKey;autoIncrement:false"`
	Date        string `json:"date"`
	EndDate     string `json:"end_date"`             // the last day; Date for a single day
	StartTime   string `json:"start_time,omitempty"` // empty when it lasts all day
	EndTime     string `json:"end_time,omitempty"`   // on EndDate; empty when open-ended
	Title       string `json:"title"`
}

// NoteRating is the value of a rating block, out of MaxRating stars.
type NoteRating struct {
	WorkspaceID string  `json:"-"`
	NoteID      string  `json:"-" gorm:"primaryKey"`
	Seq         int     `json:"-" gorm:"primaryKey;autoIncrement:false"`
	Rating      float64 `json:"rating"`
	MaxRating   float64 `json:"max_rating"`
	Label       string  `json:"label"`
}

// NoteViewRef is a view (map, calendar, ...) embedded in a note. A view can be
// embedded in several notes, so this is what lists where it is used.
type NoteViewRef struct {
	WorkspaceID string `json:"-"`
	NoteID      string `json:"-" gorm:"primaryKey"`
	ViewID      string `json:"-" gorm:"primaryKey"`
}

func (NoteViewRef) TableName() string { return "note_view_refs" }

// ViewNote is a note that embeds a view, as listed with the view.
type ViewNote struct {
	ViewID string `json:"-"`
	NoteID string `json:"id"`
	Title  string `json:"title"`
}

// NoteSearchIndex is everything the indexer stores for one note.
type NoteSearchIndex struct {
	Body      string
	Tags      []NoteTag
	Locations []NoteLocation
	Blocks    []NoteBlock
	Events    []NoteEvent
	Ratings   []NoteRating
	ViewRefs  []NoteViewRef
	TasksOpen int
	TasksDone int
}

// BBox is a coordinate range. MinLng > MaxLng means the box crosses the
// antimeridian.
type BBox struct {
	MinLng, MinLat, MaxLng, MaxLat float64
}

type SearchFilter struct {
	WorkspaceID string
	// WorkspaceIDs limits the search to these workspaces, for the home page
	// that searches every workspace the viewer belongs to.
	WorkspaceIDs []string
	// Public adds Explore's notes to those of WorkspaceIDs; see NoteScope.
	Public      bool
	UserID      string   // viewer; private notes of others are hidden
	Terms       []string // normalized keywords, all must match
	Tags        []string // normalized tags
	MatchAnyTag bool     // default: a note must have every tag
	BBox        *BBox
	ParentID    string // "null" for root notes
	PinnedOnly  bool
	Archived    string // as in NoteFilter
	CreatedBy   string
	Visibility  string // only notes with this visibility, if set
	// SortBy is "updated_at", "created_at" (default) or, with EventFrom or
	// EventTo, "event_date": the first calendar block within them.
	SortBy  string
	SortAsc bool // oldest first; newest first by default
	// BlockTypes, DateField, DateFrom and DateTo work as in NoteFilter, but
	// block types are matched against the index.
	BlockTypes []string
	DateField  string
	DateFrom   string
	DateTo     string
	// EventFrom and EventTo keep notes with a calendar block on any day within
	// them, inclusive YYYY-MM-DD; either may be empty.
	EventFrom string
	EventTo   string
	// Tasks is "open" for notes with an unchecked to-do item, "done" for
	// notes whose to-do items are all checked.
	Tasks string
	// MinRating keeps notes with a rating block of at least this many stars
	// out of 5 (blocks with another maximum are scaled); 0 means no filter.
	MinRating  float64
	PageSize   int
	PageNumber int
}

// NoteScope is the notes that statistics cover: those of WorkspaceIDs the
// viewer may see. No workspaces means no notes.
type NoteScope struct {
	WorkspaceIDs []string
	UserID       string // viewer; private notes of others are left out
	CreatedBy    string // only this user's notes, if set
	// Public adds what the Explore page lists: the public root notes of every
	// workspace, archived ones aside. Without workspaces it is only those.
	Public bool
}

type TagCount struct {
	Tag   string `json:"tag"`
	Count int    `json:"count"`
}

// BlockCount is how many blocks of one node type, in how many notes, a set
// of workspaces holds.
type BlockCount struct {
	Type   string `json:"type"`
	Blocks int    `json:"blocks"`
	Notes  int    `json:"notes"`
}

// TaskCount adds up the to-do items of a set of workspaces' notes.
type TaskCount struct {
	Open int `json:"open"`
	Done int `json:"done"`
}
