-- The Yjs document of each note's collab room. content_hash identifies the title and
-- content it was saved with, to notice writes made outside the room.
CREATE TABLE note_collab_states (
    note_id VARCHAR(255) NOT NULL,
    state LONGBLOB NOT NULL,
    content_hash VARCHAR(64) NOT NULL,
    updated_at VARCHAR(64) NOT NULL,
    PRIMARY KEY (note_id),
    CONSTRAINT fk_note_collab_states_note FOREIGN KEY (note_id) REFERENCES notes(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
