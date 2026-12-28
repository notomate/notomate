-- When the note was moved to the trash; NULL if it is not there.
ALTER TABLE notes ADD COLUMN deleted_at VARCHAR(64);
