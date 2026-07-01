-- Sample data for local/dev testing. Safe to skip, edit, or delete entirely —
-- nothing in the app depends on these specific rows.
--
-- Includes one already-approved leave request per staff member, so the
-- "days already taken" auto-calculation has something to sum on first load.

insert into public.staff (name, rank, posting_branch, basic_annual_pay, salary_range, annual_entitlement)
values
  ('Kwabena Mensah', 'Senior Auditor', 'Accra Head Office', 48000, 'GH-15', 30),
  ('Abena Owusu', 'Audit Officer', 'Kumasi Branch', 36000, 'GH-11', 25);

insert into public.leave_requests (
  staff_id, previous_year_approved, current_year_entitlement, days_already_taken,
  days_required, days_approved, date_departure, date_return, leave_address,
  cell_phone, status, supervisor_approval_status, branch_head_approval_status
)
select id, 0, annual_entitlement, 0, 6, 6, date '2026-01-12', date '2026-01-19',
       'Sample leave address, Accra', '0240000000', 'approved', 'approved', 'approved'
from public.staff where name = 'Kwabena Mensah'
union all
select id, 0, annual_entitlement, 0, 10, 10, date '2026-02-02', date '2026-02-13',
       'Sample leave address, Kumasi', '0240000001', 'approved', 'approved', 'approved'
from public.staff where name = 'Abena Owusu';
