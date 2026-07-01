-- Phase 4: Auth linkage and RLS policies.
-- Run this in the Supabase SQL Editor after 0001_init.sql.

alter table public.staff
  add column if not exists email text unique,
  add column if not exists auth_user_id uuid unique references auth.users (id) on delete set null;

-- Defense-in-depth RLS policies. All actual data access in this app goes through
-- server-side Server Actions using the service_role key (which bypasses RLS), so
-- these policies protect the tables in case the anon key is ever used directly.

create policy "staff_select_own"
  on public.staff for select
  using (auth.uid() = auth_user_id);

create policy "leave_requests_select_own"
  on public.leave_requests for select
  using (
    staff_id in (select id from public.staff where auth_user_id = auth.uid())
  );

create policy "leave_requests_insert_own"
  on public.leave_requests for insert
  with check (
    staff_id in (select id from public.staff where auth_user_id = auth.uid())
  );
