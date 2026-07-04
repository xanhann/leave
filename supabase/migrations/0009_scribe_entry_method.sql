-- Add entry_method column to distinguish paper-form manual entries from digital submissions.
ALTER TABLE leave_requests
  ADD COLUMN IF NOT EXISTS entry_method TEXT NOT NULL DEFAULT 'digital';
