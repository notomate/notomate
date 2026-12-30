package gormdb

import (
	"context"

	"github.com/notomate/notomate/internal/model"
	"gorm.io/gorm"
)

func (s *DB) CreateUserIdentity(i model.UserIdentity) error {
	return gorm.G[model.UserIdentity](s.getDB()).Create(context.Background(), &i)
}

func (s *DB) FindUserIdentity(issuer, subject string) (model.UserIdentity, error) {
	return gorm.G[model.UserIdentity](s.getDB()).
		Where("issuer = ? AND subject = ?", issuer, subject).
		Take(context.Background())
}

func (s *DB) FindUserIdentities(userID string) ([]model.UserIdentity, error) {
	return gorm.G[model.UserIdentity](s.getDB()).
		Where("user_id = ?", userID).
		Order("created_at, id").
		Find(context.Background())
}

func (s *DB) DeleteUserIdentity(id string) error {
	_, err := gorm.G[model.UserIdentity](s.getDB()).Where("id = ?", id).Delete(context.Background())
	return err
}
