-- The Yjs document of each note's collab room. content_hash identifies the title and
-- content it was saved with, to notice writes made outside the room.
CREATE TABLE `note_collab_states` (
    `note_id` text NOT NULL,
    `state` blob NOT NULL,
    `content_hash` text NOT NULL,
    `updated_at` text NOT NULL,
    PRIMARY KEY (`note_id`),
    CONSTRAINT `fk_note_collab_states_note` FOREIGN KEY (`note_id`) REFERENCES `notes`(`id`) ON DELETE CASCADE
);
