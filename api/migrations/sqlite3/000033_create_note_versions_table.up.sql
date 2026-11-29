-- Past states of a note, kept by internal/noteversion before a write overwrites them.
-- created_at is when the version was taken; edited_at/created_by are when and by
-- whom that state was last edited (the note's updated_at/updated_by then).
CREATE TABLE `note_versions` (
    `id` text NOT NULL,
    `workspace_id` text NOT NULL,
    `note_id` text NOT NULL,
    `title` text NOT NULL DEFAULT '',
    `content` text NOT NULL DEFAULT '',
    `created_at` text NOT NULL,
    `edited_at` text NOT NULL DEFAULT '',
    `created_by` text NOT NULL DEFAULT '',
    PRIMARY KEY (`id`),
    CONSTRAINT `fk_note_versions_note` FOREIGN KEY (`note_id`) REFERENCES `notes`(`id`) ON DELETE CASCADE
);

CREATE INDEX `idx_note_versions_note_created` ON `note_versions`(`note_id`, `created_at`);
