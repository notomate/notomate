package postgresdb

import (
	"context"

	"github.com/notomate/notomate/internal/model"
	"gorm.io/gorm"
)

func (s PostgresDB) FindHomeViews(userID string) ([]model.HomeView, error) {
	return gorm.G[model.HomeView](s.getDB()).Where("user_id = ?", userID).Order("position").Find(context.Background())
}

func (s PostgresDB) ReplaceHomeViews(userID string, views []model.HomeView) error {
	return s.getDB().Transaction(func(tx *gorm.DB) error {
		if err := tx.Where("user_id = ?", userID).Delete(&model.HomeView{}).Error; err != nil {
			return err
		}
		if len(views) == 0 {
			return nil
		}
		rows := make([]model.HomeView, len(views))
		for i, v := range views {
			v.UserID = userID
			v.Position = i
			rows[i] = v
		}
		return tx.Create(&rows).Error
	})
}
