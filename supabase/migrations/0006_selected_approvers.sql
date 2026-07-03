-- Migration 0006: per-request supervisor and approving authority selection
--
-- Instead of routing entirely through the fixed supervisor_id / approving_authority_id
-- columns on the staff table, each leave request now stores the specific people
-- selected at submission time and at supervisor approval time.
--
-- Run in: Supabase Dashboard → SQL Editor

ALTER TABLE leave_requests
  ADD COLUMN IF NOT EXISTS selected_supervisor_id       uuid REFERENCES staff(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS selected_approving_authority_id uuid REFERENCES staff(id) ON DELETE SET NULL;

-- Backfill for existing requests so they continue to route correctly.
-- Uses the fixed profile fields as the source of truth for historical records.

UPDATE leave_requests lr
SET    selected_supervisor_id = s.supervisor_id
FROM   staff s
WHERE  lr.staff_id                  = s.id
  AND  lr.selected_supervisor_id   IS NULL
  AND  s.supervisor_id             IS NOT NULL;

UPDATE leave_requests lr
SET    selected_approving_authority_id = s.approving_authority_id
FROM   staff s
WHERE  lr.staff_id                          = s.id
  AND  lr.selected_approving_authority_id  IS NULL
  AND  s.approving_authority_id            IS NOT NULL;
