-- Views embedded in each note, filled by the search indexer. A view can be
-- embedded in several notes; this lists where it is used.
CREATE TABLE note_view_refs (
    workspace_id VARCHAR(255) NOT NULL,
    note_id VARCHAR(255) NOT NULL,
    view_id VARCHAR(255) NOT NULL,
    PRIMARY KEY (note_id, view_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;
CREATE INDEX idx_note_view_refs_workspace_view ON note_view_refs (workspace_id, view_id);

-- Rebuild every note's index so the new table is filled.
UPDATE notes SET search_indexed_at = NULL;
