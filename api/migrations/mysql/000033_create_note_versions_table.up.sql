-- Past states of a note, kept by internal/noteversion before a write overwrites them.
-- created_at is when the version was taken; edited_at/created_by are when and by
-- whom that state was last edited (the note's updated_at/updated_by then).
CREATE TABLE note_versions (
    id VARCHAR(255) NOT NULL,
    workspace_id VARCHAR(255) NOT NULL,
    note_id VARCHAR(255) NOT NULL,
    title TEXT NOT NULL,
    content LONGTEXT NOT NULL,
    created_at VARCHAR(64) NOT NULL,
    edited_at VARCHAR(64) NOT NULL DEFAULT '',
    created_by VARCHAR(255) NOT NULL DEFAULT '',
    PRIMARY KEY (id),
    CONSTRAINT fk_note_versions_note FOREIGN KEY (note_id) REFERENCES notes(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE INDEX idx_note_versions_note_created ON note_versions (note_id, created_at);
