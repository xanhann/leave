-- Audit Service Leave Application — initial schema
-- Run this once in the Supabase SQL Editor for a new project.

create table public.staff (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  rank text not null,
  posting_branch text not null,
  basic_annual_pay numeric(12, 2),
  salary_range text not null,
  annual_entitlement integer not null default 30,
  supervisor_id uuid references public.staff (id) on delete set null,
  approving_authority_id uuid references public.staff (id) on delete set null
);

create table public.leave_requests (
  id uuid primary key default gen_random_uuid(),
  staff_id uuid not null references public.staff (id) on delete restrict,

  -- Entitlement snapshot at time of request
  previous_year_approved integer not null default 0,
  current_year_entitlement integer not null,
  total_leave_due integer generated always as (previous_year_approved + current_year_entitlement) stored,
  days_already_taken integer not null default 0,
  balance_of_leave integer generated always as
    (previous_year_approved + current_year_entitlement - days_already_taken) stored,

  -- The request itself
  days_required integer not null check (days_required > 0),
  date_departure date not null,
  date_return date not null check (date_return >= date_departure),
  leave_address text not null,
  phone_no text,
  cell_phone text not null,
  date_submitted timestamptz not null default now(),

  -- Approval workflow
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  supervisor_approval_status text not null default 'pending'
    check (supervisor_approval_status in ('pending', 'approved', 'rejected')),
  supervisor_comments text,
  supervisor_approved_date timestamptz,
  branch_head_approval_status text not null default 'pending'
    check (branch_head_approval_status in ('pending', 'approved', 'rejected')),
  branch_head_comments text,
  branch_head_approved_date timestamptz,
  days_approved integer,
  leave_advance_amount numeric(12, 2)
);

create index leave_requests_staff_id_idx on public.leave_requests (staff_id);
create index leave_requests_status_idx on public.leave_requests (status);

-- Row Level Security is enabled with no policies attached. This app talks to
-- Supabase exclusively through Next.js Server Actions using the service_role
-- key, which bypasses RLS by design — so the tables stay unreachable from any
-- browser-side key. Add policies here once user auth (a later phase) lands
-- and the browser needs to query Supabase directly.
alter table public.staff enable row level security;
alter table public.leave_requests enable row level security;
