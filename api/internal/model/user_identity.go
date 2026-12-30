package model

// UserIdentity is an account at another service that signs a user in. Issuer
// and Subject together name that account; a user may have several, also of the
// same provider.
type UserIdentity struct {
	ID       string `json:"id"`
	UserID   string `json:"-"`
	Provider string `json:"provider"`
	Issuer   string `json:"-"`
	Subject  string `json:"-"`
	// Label tells the user's accounts apart: an email or a username.
	Label     string `json:"label"`
	CreatedAt string `json:"created_at"`
}
