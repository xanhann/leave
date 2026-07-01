-- Phase 6: Admin role.
-- Run this in the Supabase SQL Editor after 0003_roles_workflow.sql.

alter table public.staff drop constraint if exists staff_role_check;
alter table public.staff
  add constraint staff_role_check
  check (role in ('staff', 'supervisor', 'branch_head', 'admin'));

-- Promote the first admin via SQL after running this migration, e.g.:
--   update public.staff set role = 'admin' where email = 'your@email.com';
-- Or for a user who hasn't registered yet:
--   insert into public.staff (name, rank, posting_branch, salary_range, annual_entitlement, email, role)
--   values ('Admin Name', 'Administrator', 'Head Office', 'N/A', 0, 'admin@example.com', 'admin');
