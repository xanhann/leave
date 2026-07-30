-- Realtime for leave_requests.
--
-- Two things are required for the supervisor / branch-head / admin dashboards to
-- receive postgres_changes events, and neither was in place:
--
--   1. The table must belong to the `supabase_realtime` publication.
--   2. Realtime authorises each subscriber with the anon key under the caller's
--      own session, so RLS decides which changes get delivered. The only SELECT
--      policy was "own rows", which meant approvers received nothing at all.
--
-- All application data access still goes through the service_role key on the
-- server; these policies exist so Realtime can filter correctly, and they grant
-- no more than the corresponding dashboard already displays.

-- ── Helpers ──────────────────────────────────────────────────────────────────
-- SECURITY DEFINER so a policy can resolve the caller's staff row without
-- depending on the staff table's own policies. STABLE lets Postgres evaluate
-- them once per statement rather than once per row.

CREATE OR REPLACE FUNCTION public.current_staff_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT id FROM public.staff WHERE auth_user_id = auth.uid() LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.current_staff_role()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role FROM public.staff WHERE auth_user_id = auth.uid() LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.current_staff_id() FROM public;
REVOKE ALL ON FUNCTION public.current_staff_role() FROM public;
GRANT EXECUTE ON FUNCTION public.current_staff_id() TO authenticated;
GRANT EXECUTE ON FUNCTION public.current_staff_role() TO authenticated;

-- ── SELECT policies for the approval roles ───────────────────────────────────
-- Postgres ORs multiple permissive SELECT policies together, so these sit
-- alongside the existing leave_requests_select_own policy from 0002_auth.sql.

DROP POLICY IF EXISTS "leave_requests_select_as_supervisor" ON public.leave_requests;
CREATE POLICY "leave_requests_select_as_supervisor"
  ON public.leave_requests FOR SELECT
  TO authenticated
  USING (selected_supervisor_id = public.current_staff_id());

DROP POLICY IF EXISTS "leave_requests_select_as_authority" ON public.leave_requests;
CREATE POLICY "leave_requests_select_as_authority"
  ON public.leave_requests FOR SELECT
  TO authenticated
  USING (selected_approving_authority_id = public.current_staff_id());

-- created_by_id is TEXT holding a staff uuid, hence the cast.
DROP POLICY IF EXISTS "leave_requests_select_as_scribe" ON public.leave_requests;
CREATE POLICY "leave_requests_select_as_scribe"
  ON public.leave_requests FOR SELECT
  TO authenticated
  USING (created_by_id = public.current_staff_id()::text);

DROP POLICY IF EXISTS "leave_requests_select_as_admin" ON public.leave_requests;
CREATE POLICY "leave_requests_select_as_admin"
  ON public.leave_requests FOR SELECT
  TO authenticated
  USING (public.current_staff_role() = 'admin');

-- ── Publication membership ───────────────────────────────────────────────────
-- ALTER PUBLICATION has no IF NOT EXISTS form, so guard on pg_publication_tables
-- to keep this migration re-runnable.

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'leave_requests'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.leave_requests;
  END IF;
END $$;
