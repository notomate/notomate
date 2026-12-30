package gormdb

import (
	"context"
	"strings"

	"github.com/notomate/notomate/internal/model"
	"gorm.io/gorm"
)

func (s *DB) CreateUser(u model.User) error {
	return gorm.G[model.User](s.getDB()).Create(context.Background(), &u)
}

func (s *DB) FindUsers(f model.UserFilter) ([]model.User, error) {
	query := gorm.
		G[model.User](s.getDB())

	var conds []string
	var args []interface{}

	if f.Email != "" {
		conds = append(conds, "email = ?")
		args = append(args, f.Email)
	}

	if f.NameOrEmail != "" {
		conds = append(conds, "(name = ? OR email = ?)")
		args = append(args, f.NameOrEmail, f.NameOrEmail)
	}

	users, err := query.
		Where(strings.Join(conds, " AND "), args...).
		Find(context.Background())

	return users, err
}

func (s *DB) FindUserByID(id string) (model.User, error) {
	return gorm.
		G[model.User](s.getDB()).
		Where("id = ?", id).
		Take(context.Background())
}

func (s *DB) UpdateUser(u model.User) error {
	_, err := gorm.G[model.User](s.getDB()).Where("id = ?", u.ID).Updates(context.Background(), u)

	return err
}

func (s *DB) UpdateUserWithDisabled(u model.User) error {
	// Use Select to force update all fields including zero values (like Disabled = false)
	_, err := gorm.G[model.User](s.getDB()).
		Where("id = ?", u.ID).
		Select("disabled", "updated_by", "updated_at").
		Updates(context.Background(), u)

	return err
}

func (s *DB) UpdateUserAvatar(u model.User) error {
	// Use Select to force update avatar_url even when cleared to an empty string.
	_, err := gorm.G[model.User](s.getDB()).
		Where("id = ?", u.ID).
		Select("avatar_url", "updated_by", "updated_at").
		Updates(context.Background(), u)

	return err
}

func (s *DB) DeleteUser(id string) error {
	return s.getDB().Transaction(func(tx *gorm.DB) error {
		// SQLite doesn't enforce the foreign key that would do this.
		if err := tx.Where("user_id = ?", id).Delete(&model.UserIdentity{}).Error; err != nil {
			return err
		}
		return tx.Where("id = ?", id).Delete(&model.User{}).Error
	})
}
