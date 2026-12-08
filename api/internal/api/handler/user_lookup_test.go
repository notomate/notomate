package handler

import (
	"errors"
	"testing"

	"github.com/notomate/notomate/internal/model"
)

func TestUserLookupQueriesEachUserOnce(t *testing.T) {
	calls := map[string]int{}
	l := &userLookup{
		users: map[string]model.User{},
		find: func(id string) (model.User, error) {
			calls[id]++
			if id == "gone" {
				return model.User{}, errors.New("not found")
			}
			return model.User{ID: id, Name: "Ann", AvatarUrl: "/a.png"}, nil
		},
	}

	for range 3 {
		if name, avatar := l.info("u1"); name != "Ann" || avatar != "/a.png" {
			t.Fatalf("u1: %q %q", name, avatar)
		}
		if name, avatar := l.info("gone"); name != "gone" || avatar != "" {
			t.Fatalf("gone: %q %q", name, avatar)
		}
		if name := l.name(""); name != "" {
			t.Fatalf("empty id: %q", name)
		}
	}
	if calls["u1"] != 1 || calls["gone"] != 1 || calls[""] != 0 {
		t.Fatalf("calls: %v", calls)
	}
}
