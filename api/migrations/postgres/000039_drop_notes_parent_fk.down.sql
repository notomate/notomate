UPDATE notes SET parent_id = NULL WHERE parent_id = '' OR parent_id NOT IN (SELECT id FROM notes);
ALTER TABLE notes ADD CONSTRAINT fk_notes_parent FOREIGN KEY (parent_id) REFERENCES notes(id) ON DELETE SET NULL;
