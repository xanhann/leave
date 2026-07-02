import { redirect } from "next/navigation";
import Link from "next/link";
import { createAuthServerClient } from "@/lib/supabase/auth-server-client";
import { getStaffForUser } from "@/lib/data/staff";
import { getLeaveRequestsForStaff } from "@/lib/data/leave-requests";
import type { LeaveRequestRow, WorkflowStatus } from "@/types/database";

export const dynamic = "force-dynamic";

const statusConfig: Record<string, { label: string; style: string }> = {
  pending_supervisor: { label: "Pending Supervisor", style: "bg-amber-100 text-amber-800" },
  pending_branch_head: { label: "Pending Branch Head", style: "bg-sky-100 text-sky-800" },
  approved: { label: "Approved", style: "bg-green-100 text-green-800" },
  rejected: { label: "Rejected", style: "bg-red-100 text-red-700" },
};

function StatusBadge({ status }: { status: string }) {
  const cfg = statusConfig[status] ?? { label: status, style: "bg-slate-100 text-slate-700" };
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${cfg.style}`}>
      {cfg.label}
    </span>
  );
}

function formatDate(value: string | null): string {
  if (!value) return "—";
  const datePart = value.includes("T") ? value.split("T")[0] : value;
  const [year, month, day] = datePart.split("-").map(Number);
  return new Date(year, month - 1, day).toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function BalanceBar({ taken, total }: { taken: number; total: number }) {
  const pct = total > 0 ? Math.min(100, Math.round((taken / total) * 100)) : 0;
  const remaining = Math.max(0, total - taken);
  const barColor =
    pct >= 95 ? "bg-red-500" : pct >= 80 ? "bg-amber-400" : "bg-brand-green";

  return (
    <div>
      <div className="mb-1.5 flex items-end justify-between text-xs text-slate-500">
        <span>{taken} day{taken !== 1 ? "s" : ""} taken</span>
        <span className="font-semibold text-slate-700">
          {remaining} day{remaining !== 1 ? "s" : ""} remaining
        </span>
      </div>
      <div className="h-3 overflow-hidden rounded-full bg-slate-200">
        <div
          className={`h-full rounded-full ${barColor} transition-all`}
          style={{ width: `${pct}%` }}
        />
      </div>
      <p className="mt-1.5 text-xs text-slate-400">
        {pct}% used of {total}-day annual entitlement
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
                  ${done ? "bg-brand-green text-white" : active ? "bg-brand-dark text-white" : "bg-slate-200 text-slate-400"}`}
              >
                {done ? "✓" : n}
              </div>
              <span className="mt-1 text-xs text-slate-500 whitespace-nowrap">{s.label}</span>
            </div>
            {i < stages.length - 1 && (
              <div
                className={`mb-4 mx-1 h-0.5 w-8 ${done ? "bg-brand-green" : "bg-slate-200"}`}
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
    <div className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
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
            className="text-xs font-medium text-slate-500 hover:text-slate-900 underline"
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
            <h1 className="text-2xl font-bold text-slate-900">{staff.name}</h1>
            <p className="mt-1 text-sm text-slate-500">{staff.rank} · {staff.posting_branch}</p>
          </div>
          <Link
            href="/new-request"
            className="shrink-0 rounded-md bg-brand-dark px-4 py-2 text-sm font-semibold text-white hover:bg-brand-mid"
          >
            + New Request
          </Link>
        </div>

        {/* Leave Balance */}
        <div className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="mb-4 text-xs font-semibold uppercase tracking-wide text-slate-500">
            Leave Balance
          </h2>
          <BalanceBar taken={staff.daysAlreadyTaken} total={staff.annual_entitlement} />
        </div>

        {/* Active Request */}
        {pending && (
          <div className="rounded-lg border border-sky-200 bg-sky-50 p-5 shadow-sm">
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
                className="text-xs font-medium text-slate-500 hover:text-slate-800 underline"
              >
                View all ({requests.length})
              </Link>
            )}
          </div>

          {recent.length === 0 ? (
            <div className="rounded-lg border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 shadow-sm">
              No leave requests yet.{" "}
              <Link href="/new-request" className="font-medium text-slate-700 underline">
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
