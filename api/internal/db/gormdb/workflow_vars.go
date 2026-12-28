package gormdb

import (
	"context"

	"github.com/notomate/notomate/internal/model"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

func (s *DB) CreateWorkflowVar(v model.WorkflowVar) error {
	return gorm.G[model.WorkflowVar](s.getDB()).Create(context.Background(), &v)
}

func (s *DB) FindWorkflowVars(workspaceID string) ([]model.WorkflowVar, error) {
	return gorm.G[model.WorkflowVar](s.getDB()).
		Where("workspace_id = ?", workspaceID).
		Order(clause.OrderByColumn{Column: clause.Column{Name: "key"}}).
		Find(context.Background())
}

func (s *DB) UpdateWorkflowVar(workspaceID, key, value, updatedAt, updatedBy string) error {
	return s.getDB().
		Model(&model.WorkflowVar{}).
		Where(map[string]any{"workspace_id": workspaceID, "key": key}).
		Updates(map[string]interface{}{
			"value":      value,
			"updated_at": updatedAt,
			"updated_by": updatedBy,
		}).Error
}

func (s *DB) DeleteWorkflowVar(workspaceID, key string) error {
	_, err := gorm.G[model.WorkflowVar](s.getDB()).
		Where(map[string]any{"workspace_id": workspaceID, "key": key}).
		Delete(context.Background())

	return err
}
