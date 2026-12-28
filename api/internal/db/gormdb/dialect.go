package gormdb

import "gorm.io/gorm"

// localDate is an SQL expression for the YYYY-MM-DD date of a timestamp
// column, shifted by a bound number of minutes from UTC. Timestamps are text
// in RFC3339 or Go's time.String() layout, whose first 19 characters differ
// only in the 'T'.
func localDate(g *gorm.DB, column string) string {
	utc := "REPLACE(SUBSTR(" + column + ", 1, 19), 'T', ' ')"
	switch g.Dialector.Name() {
	case "mysql":
		return "SUBSTR(DATE_ADD(STR_TO_DATE(" + utc + ", '%Y-%m-%d %H:%i:%s'), INTERVAL ? MINUTE), 1, 10)"
	case "postgres":
		return "TO_CHAR(NULLIF(" + utc + ", '')::timestamp + MAKE_INTERVAL(mins => ?), 'YYYY-MM-DD')"
	default:
		return "DATE(" + utc + ", ? || ' minutes')"
	}
}
