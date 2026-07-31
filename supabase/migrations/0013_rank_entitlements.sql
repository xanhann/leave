-- Per-rank leave entitlement, editable by an admin from the UI.
--
-- Before this, changing the standard entitlement meant editing code in several
-- places and writing a migration. This table holds the figure for each rank so
-- the change can be made from Admin → Leave Entitlements instead.
--
-- These values are a TEMPLATE. They set what a newly created staff member gets
-- and what the staff form pre-fills; they do not silently change anyone who
-- already exists. Moving existing staff onto a new figure is an explicit,
-- confirmed action on the admin screen, which writes staff.annual_entitlement.

CREATE TABLE IF NOT EXISTS public.rank_entitlements (
  rank       text PRIMARY KEY,
  days       integer NOT NULL CHECK (days >= 0 AND days <= 366),
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by text
);

-- Seed the current rank ladder at the standard 28 days. ON CONFLICT DO NOTHING
-- keeps this migration re-runnable without clobbering figures an admin has
-- already set.
INSERT INTO public.rank_entitlements (rank, days) VALUES
  ('Assistant Auditor',  28),
  ('Auditor',            28),
  ('Senior Auditor',     28),
  ('Principal Auditor',  28),
  ('Assistant Director', 28),
  ('Director',           28),
  ('AAG',                28),
  ('DAG',                28)
ON CONFLICT (rank) DO NOTHING;

-- Also seed a row for any rank already present on a staff record but missing
-- from the ladder above — imported data can carry legacy rank names, and the
-- admin should be able to set a figure for those too.
INSERT INTO public.rank_entitlements (rank, days)
SELECT DISTINCT s.rank, 28
FROM   public.staff s
WHERE  s.rank <> ''
ON CONFLICT (rank) DO NOTHING;

-- Read and written exclusively through Server Actions on the service_role key.
-- RLS on with no policies keeps it unreachable from any browser-side key.
ALTER TABLE public.rank_entitlements ENABLE ROW LEVEL SECURITY;
