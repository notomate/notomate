package dbtest

import (
	"errors"
	"testing"

	"github.com/notomate/notomate/internal/db"
	"github.com/notomate/notomate/internal/model"
	"gorm.io/gorm"
)

// UserIdentities exercises the user_identities repository on a freshly
// migrated, empty database.
func UserIdentities(t *testing.T, s db.DB) {
	for _, id := range []string{"u1", "u2"} {
		if err := s.CreateUser(model.User{ID: id, Name: id, Email: id + "@example.com"}); err != nil {
			t.Fatal(err)
		}
	}
	identity := func(id, userID, issuer, subject string) model.UserIdentity {
		return model.UserIdentity{ID: id, UserID: userID, Provider: "oidc", Issuer: issuer, Subject: subject, Label: "工作", CreatedAt: "2026-01-01T00:00:0" + id[1:] + "Z"}
	}
	create := func(i model.UserIdentity) {
		t.Helper()
		if err := s.CreateUserIdentity(i); err != nil {
			t.Fatal(err)
		}
	}

	a, b := identity("i1", "u1", "https://a", "abc"), identity("i2", "u1", "https://a", "ABC")
	create(a)
	// Subjects differing only in case are different accounts.
	create(b)
	create(identity("i3", "u2", "https://b", "abc"))
	if err := s.CreateUserIdentity(identity("i4", "u2", "https://a", "abc")); err == nil {
		t.Fatal("one account was linked to two users")
	}

	for _, want := range []model.UserIdentity{a, b} {
		if got, err := s.FindUserIdentity(want.Issuer, want.Subject); err != nil || got != want {
			t.Fatalf("found %+v, %v; want %+v", got, err, want)
		}
	}
	if got, err := s.FindUserIdentities("u1"); err != nil || len(got) != 2 || got[0] != a || got[1] != b {
		t.Fatalf("identities of u1 = %+v, %v", got, err)
	}

	if err := s.DeleteUserIdentity(a.ID); err != nil {
		t.Fatal(err)
	}
	if err := s.DeleteUser("u1"); err != nil {
		t.Fatal(err)
	}
	for _, gone := range []model.UserIdentity{a, b} {
		if _, err := s.FindUserIdentity(gone.Issuer, gone.Subject); !errors.Is(err, gorm.ErrRecordNotFound) {
			t.Fatalf("%s is still there: %v", gone.ID, err)
		}
	}
	if _, err := s.FindUserIdentity("https://b", "abc"); err != nil {
		t.Fatal("deleting u1 took u2's identity too")
	}

	// A user created in a transaction that is rolled back is gone.
	tx, err := s.Begin(t.Context())
	if err != nil {
		t.Fatal(err)
	}
	if err := tx.CreateUser(model.User{ID: "u3", Name: "u3", Email: "u3@example.com"}); err != nil {
		t.Fatal(err)
	}
	if err := tx.Rollback(); err != nil {
		t.Fatal(err)
	}
	if _, err := s.FindUserByID("u3"); err == nil {
		t.Fatal("CreateUser ignored the transaction")
	}
}
