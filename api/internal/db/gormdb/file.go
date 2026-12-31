package gormdb

import (
	"context"
	"strings"

	"github.com/notomate/notomate/internal/model"
	"gorm.io/gorm"
)

func (s *DB) CreateFile(u model.File) error {
	return gorm.G[model.File](s.getDB()).Create(context.Background(), &u)
}

func (s *DB) FindFiles(f model.FileFilter) ([]model.File, error) {
	var conds []string
	var args []interface{}

	if f.WorkspaceID != "" {
		conds = append(conds, "workspace_id = ?")
		args = append(args, f.WorkspaceID)
	}

	if f.ID != "" {
		conds = append(conds, "id = ?")
		args = append(args, f.ID)
	}

	if len(f.Exts) > 0 {
		conds = append(conds, "ext IN ?")
		args = append(args, f.Exts)
	}

	if f.Query != "" {
		conds = append(conds, "original_filename LIKE ?")
		args = append(args, "%"+f.Query+"%")
	}

	whereClause := strings.Join(conds, " AND ")
	if whereClause == "" {
		whereClause = "1 = 1"
	}

	query := gorm.
		G[model.File](s.getDB()).
		Where(whereClause, args...).
		Order("created_at DESC")

	if f.PageSize > 0 && f.PageNumber > 0 {
		query = query.Offset((f.PageNumber - 1) * f.PageSize).Limit(f.PageSize)
	}

	Files, err := query.Find(context.Background())

	return Files, err
}

func (s *DB) FindFileByID(id string) (model.File, error) {
	return gorm.
		G[model.File](s.getDB()).
		Where("id = ?", id).
		Take(context.Background())
}

func (s *DB) UpdateFile(f model.File) error {
	_, err := gorm.G[model.File](s.getDB()).Where("id = ?", f.ID).Updates(context.Background(), f)

	return err
}

func (s *DB) DeleteFile(f model.FileFilter) error {
	_, err := gorm.G[model.File](s.getDB()).Where("workspace_id = ? AND id = ?", f.WorkspaceID, f.ID).Delete(context.Background())

	return err
}

func (s *DB) FindFilesMissingDimensions(afterID string, exts []string, limit int) ([]model.File, error) {
	return gorm.
		G[model.File](s.getDB()).
		Where("width IS NULL AND id > ? AND LOWER(ext) IN ?", afterID, exts).
		Order("id").
		Limit(limit).
		Find(context.Background())
}

func (s *DB) UpdateFileDimensions(id string, width, height int) error {
	_, err := gorm.G[model.File](s.getDB()).Where("id = ?", id).Updates(context.Background(), model.File{Width: &width, Height: &height})

	return err
}

func (s *DB) FindFileByName(workspaceID, name string) (model.File, error) {
	return gorm.
		G[model.File](s.getDB()).
		Where("workspace_id = ? AND name = ?", workspaceID, name).
		Take(context.Background())
}

func (s *DB) FindPendingVideos(maxAttempts, limit int) ([]model.File, error) {
	return gorm.
		G[model.File](s.getDB()).
		Where("video_state = ? AND video_attempts < ?", model.VideoStatePending, maxAttempts).
		Order("created_at, id").
		Limit(limit).
		Find(context.Background())
}

func (s *DB) UpdateVideoState(id, state string, attempts int) error {
	return s.getDB().Model(&model.File{}).Where("id = ?", id).
		Updates(map[string]any{"video_state": state, "video_attempts": attempts}).Error
}

func (s *DB) QueueVideos(exts []string) (int, error) {
	res := s.getDB().Model(&model.File{}).
		Where("video_state = '' AND LOWER(ext) IN ?", exts).
		Updates(map[string]any{"video_state": model.VideoStatePending})
	return int(res.RowsAffected), res.Error
}
