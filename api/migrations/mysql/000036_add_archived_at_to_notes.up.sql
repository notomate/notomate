-- When the note was archived; NULL for notes that are not.
ALTER TABLE notes ADD COLUMN archived_at VARCHAR(64);
