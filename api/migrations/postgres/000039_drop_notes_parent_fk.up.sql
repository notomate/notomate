-- Root notes store parent_id as '' rather than NULL, which the foreign key
-- rejected, so no root note could be created. SQLite and MySQL have no such key.
ALTER TABLE notes DROP CONSTRAINT IF EXISTS fk_notes_parent;
