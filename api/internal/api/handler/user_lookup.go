package handler

import "github.com/notomate/notomate/internal/model"

// userLookup resolves user IDs to display info while building one response,
// querying each user once however many rows they appear in. It is not safe for
// concurrent use; create one per request.
type userLookup struct {
	find  func(id string) (model.User, error)
	users map[string]model.User
}

func (h Handler) newUserLookup() *userLookup {
	return &userLookup{find: h.db.FindUserByID, users: map[string]model.User{}}
}

// info returns the user's name and avatar URL; the ID stands in for the name
// of a user that can't be found.
func (l *userLookup) info(id string) (name string, avatarURL string) {
	if id == "" {
		return "", ""
	}
	user, ok := l.users[id]
	if !ok {
		var err error
		if user, err = l.find(id); err != nil {
			user = model.User{Name: id}
		}
		l.users[id] = user
	}
	return user.Name, user.AvatarUrl
}

func (l *userLookup) name(id string) string {
	name, _ := l.info(id)
	return name
}
