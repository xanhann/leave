-- Add entry_method column to distinguish paper-form manual entries from digital submissions.
ALTER TABLE leave_requests
  ADD COLUMN IF NOT EXISTS entry_method TEXT NOT NULL DEFAULT 'digital';

-- Extend the role check constraint to include 'scribe'.
ALTER TABLE staff DROP CONSTRAINT IF EXISTS staff_role_check;
ALTER TABLE staff ADD CONSTRAINT staff_role_check
  CHECK (role IN ('staff', 'supervisor', 'branch_head', 'admin', 'scribe'));
