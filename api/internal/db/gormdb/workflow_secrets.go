package gormdb

import (
	"context"

	"github.com/notomate/notomate/internal/model"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

func (s *DB) CreateWorkflowSecret(v model.WorkflowSecret) error {
	return gorm.G[model.WorkflowSecret](s.getDB()).Create(context.Background(), &v)
}

func (s *DB) FindWorkflowSecrets(workspaceID string) ([]model.WorkflowSecret, error) {
	return gorm.G[model.WorkflowSecret](s.getDB()).
		Where("workspace_id = ?", workspaceID).
		Order(clause.OrderByColumn{Column: clause.Column{Name: "key"}}).
		Find(context.Background())
}

func (s *DB) UpdateWorkflowSecret(workspaceID, key, valueEncrypted, updatedAt, updatedBy string) error {
	return s.getDB().
		Model(&model.WorkflowSecret{}).
		Where(map[string]any{"workspace_id": workspaceID, "key": key}).
		Updates(map[string]interface{}{
			"value_encrypted": valueEncrypted,
			"updated_at":      updatedAt,
			"updated_by":      updatedBy,
		}).Error
}

func (s *DB) DeleteWorkflowSecret(workspaceID, key string) error {
	_, err := gorm.G[model.WorkflowSecret](s.getDB()).
		Where(map[string]any{"workspace_id": workspaceID, "key": key}).
		Delete(context.Background())

	return err
}
