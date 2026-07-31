-- Standard annual leave entitlement changes from 30 to 28 days.
-- Keep in step with DEFAULT_ANNUAL_ENTITLEMENT in src/lib/leave-calculations.ts.

-- 1. New staff records default to 28.
ALTER TABLE public.staff
  ALTER COLUMN annual_entitlement SET DEFAULT 28;

-- 2. Bring existing staff onto the new figure.
--
--    IMPORTANT — this overwrites the entitlement on every staff row, including
--    anyone deliberately given a bespoke figure. Check what you are about to
--    change before running it:
--
--      SELECT annual_entitlement, count(*), string_agg(name, ', ')
--      FROM public.staff GROUP BY annual_entitlement ORDER BY annual_entitlement;
--
--    If that shows values other than 30 that should be preserved, run the
--    narrower statement in section 2b instead and skip this one.
UPDATE public.staff
SET    annual_entitlement = 28
WHERE  annual_entitlement <> 28;

-- 2b. ALTERNATIVE to the statement above — only moves staff who are still on
--     the old default of 30, leaving any bespoke entitlement untouched.
--
-- UPDATE public.staff
-- SET    annual_entitlement = 28
-- WHERE  annual_entitlement = 30;

-- Note: leave_requests.current_year_entitlement is a snapshot taken when each
-- request was submitted and is deliberately left alone here, so historical and
-- already-approved forms continue to print the figure they were approved under.
-- To move requests that have not yet been decided onto the new entitlement:
--
-- UPDATE public.leave_requests
-- SET    current_year_entitlement = 28
-- WHERE  status IN ('pending_supervisor', 'pending_branch_head')
--   AND  current_year_entitlement <> 28;
