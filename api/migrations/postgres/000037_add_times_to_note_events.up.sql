-- The last day (YYYY-MM-DD) and times (HH:MM) of calendar blocks; the times are
-- empty when a block lasts all day.
ALTER TABLE note_events ADD COLUMN end_date VARCHAR(10) NOT NULL DEFAULT '';
ALTER TABLE note_events ADD COLUMN start_time VARCHAR(5) NOT NULL DEFAULT '';
ALTER TABLE note_events ADD COLUMN end_time VARCHAR(5) NOT NULL DEFAULT '';

-- Blocks saved so far have a single day and no times.
UPDATE note_events SET end_date = date;
