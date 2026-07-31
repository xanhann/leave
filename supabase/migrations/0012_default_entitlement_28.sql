-- Standard annual leave entitlement changes from 30 to 28 days.
--
-- Scope note: this migration only moves the column default. Per-rank figures and
-- moving existing staff are both handled by 0013 and the Admin → Leave
-- Entitlements screen it enables.

-- The column default is used when a staff row is inserted without an explicit
-- entitlement — manual SQL inserts, such as bootstrapping the first admin. The
-- application always sets the value explicitly, so this is belt-and-braces, but
-- leaving it at 30 would quietly reintroduce the old figure.
ALTER TABLE public.staff
  ALTER COLUMN annual_entitlement SET DEFAULT 28;

-- Existing staff are deliberately NOT updated here.
--
-- After running 0013, open Admin → Leave Entitlements. Each rank shows how many
-- of its staff are on a different figure, and "Apply to existing" moves them
-- after confirming the count. That is preferable to a blanket UPDATE because it
-- is per-rank, reversible one rank at a time, and it tells you what you are
-- about to overwrite before it happens.
--
-- If you would rather do it in one shot for every rank at once, this is the
-- equivalent statement. It overwrites bespoke figures too, so check first:
--
--   SELECT annual_entitlement, count(*), string_agg(name, ', ')
--   FROM public.staff GROUP BY annual_entitlement ORDER BY annual_entitlement;
--
-- UPDATE public.staff SET annual_entitlement = 28 WHERE annual_entitlement <> 28;

-- Note: leave_requests.current_year_entitlement is a snapshot taken when each
-- request was submitted and is left alone, so approved and historical forms keep
-- printing the figure they were approved under. To move requests that have not
-- yet been decided:
--
-- UPDATE public.leave_requests
-- SET    current_year_entitlement = 28
-- WHERE  status IN ('pending_supervisor', 'pending_branch_head')
--   AND  current_year_entitlement <> 28;
