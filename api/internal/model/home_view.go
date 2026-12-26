package model

// HomeView is an entry of a user's home sidebar: a set of the page's filters.
type HomeView struct {
	UserID string `json:"-"`
	// ID is unique per user.
	ID   string `json:"id"`
	Name string `json:"name"`
	// Filters are URL parameters, which only the web app interprets.
	Filters  string `json:"filters"`
	Position int    `json:"-"`
}
