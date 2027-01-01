-- For the pages that list one user's notes.
CREATE INDEX `idx_notes_created_by` ON `notes` (`created_by`);
