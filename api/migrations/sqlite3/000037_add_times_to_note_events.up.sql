-- The last day (YYYY-MM-DD) and times (HH:MM) of calendar blocks; the times are
-- empty when a block lasts all day.
ALTER TABLE `note_events` ADD COLUMN `end_date` text NOT NULL DEFAULT '';
ALTER TABLE `note_events` ADD COLUMN `start_time` text NOT NULL DEFAULT '';
ALTER TABLE `note_events` ADD COLUMN `end_time` text NOT NULL DEFAULT '';

-- Blocks saved so far have a single day and no times.
UPDATE `note_events` SET `end_date` = `date`;
