-- Close public access to the previous application's tables.
--
-- These five tables predate this app. Their data was copied into public.staff
-- and public.leave_requests when the schema was created, and nothing in this
-- codebase reads or writes them — but they were created without Row Level
-- Security, which leaves them readable and writable by anyone holding the anon
-- key. That key is public by design: it ships in the browser bundle of the
-- deployed site, so this was effectively unauthenticated access to every staff
-- email and bcrypt password hash from the old system.
--
-- Enabling RLS with no policies attached denies every anon and authenticated
-- request outright. The service_role key bypasses RLS, so the data stays
-- reachable from the Supabase dashboard and from server-side code if it is ever
-- needed for reference.
--
-- This is deliberately non-destructive. Once you are satisfied nothing needs
-- them, the tables can be dropped altogether — see the bottom of this file.

ALTER TABLE public."User"             ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."LeaveRequest"     ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."LeaveType"        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."Rank"             ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."LeaveEntitlement" ENABLE ROW LEVEL SECURITY;

-- Verify — every one of these should report rowsecurity = true:
--
--   SELECT tablename, rowsecurity
--   FROM   pg_tables
--   WHERE  schemaname = 'public'
--   ORDER  BY rowsecurity, tablename;
--
-- Anything still showing false is another table needing the same treatment.

-- ── Optional: remove them entirely ───────────────────────────────────────────
-- The migration into staff/leave_requests is long done and these are unused.
-- Dropping them removes the stored password hashes for good, which is the only
-- way to be certain they cannot leak again. Irreversible — take a backup first.
--
-- DROP TABLE IF EXISTS public."LeaveEntitlement";
-- DROP TABLE IF EXISTS public."LeaveRequest";
-- DROP TABLE IF EXISTS public."LeaveType";
-- DROP TABLE IF EXISTS public."User";
-- DROP TABLE IF EXISTS public."Rank";
