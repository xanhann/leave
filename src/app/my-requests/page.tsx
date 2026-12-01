import { redirect } from "next/navigation";
import Link from "next/link";
import { createAuthServerClient } from "@/lib/supabase/auth-server-client";
import { getStaffForUser } from "@/lib/data/staff";
import { getLeaveRequestsForStaff } from "@/lib/data/leave-requests";
import type { LeaveRequestRow } from "@/types/database";
import { formatDate } from "@/lib/format";
import { StatusBadge } from "@/components/status-badge";
import { MyRequestsRealtimeWatcher } from "./realtime-watcher";

export const dynamic = "force-dynamic";

function RequestCard({ req }: { req: LeaveRequestRow }) {
  return (
    <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-sm">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-slate-900">
            {formatDate(req.date_departure)} → {formatDate(req.date_return)}
          </p>
          <p className="mt-0.5 text-sm text-slate-600">
            {req.days_required} day{req.days_required === 1 ? "" : "s"} requested
            {req.days_approved != null && req.days_approved !== req.days_required && (
              <> · {req.days_approved} approved</>
            )}
            {req.leave_advance_amount != null && (
              <> · GH₵ {req.leave_advance_amount} advance</>
            )}
          </p>
        </div>
        <StatusBadge status={req.status} />
      </div>

      <div className="mt-3 grid grid-cols-2 gap-x-6 gap-y-1 text-xs text-slate-500">
        <span>Submitted: {formatDate(req.date_submitted)}</span>
        <span>Balance at time: {req.balance_of_leave} days</span>
        <span className="flex items-center gap-1">
          Supervisor: <StatusBadge status={req.supervisor_approval_status} />
        </span>
        <span className="flex items-center gap-1">
          Branch head: <StatusBadge status={req.branch_head_approval_status} />
        </span>
      </div>

      {req.supervisor_comments && (
        <p className="mt-2 text-xs text-slate-600">
          <span className="font-medium">Supervisor:</span> {req.supervisor_comments}
        </p>
      )}
      {req.branch_head_comments && (
        <p className="mt-1 text-xs text-slate-600">
          <span className="font-medium">Branch head:</span> {req.branch_head_comments}
        </p>
      )}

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

export default async function MyRequestsPage() {
  const authClient = await createAuthServerClient();
  const { data: { user } } = await authClient.auth.getUser();
  if (!user) redirect("/login");

  const staff = await getStaffForUser(user.id);
  if (!staff) {
    return (
      <main className="flex-1 bg-brand-light py-10">
        <div className="mx-auto w-full max-w-3xl px-4">
          <p className="text-sm text-slate-600">
            Your account isn&apos;t linked to a staff record. Contact your administrator.
          </p>
        </div>
      </main>
    );
  }

  const requests = await getLeaveRequestsForStaff(staff.id);

  return (
    <main className="flex-1 bg-brand-light py-10">
      <MyRequestsRealtimeWatcher staffId={staff.id} />
      <div className="mx-auto w-full max-w-3xl px-4">
        <header className="mb-8 flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">My Leave Requests</h1>
            <p className="mt-1 text-sm text-slate-600">
              {staff.name} · {staff.rank} · {staff.posting_branch}
            </p>
          </div>
          <Link
            href="/new-request"
            className="rounded-lg bg-brand-primary shadow-sm shadow-indigo-500/25 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-primary-hover"
          >
            + New Request
          </Link>
        </header>

        {requests.length === 0 ? (
          <div className="rounded-xl border border-slate-200/80 bg-white p-8 text-center text-sm text-slate-500 shadow-sm">
            No leave requests yet.{" "}
            <Link href="/new-request" className="font-medium text-slate-700 underline">
              Submit your first request.
            </Link>
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            {requests.map((req) => (
              <RequestCard key={req.id} req={req} />
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
