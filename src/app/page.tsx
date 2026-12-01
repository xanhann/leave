import { redirect } from "next/navigation";
import Link from "next/link";
import { createAuthServerClient } from "@/lib/supabase/auth-server-client";
import { getStaffForUser } from "@/lib/data/staff";
import { getLeaveRequestsForStaff } from "@/lib/data/leave-requests";
import type { LeaveRequestRow, WorkflowStatus } from "@/types/database";
import { formatDate } from "@/lib/format";
import { StatusBadge } from "@/components/status-badge";

export const dynamic = "force-dynamic";

function BalanceBar({ taken, total }: { taken: number; total: number }) {
  const pct = total > 0 ? Math.min(100, Math.round((taken / total) * 100)) : 0;
  const remaining = Math.max(0, total - taken);
  const barColor =
    pct >= 95 ? "bg-red-400" : pct >= 80 ? "bg-amber-300" : "bg-gradient-to-r from-cyan-300 to-white";

  return (
    <div>
      <div className="flex items-end justify-between gap-4">
        <div>
          <p className="text-5xl font-semibold tabular-nums tracking-tight">{remaining}</p>
          <p className="mt-1 text-sm text-indigo-100/80">
            day{remaining !== 1 ? "s" : ""} of leave remaining this year
          </p>
        </div>
        <div className="text-right text-sm text-indigo-100/80">
          <p>
            <span className="font-semibold text-white">{taken}</span> taken
          </p>
          <p>
            of <span className="font-semibold text-white">{total}</span> days
          </p>
        </div>
      </div>
      <div className="mt-5 h-2.5 overflow-hidden rounded-full bg-white/15">
        <div className={`h-full rounded-full ${barColor} transition-all`} style={{ width: `${pct}%` }} />
      </div>
      <p className="mt-2 text-xs text-indigo-100/70">
        {pct}% used · resets on 31 December, unused days are not carried forward
      </p>
    </div>
  );
}

function PendingStageIndicator({ status }: { status: WorkflowStatus }) {
  const stageNum = status === "pending_supervisor" ? 1 : status === "pending_branch_head" ? 2 : 3;

  const stages = [
    { label: "Supervisor" },
    { label: "Branch Head" },
    { label: "Decision" },
  ];

  return (
    <div className="flex items-start gap-0">
      {stages.map((s, i) => {
        const n = i + 1;
        const done = stageNum > n;
        const active = stageNum === n;
        return (
          <div key={s.label} className="flex items-center">
            <div className="flex flex-col items-center">
              <div
                className={`flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold
                  ${done ? "bg-emerald-500 text-white" : active ? "bg-brand-primary text-white ring-4 ring-indigo-100" : "bg-slate-100 text-slate-400 ring-1 ring-slate-200"}`}
              >
                {done ? "✓" : n}
              </div>
              <span className="mt-1 text-xs text-slate-500 whitespace-nowrap">{s.label}</span>
            </div>
            {i < stages.length - 1 && (
              <div
                className={`mb-4 mx-1 h-0.5 w-8 ${done ? "bg-emerald-400" : "bg-slate-200"}`}
              />
            )}
          </div>
        );
      })}
    </div>
  );
}

function RecentRequestCard({ req }: { req: LeaveRequestRow }) {
  return (
    <div className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-sm">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-slate-900">
            {formatDate(req.date_departure)} → {formatDate(req.date_return)}
          </p>
          <p className="mt-0.5 text-sm text-slate-500">
            {req.days_required} day{req.days_required !== 1 ? "s" : ""}
            {req.days_approved != null && req.days_approved !== req.days_required && (
              <> · {req.days_approved} approved</>
            )}
          </p>
        </div>
        <StatusBadge status={req.status} />
      </div>
      {req.status === "approved" && (
        <div className="mt-3 flex justify-end">
          <Link
            href={`/print/${req.id}`}
            className="text-xs font-medium text-brand-primary hover:text-brand-primary-hover hover:underline"
          >
            Print Form
          </Link>
        </div>
      )}
    </div>
  );
}

export default async function StaffDashboard() {
  const authClient = await createAuthServerClient();
  const { data: { user } } = await authClient.auth.getUser();
  if (!user) redirect("/login");

  const staff = await getStaffForUser(user.id);
  if (staff?.role === "admin") redirect("/admin");
  if (staff?.role === "supervisor") redirect("/supervisor");
  if (staff?.role === "branch_head") redirect("/branch-head");

  if (!staff) {
    return (
      <main className="flex-1 bg-brand-light py-10">
        <div className="mx-auto w-full max-w-3xl px-4">
          <div className="rounded-md border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-800">
            Your account hasn&apos;t been linked to a staff record yet. Contact your administrator.
          </div>
        </div>
      </main>
    );
  }

  const requests = await getLeaveRequestsForStaff(staff.id);
  const pending = requests.find(
    (r) => r.status === "pending_supervisor" || r.status === "pending_branch_head"
  );
  const recent = requests.slice(0, 5);

  return (
    <main className="flex-1 bg-brand-light py-10">
      <div className="mx-auto w-full max-w-3xl px-4 flex flex-col gap-6">

        {/* Header */}
        <div className="flex items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">{staff.name}</h1>
            <p className="mt-1 text-sm text-slate-500">{staff.rank} · {staff.posting_branch}</p>
          </div>
          <Link
            href="/new-request"
            className="shrink-0 rounded-lg bg-brand-primary shadow-sm shadow-indigo-500/25 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-primary-hover"
          >
            + New Request
          </Link>
        </div>

        {/* Leave Balance */}
        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-brand-ink via-brand-ink-2 to-indigo-600 p-6 text-white shadow-xl shadow-indigo-900/20">
          <div aria-hidden="true" className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-cyan-400/25 blur-3xl" />
          <h2 className="relative mb-4 text-xs font-semibold uppercase tracking-wider text-indigo-200">
            Leave Balance · {new Date().getFullYear()}
          </h2>
          <div className="relative">
            <BalanceBar taken={staff.daysAlreadyTaken} total={staff.annual_entitlement} />
          </div>
        </div>

        {/* Active Request */}
        {pending && (
          <div className="rounded-xl border border-indigo-200 bg-brand-tint p-5 shadow-sm">
            <div className="mb-3 flex items-center justify-between gap-4">
              <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Active Request
              </h2>
              <StatusBadge status={pending.status} />
            </div>
            <p className="text-sm text-slate-700">
              {formatDate(pending.date_departure)} → {formatDate(pending.date_return)}
              <span className="text-slate-500"> · {pending.days_required} day{pending.days_required !== 1 ? "s" : ""}</span>
            </p>
            <div className="mt-4">
              <PendingStageIndicator status={pending.status} />
            </div>
          </div>
        )}

        {/* Request History */}
        <div>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Request History
            </h2>
            {requests.length > 5 && (
              <Link
                href="/my-requests"
                className="text-xs font-medium text-brand-primary hover:text-brand-primary-hover hover:underline"
              >
                View all ({requests.length})
              </Link>
            )}
          </div>

          {recent.length === 0 ? (
            <div className="rounded-xl border border-slate-200/80 bg-white p-8 text-center text-sm text-slate-500 shadow-sm">
              No leave requests yet.{" "}
              <Link href="/new-request" className="font-medium text-brand-primary hover:underline">
                Submit your first request.
              </Link>
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              {recent.map((req) => (
                <RecentRequestCard key={req.id} req={req} />
              ))}
            </div>
          )}
        </div>

      </div>
    </main>
  );
}
