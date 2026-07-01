-- Add force_password_change flag to staff table.
-- Default false so existing staff are not affected.
-- createStaff sets it explicitly to true for new admin-created accounts.
ALTER TABLE public.staff
  ADD COLUMN IF NOT EXISTS force_password_change boolean NOT NULL DEFAULT false;

-- Preserve leave request history when a staff member is deleted.
-- Drop the existing FK, make the column nullable, then re-add with ON DELETE SET NULL.
ALTER TABLE public.leave_requests
  DROP CONSTRAINT IF EXISTS leave_requests_staff_id_fkey;

ALTER TABLE public.leave_requests
  ALTER COLUMN staff_id DROP NOT NULL;

ALTER TABLE public.leave_requests
  ADD CONSTRAINT leave_requests_staff_id_fkey
  FOREIGN KEY (staff_id) REFERENCES public.staff(id) ON DELETE SET NULL;
