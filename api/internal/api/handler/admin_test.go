package handler

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/labstack/echo/v4"
	"github.com/notomate/notomate/internal/db"
	"github.com/notomate/notomate/internal/model"
	"golang.org/x/crypto/bcrypt"
)

// createUserDB records the created user; any other call panics on the nil DB.
type createUserDB struct {
	db.DB
	created model.User
}

func (d *createUserDB) CreateUser(u model.User) error {
	d.created = u
	return nil
}

func TestCreateUserReadsTheRequestBody(t *testing.T) {
	store := &createUserDB{}
	h := Handler{db: store}

	body := `{"name":"Ann","email":"ann@example.com","password":"secret","role":"user","disabled":true}`
	req := httptest.NewRequest(http.MethodPost, "/", strings.NewReader(body))
	req.Header.Set(echo.HeaderContentType, echo.MIMEApplicationJSON)
	rec := httptest.NewRecorder()
	c := echo.New().NewContext(req, rec)
	c.Set("user", model.User{ID: "owner", Role: model.RoleOwner})

	if err := h.CreateUser(c); err != nil {
		t.Fatal(err)
	}
	if rec.Code != http.StatusCreated {
		t.Fatalf("status = %d: %s", rec.Code, rec.Body)
	}

	got := store.created
	if got.ID == "" || got.Name != "Ann" || got.Email != "ann@example.com" || got.Role != model.RoleUser || got.CreatedBy != "owner" {
		t.Fatalf("created user = %+v", got)
	}
	if got.Disabled {
		t.Fatal("only the documented fields may be set by the request")
	}
	if bcrypt.CompareHashAndPassword([]byte(got.PasswordHash), []byte("secret")) != nil {
		t.Fatal("password hash does not match")
	}
}
