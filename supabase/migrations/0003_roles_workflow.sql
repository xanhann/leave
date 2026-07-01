-- Phase 5: Roles + two-stage approval workflow.
-- Run this in the Supabase SQL Editor after 0002_auth.sql.

-- 1. Role field on staff
alter table public.staff
  add column if not exists role text not null default 'staff'
  check (role in ('staff', 'supervisor', 'branch_head'));

-- 2. Fix the status constraint on leave_requests.
--    Order matters: drop the old constraint FIRST so the data update
--    isn't blocked, then migrate existing rows, then add the new constraint.
alter table public.leave_requests drop constraint if exists leave_requests_status_check;

update public.leave_requests set status = 'pending_supervisor' where status = 'pending';

alter table public.leave_requests
  add constraint leave_requests_status_check
  check (status in ('pending_supervisor', 'pending_branch_head', 'approved', 'rejected'));

-- Update the column default so new submissions start at the first workflow stage.
alter table public.leave_requests alter column status set default 'pending_supervisor';
