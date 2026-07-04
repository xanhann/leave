import { redirect } from "next/navigation";
import Link from "next/link";
import { createAuthServerClient } from "@/lib/supabase/auth-server-client";
import { getStaffForUser, getStaffList } from "@/lib/data/staff";
import { getAdminStats } from "@/lib/data/admin";
import { AdminRealtimeRefresher } from "@/components/admin-realtime-refresher";

export const dynamic = "force-dynamic";

const statusLabel: Record<string, string> = {
  pending_supervisor: "Pending Supervisor",
  pending_branch_head: "Pending Branch Head",
  approved: "Approved",
  rejected: "Rejected",
};

const statusBadge: Record<string, string> = {
  pending_supervisor: "bg-amber-100 text-amber-800",
  pending_branch_head: "bg-sky-100 text-sky-800",
  approved: "bg-green-100 text-green-800",
  rejected: "bg-red-100 text-red-700",
};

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

function StatCard({
  label,
  value,
  sub,
}: {
  label: string;
  value: string | number;
  sub?: string;
}) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p>
      <p className="mt-2 text-3xl font-bold text-slate-900">{value}</p>
      {sub && <p className="mt-1 text-xs text-slate-400">{sub}</p>}
    </div>
  );
}

export default async function AdminDashboardPage() {
  const authClient = await createAuthServerClient();
  const { data: { user } } = await authClient.auth.getUser();
  if (!user) redirect("/login");

  const me = await getStaffForUser(user.id);
  if (!me || me.role !== "admin") redirect("/");

  const year = new Date().getFullYear();
  const [stats, staffList] = await Promise.all([getAdminStats(year), getStaffList()]);

  const approved = stats.yearRequests.find((r) => r.status === "approved")?.count ?? 0;
  const rejected = stats.yearRequests.find((r) => r.status === "rejected")?.count ?? 0;
  const totalYear = stats.yearRequests.reduce((s, r) => s + r.count, 0);

  return (
    <main className="flex-1 bg-brand-light py-10">
      <AdminRealtimeRefresher />
      <div className="mx-auto w-full max-w-5xl px-4 flex flex-col gap-8">

        {/* Header */}
        <div className="flex items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Dashboard</h1>
            <p className="mt-1 text-sm text-slate-500">Audit Service · {year} overview</p>
          </div>
          <div className="flex gap-3">
            <Link
              href="/admin/staff"
              className="rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-brand-light shadow-sm"
            >
              Staff Directory
            </Link>
            <Link
              href="/admin/new"
              className="rounded-md bg-brand-dark px-4 py-2 text-sm font-semibold text-white hover:bg-brand-mid"
            >
              + Add Staff
            </Link>
          </div>
        </div>

        {/* Stat Cards */}
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <StatCard label="Total Staff" value={stats.totalStaff} />
          <StatCard label="Pending Approvals" value={stats.pendingPipeline.length} />
          <StatCard
            label="Approved This Year"
            value={approved}
            sub={totalYear > 0 ? `of ${totalYear} total` : "no requests yet"}
          />
          <StatCard
            label="Rejected"
            value={rejected}
            sub={
              totalYear > 0
                ? `${Math.round((rejected / totalYear) * 100)}% rejection rate`
                : "no requests yet"
            }
          />
        </div>

        {/* Digital vs Manual breakdown */}
        {totalYear > 0 && (
          <div className="grid grid-cols-2 gap-4">
            <StatCard
              label="Digital Submissions"
              value={stats.digitalEntries}
              sub={`${Math.round((stats.digitalEntries / totalYear) * 100)}% of ${year} requests`}
            />
            <StatCard
              label="Manual Entries (Scribe)"
              value={stats.manualEntries}
              sub={stats.manualEntries > 0 ? `${Math.round((stats.manualEntries / totalYear) * 100)}% of ${year} requests` : "no manual entries yet"}
            />
          </div>
        )}

        {/* Orphaned request warnings */}
        {stats.pendingPipeline.some((p) => p.isOrphaned) && (
          <div className="rounded-lg border border-red-300 bg-red-50 p-5 shadow-sm">
            <h2 className="mb-2 text-sm font-semibold text-red-800">
              ⚠ Unrouted Requests — Action Required
            </h2>
            <p className="mb-3 text-xs text-red-700">
              The following requests cannot progress because the supervisor or approving authority
              assigned to them was deleted. Please manually reassign or resolve each one.
            </p>
            <ul className="flex flex-col gap-1.5">
              {stats.pendingPipeline
                .filter((p) => p.isOrphaned)
                .map((p) => (
                  <li key={p.id} className="flex items-center gap-2 text-sm text-red-800">
                    <span className="font-medium">{p.staffName}</span>
                    <span className="text-red-500">·</span>
                    <span>{formatDate(p.dateDeparture)} → {formatDate(p.dateReturn)}</span>
                    <span className="text-red-500">·</span>
                    <span
                      className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${statusBadge[p.status] ?? "bg-slate-100 text-slate-700"}`}
                    >
                      {statusLabel[p.status] ?? p.status}
                    </span>
                  </li>
                ))}
            </ul>
          </div>
        )}

        {/* Pending Pipeline */}
        <div>
          <h2 className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-500">
            Pending Approvals
          </h2>
          {stats.pendingPipeline.length === 0 ? (
            <div className="rounded-lg border border-slate-200 bg-white p-6 text-center text-sm text-slate-500 shadow-sm">
              No pending requests.
            </div>
          ) : (
            <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white shadow-sm">
              <table className="w-full min-w-[620px] text-sm">
                <thead className="border-b border-slate-200 bg-brand-light">
                  <tr>
                    {["Staff Member", "Departure", "Return", "Days", "Stage", "Submitted"].map(
                      (h) => (
                        <th
                          key={h}
                          className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500"
                        >
                          {h}
                        </th>
                      )
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {stats.pendingPipeline.map((item) => (
                    <tr
                      key={item.id}
                      className={item.isOrphaned ? "bg-red-50 hover:bg-red-100" : "hover:bg-brand-light"}
                    >
                      <td className="px-4 py-3 font-medium text-slate-900">
                        {item.staffName}
                        {item.isOrphaned && (
                          <span className="ml-2 rounded-full bg-red-200 px-1.5 py-0.5 text-xs font-semibold text-red-700">
                            unrouted
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-slate-600">{formatDate(item.dateDeparture)}</td>
                      <td className="px-4 py-3 text-slate-600">{formatDate(item.dateReturn)}</td>
                      <td className="px-4 py-3 text-slate-600">{item.daysRequired}</td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${statusBadge[item.status] ?? "bg-slate-100 text-slate-700"}`}
                        >
                          {statusLabel[item.status] ?? item.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-slate-500">{formatDate(item.dateSubmitted)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Staff Leave Balances */}
        <div>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Staff Leave Balances
            </h2>
            <Link
              href="/admin/staff"
              className="text-xs font-medium text-slate-500 hover:text-slate-800 underline"
            >
              Manage staff →
            </Link>
          </div>
          <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white shadow-sm">
            <table className="w-full min-w-[500px] text-sm">
              <thead className="border-b border-slate-200 bg-brand-light">
                <tr>
                  {["Name", "Rank", "Entitlement", "Taken", "Remaining"].map((h) => (
                    <th
                      key={h}
                      className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500"
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {staffList
                  .filter((s) => s.role !== "admin")
                  .map((s) => {
                    const remaining = Math.max(0, s.annual_entitlement - s.daysAlreadyTaken);
                    const pct =
                      s.annual_entitlement > 0
                        ? Math.min(
                            100,
                            Math.round((s.daysAlreadyTaken / s.annual_entitlement) * 100)
                          )
                        : 0;
                    const barColor =
                      pct >= 95 ? "bg-red-400" : pct >= 80 ? "bg-amber-400" : "bg-brand-green";
                    return (
                      <tr key={s.id} className="hover:bg-brand-light">
                        <td className="px-4 py-3 font-medium text-slate-900">{s.name}</td>
                        <td className="px-4 py-3 text-slate-600">{s.rank}</td>
                        <td className="px-4 py-3 text-center text-slate-600">
                          {s.annual_entitlement}
                        </td>
                        <td className="px-4 py-3 text-center text-slate-600">
                          {s.daysAlreadyTaken}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            <div className="h-2 w-20 overflow-hidden rounded-full bg-slate-200">
                              <div
                                className={`h-full rounded-full ${barColor}`}
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                            <span className="font-medium text-slate-700">{remaining}</span>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
        </div>

      </div>
    </main>
  );
}
