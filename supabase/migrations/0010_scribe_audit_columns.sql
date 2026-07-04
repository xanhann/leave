-- Track which scribe created each manual entry and when, plus edit audit trail.
ALTER TABLE leave_requests
  ADD COLUMN IF NOT EXISTS created_by_id TEXT,
  ADD COLUMN IF NOT EXISTS scribe_created_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS last_edited_by TEXT,
  ADD COLUMN IF NOT EXISTS last_edited_at TIMESTAMPTZ;
