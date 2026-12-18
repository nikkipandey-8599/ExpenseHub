-- Per-user write throttle counters live on the existing row, so throttling adds no extra D1 queries on the success path.
ALTER TABLE account_records ADD COLUMN write_day TEXT NOT NULL DEFAULT '';
ALTER TABLE account_records ADD COLUMN write_count INTEGER NOT NULL DEFAULT 0;
