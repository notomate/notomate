package model

type FileFilter struct {
	WorkspaceID string
	ID          string
	Exts        []string
	Query       string
	PageSize    int
	PageNumber  int
}

// How far the smaller copy of a video is (see internal/videoencode).
const (
	VideoStatePending  = "pending"
	VideoStateReady    = "ready"
	VideoStateOriginal = "original" // the original is small enough
	VideoStateFailed   = "failed"
)

type File struct {
	WorkspaceID      string
	ID               string
	Name             string
	Size             int64
	Ext              string
	OriginalFilename string `json:"original_filename"`
	Visibility       string
	// Width and Height are the displayed image dimensions; nil until probed
	// (or for non-images), 0 when the image couldn't be read.
	Width  *int
	Height *int
	// VideoState is one of the VideoState constants, or empty for other files
	// and for videos from before copies were made.
	VideoState string
	// VideoAttempts counts how often making a copy was started.
	VideoAttempts int
	CreatedAt        string
	CreatedBy        string
	UpdatedAt        string
	UpdatedBy        string
}
