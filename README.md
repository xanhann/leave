# IS Audit — Leave Application System

Internal leave application and approval system for the Audit Service. Staff submit
leave requests, supervisors recommend, approving authorities approve, and the
result prints as the official A4 leave form.

Next.js 16 (App Router) · Supabase (Postgres + Auth) · Tailwind 4 · Resend

---

## Local setup

```bash
npm install
cp .env.example .env.local   # then fill in the values below
npm run dev
```

`.env.local` is gitignored and must never be committed:

| Variable | Where to find it | Notes |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase → Settings → API | Safe to expose |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase → Settings → API Keys → anon public | Browser auth and Realtime only |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase → Settings → API Keys → service_role | **Server only.** Bypasses RLS |
| `RESEND_API_KEY` | resend.com → API Keys | Omit to disable email silently |
| `EMAIL_FROM` | — | `onboarding@resend.dev` until a domain is verified |
| `APP_URL` | — | Used for links in emails |

## Commands

```bash
npm run dev     # dev server
npm run build   # production build (also type-checks)
npm run lint    # eslint — expected to be clean
npm test        # unit tests, node:test, no extra dependencies
```

---

## Database migrations

There is no migration runner. Files in `supabase/migrations/` are applied **by
hand, in filename order**, via the Supabase dashboard → SQL Editor. They are
written to be re-runnable (`IF NOT EXISTS`, `DROP POLICY IF EXISTS`, guarded
`ALTER PUBLICATION`), so re-applying one is safe if you are unsure.

| File | What it does |
| --- | --- |
| `0001_init.sql` | `staff` and `leave_requests` tables, RLS enabled |
| `0002_auth.sql` | Auth linkage (`email`, `auth_user_id`) and own-row RLS policies |
| `0003_roles_workflow.sql` | `role` column, two-stage workflow statuses |
| `0004_admin.sql` | Adds the `admin` role |
| `0005_force_password_change.sql` | Temp-password flag; preserves requests when staff are deleted |
| `0006_selected_approvers.sql` | Per-request supervisor / approving authority |
| `0007_recommendation.sql` | Supervisor's recommended day count |
| `0008_phone_swap.sql` | Makes `cell_phone` optional |
| `0009_scribe_entry_method.sql` | `entry_method`; adds the `scribe` role |
| `0010_scribe_audit_columns.sql` | Scribe authorship and edit audit trail |
| `0011_realtime_and_approver_rls.sql` | Realtime publication + approver SELECT policies |
| `0012_default_entitlement_28.sql` | Standard annual entitlement 30 → 28 |
| `0013_rank_entitlements.sql` | Admin-editable leave entitlement per rank |
| `0014_secure_legacy_tables.sql` | Enables RLS on the previous app's tables |

### Setting up a fresh database

Run `0001` through `0014` in order, then create the first admin. An admin needs
a row in `staff` **and** a Supabase Auth user, linked by `auth_user_id` — a
missing link is what produces *"Your account hasn't been linked to a staff
record yet."*

1. Supabase → Authentication → Users → **Add user**, set a password, confirm the email.
2. Then, in the SQL Editor:

```sql
-- Link every staff row to its auth user by matching email.
UPDATE public.staff s
SET    auth_user_id = au.id
FROM   auth.users au
WHERE  s.email = au.email
  AND  s.auth_user_id IS NULL;
```

If the `staff` row does not exist yet, insert it first:

```sql
INSERT INTO public.staff (name, rank, posting_branch, salary_range, role, email)
VALUES ('Administrator', 'Admin', 'IS Audit', '', 'admin', 'admin@example.com');
```

Everyone else is created through the admin UI (individually or by Excel import),
which provisions the auth user and the staff row together.

---

## Roles

Assigned per staff record. Rank suggests a role on the admin form, but the role
field is what actually governs access.

| Role | Lands on | Can do |
| --- | --- | --- |
| `staff` | `/` | Submit requests, view own history, print approved forms |
| `supervisor` | `/supervisor` | Recommend or reject requests routed to them, then forward |
| `branch_head` | `/branch-head` | Approve or reject, set days approved and leave advance |
| `scribe` | `/scribe` | Transcribe paper forms, edit and reprint their own entries |
| `admin` | `/admin` | Manage staff, reset passwords, view organisation-wide stats |

Rank → role suggestion: `Director` → supervisor, `AAG`/`DAG` → branch_head,
everything else → staff. See `src/lib/rank-to-role.ts`. Role governs permissions;
**rank** governs leave entitlement — the two are deliberately separate.

## Request lifecycle

```
staff submits ──► pending_supervisor ──► pending_branch_head ──► approved
                        │                        │
                        └──► rejected ◄──────────┘
```

Day counts narrow at each stage and this is enforced server-side, not just in the
UI: the supervisor's recommendation cannot exceed the days requested, and the
branch head's approval cannot exceed the recommendation.

---

## Architecture notes

**Two Supabase clients, deliberately.** `server-client.ts` uses the service_role
key for all data access and bypasses RLS; `auth-server-client.ts` uses the anon
key and is *only* for verifying the session. Every Server Action re-derives the
caller's identity from the session rather than trusting anything the client sent.

**Leave balances are never client-supplied.** `submitLeaveRequest` derives the
entitlement, days already taken, and date of return itself. `total_leave_due` and
`balance_of_leave` are generated Postgres columns and cannot be inserted.

**RLS exists for Realtime.** The dashboards subscribe with the anon key, so
Postgres policies decide which change events each role receives. Application
reads do not depend on those policies.

**Working days.** `src/lib/working-days.ts` implements the Ghanaian calendar:
weekends, fixed holidays, Easter-derived holidays, Farmers' Day, and the
following-Monday rule when a holiday falls on a Sunday. Eid dates cannot be
computed and are tabulated — **coverage ends at 2032**, after which return dates
will drift a day or two early. Refresh from the Gazette before then;
`hasEidDates(year)` reports coverage.

**"Date of Return"** on the form means the first working day back on duty, not
the last day of leave. The day count starts *on* the departure date, and public
holidays falling inside a leave period are skipped rather than charged.

**Annual entitlement** is set per rank from **Admin → Leave Entitlements**, no
code change required. That screen writes `public.rank_entitlements`, which acts
as a *template*: it governs newly created staff, pre-fills the staff form when a
rank is chosen, and supplies the figure for import rows that leave the
entitlement column blank. It deliberately does not touch existing staff — moving
them is an explicit, confirmed "Apply to existing" action per rank, which
overwrites `staff.annual_entitlement` and reports how many people changed.

`DEFAULT_ANNUAL_ENTITLEMENT` in `src/lib/leave-calculations.ts` survives only as
the fallback for a rank with no stored row. `src/lib/ranks.ts` is the single
source of the rank ladder; add a rank there and the entitlements screen picks it
up automatically.

---

## Deployment

Vercel builds and deploys `main` automatically. Environment variables live in
Vercel → Settings → Environment Variables.

Code and schema deploy separately, so **apply any new migration before pushing**
the code that depends on it.
