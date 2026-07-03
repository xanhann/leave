"use client";

import { useState } from "react";
import type { LeaveRequestWithApplicant, StaffWithBalance, PreviousLeave } from "@/types/database";
import type { BranchHeadStats } from "@/lib/data/branch-head";
import { approveByBranchHead, rejectByBranchHead } from "@/app/actions/workflow";
import { inputClasses } from "@/components/form-field";

function formatDate(value: string | null) {
  if (!value) return "—";
  const [y, m, d] = value.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

function formatShort(value: string | null) {
  if (!value) return "—";
  const [y, m, d] = value.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-GB", { day: "2-digit", month: "short" });
}

// ── Stat card ─────────────────────────────────────────────────────────────────
function StatCard({ label, value, accent }: { label: string; value: number; accent?: string }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p>
      <p className={`mt-1.5 text-2xl font-bold ${accent ?? "text-slate-900"}`}>{value}</p>
    </div>
  );
}

// ── Leave history panel ───────────────────────────────────────────────────────
function LeaveHistoryPanel({
  annualEntitlement,
  previousLeave,
  balanceAtRequest,
  recommendationDays,
}: {
  annualEntitlement: number;
  previousLeave: PreviousLeave[];
  balanceAtRequest: number;
  recommendationDays: number | null;
}) {
  const taken = previousLeave.reduce(
    (s, r) => s + (r.days_approved ?? r.days_required ?? 0),
    0
  );
  const pct = annualEntitlement > 0 ? Math.min(100, Math.round((taken / annualEntitlement) * 100)) : 0;
  const barColor = pct >= 95 ? "bg-red-400" : pct >= 70 ? "bg-amber-400" : "bg-brand-green";

  return (
    <div className="mt-4 rounded-lg border border-slate-200 bg-brand-light p-4">
      <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-500">
        Staff Leave History
      </p>
      <div className="flex items-center gap-3 mb-1">
        <div className="flex-1 h-3 overflow-hidden rounded-full bg-slate-200">
          <div className={`h-full rounded-full ${barColor}`} style={{ width: `${pct}%` }} />
        </div>
        <span className="text-xs text-slate-600 whitespace-nowrap">
          {taken} / {annualEntitlement} days
        </span>
      </div>
      <div className="flex justify-between text-xs text-slate-500 mb-3">
        <span>{taken} taken this year</span>
        <span>{balanceAtRequest} balance at time of request</span>
      </div>
      {recommendationDays != null && (
        <p className="mb-3 text-xs font-medium text-slate-700 rounded bg-white border border-slate-200 px-2 py-1">
          Supervisor recommended: {recommendationDays} day(s)
        </p>
      )}
      {previousLeave.length === 0 ? (
        <p className="text-xs text-slate-400 italic">No approved leave taken this year.</p>
      ) : (
        <ul className="space-y-1">
          {previousLeave.map((r) => (
            <li key={r.id} className="flex items-center justify-between text-xs text-slate-600">
              <span>{formatShort(r.date_departure)} → {formatShort(r.date_return)}</span>
              <span className="font-medium">{r.days_approved ?? r.days_required} day(s)</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// ── Monthly approved chart ────────────────────────────────────────────────────
function MonthlyChart({ data }: { data: BranchHeadStats["monthlyApproved"] }) {
  if (data.length === 0) return null;
  const max = Math.max(...data.map((d) => d.count));
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
      <h3 className="mb-4 text-xs font-semibold uppercase tracking-wide text-slate-500">
        Monthly Approvals ({new Date().getFullYear()})
      </h3>
      <div className="flex flex-col gap-2">
        {data.map((d) => (
          <div key={d.month} className="flex items-center gap-3">
            <span className="w-8 text-xs text-slate-500">{d.label}</span>
            <div className="flex-1 h-5 bg-slate-100 rounded overflow-hidden">
              <div
                className="h-full bg-brand-green rounded"
                style={{ width: `${max > 0 ? (d.count / max) * 100 : 0}%` }}
              />
            </div>
            <span className="w-6 text-right text-xs font-medium text-slate-700">{d.count}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

// ── Org balance table ─────────────────────────────────────────────────────────
function OrgBalanceTable({ staff }: { staff: StaffWithBalance[] }) {
  return (
    <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white shadow-sm">
      <table className="w-full min-w-[480px] text-sm">
        <thead className="border-b border-slate-200 bg-brand-light">
          <tr>
            {["Name", "Rank", "Entitlement", "Taken", "Remaining"].map((h) => (
              <th key={h} className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">{h}</th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {staff.map((s) => {
            const remaining = Math.max(0, s.annual_entitlement - s.daysAlreadyTaken);
            const pct = s.annual_entitlement > 0 ? Math.min(100, Math.round((s.daysAlreadyTaken / s.annual_entitlement) * 100)) : 0;
            const bar = pct >= 95 ? "bg-red-400" : pct >= 70 ? "bg-amber-400" : "bg-brand-green";
            return (
              <tr key={s.id} className="hover:bg-brand-light">
                <td className="px-4 py-2.5 font-medium text-slate-900">{s.name}</td>
                <td className="px-4 py-2.5 text-slate-600">{s.rank}</td>
                <td className="px-4 py-2.5 text-center text-slate-600">{s.annual_entitlement}</td>
                <td className="px-4 py-2.5 text-center text-slate-600">{s.daysAlreadyTaken}</td>
                <td className="px-4 py-2.5">
                  <div className="flex items-center gap-2">
                    <div className="h-2 w-16 overflow-hidden rounded-full bg-slate-200">
                      <div className={`h-full rounded-full ${bar}`} style={{ width: `${pct}%` }} />
                    </div>
                    <span className="font-medium text-slate-700">{remaining}</span>
                  </div>
                </td>
              </tr>
            );
          })}
          {staff.length === 0 && (
            <tr><td colSpan={5} className="px-4 py-6 text-center text-sm text-slate-400">No staff records found.</td></tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

// ── Main dashboard ────────────────────────────────────────────────────────────
interface CardState {
  comments: string;
  daysApproved: string;
  leaveAdvance: string;
  loading: boolean;
  error: string;
}

interface DashboardProps {
  requests: LeaveRequestWithApplicant[];
  stats: BranchHeadStats;
  orgStaff: StaffWithBalance[];
  branchHeadName: string;
}

export function BranchHeadDashboard({ requests, stats, orgStaff, branchHeadName }: DashboardProps) {
  const [active, setActive] = useState(requests);
  const [states, setStates] = useState<Record<string, CardState>>(() =>
    Object.fromEntries(
      requests.map((r) => [
        r.id,
        {
          comments: "",
          daysApproved: String(r.recommendation_days ?? r.days_required),
          leaveAdvance: "",
          loading: false,
          error: "",
        },
      ])
    )
  );

  function update(id: string, patch: Partial<CardState>) {
    setStates((prev) => ({ ...prev, [id]: { ...prev[id], ...patch } }));
  }

  async function handleApprove(id: string) {
    const s = states[id];
    const days = Number(s.daysApproved);
    const advance = s.leaveAdvance.trim();
    if (!days || days <= 0) {
      update(id, { error: "Enter the number of days approved." });
      return;
    }
    if (!advance) {
      update(id, { error: "Enter the leave advance amount (enter 0 if none)." });
      return;
    }
    update(id, { loading: true, error: "" });
    const result = await approveByBranchHead(id, s.comments, days, Number(advance));
    update(id, { loading: false });
    if (!result.success) {
      update(id, { error: result.error ?? "Something went wrong." });
    } else {
      setActive((prev) => prev.filter((r) => r.id !== id));
    }
  }

  async function handleReject(id: string) {
    update(id, { loading: true, error: "" });
    const result = await rejectByBranchHead(id, states[id].comments);
    update(id, { loading: false });
    if (!result.success) {
      update(id, { error: result.error ?? "Something went wrong." });
    } else {
      setActive((prev) => prev.filter((r) => r.id !== id));
    }
  }

  return (
    <div className="flex flex-col gap-8">

      {/* ── Stats ── */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
        <StatCard label={`${new Date().getFullYear()} Requests`} value={stats.totalCurrentYear} />
        <StatCard label="All-Time Approved" value={stats.byStatus.approved} accent="text-green-700" />
        <StatCard label="All-Time Rejected" value={stats.byStatus.rejected} accent="text-red-700" />
      </div>

      <div className="grid grid-cols-3 gap-3 text-sm">
        {[
          { label: "In your tray", value: stats.byStatus.pending, cls: "border-sky-300 bg-sky-50 text-sky-800" },
          { label: "Approved", value: stats.byStatus.approved, cls: "border-green-300 bg-green-50 text-green-800" },
          { label: "Rejected", value: stats.byStatus.rejected, cls: "border-red-300 bg-red-50 text-red-700" },
        ].map((item) => (
          <div key={item.label} className={`rounded-lg border px-4 py-2.5 font-medium ${item.cls}`}>
            <span className="text-lg">{item.value}</span>
            <span className="ml-2 text-xs font-normal">{item.label}</span>
          </div>
        ))}
      </div>

      {/* ── Pending queue ── */}
      <div>
        <h2 className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-500">
          Awaiting Your Decision {active.length > 0 && `(${active.length})`}
        </h2>

        {active.length === 0 ? (
          <div className="rounded-lg border border-slate-200 bg-white p-6 text-center text-sm text-slate-500 shadow-sm">
            No requests pending your approval.
          </div>
        ) : (
          <div className="flex flex-col gap-5">
            {active.map((req) => {
              const s = states[req.id];
              const daysVal = Number(s.daysApproved);
              const advanceFilled = s.leaveAdvance.trim() !== "";
              const canApprove = daysVal > 0 && advanceFilled;

              return (
                <div key={req.id} className="rounded-lg border-2 border-sky-300 bg-white p-6 shadow-sm">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <p className="font-semibold text-slate-900">{req.applicant.name}</p>
                      <p className="text-sm text-slate-500">{req.applicant.rank} · {req.applicant.posting_branch}</p>
                    </div>
                    <span className="shrink-0 rounded-full bg-sky-100 px-2.5 py-0.5 text-xs font-medium text-sky-800">
                      Pending Branch Head
                    </span>
                  </div>

                  <div className="mt-4 grid grid-cols-2 gap-x-6 gap-y-1.5 text-sm text-slate-700">
                    <span><span className="font-medium">Period:</span> {formatDate(req.date_departure)} → {formatDate(req.date_return)}</span>
                    <span><span className="font-medium">Days requested:</span> {req.days_required}</span>
                    <span><span className="font-medium">Balance at time:</span> {req.balance_of_leave} days</span>
                    <span><span className="font-medium">Submitted:</span> {formatDate(req.date_submitted.split("T")[0])}</span>
                    <span className="col-span-2"><span className="font-medium">Leave address:</span> {req.leave_address}</span>
                    <span><span className="font-medium">Cell phone:</span> {req.cell_phone}</span>
                  </div>

                  {req.supervisor_comments && (
                    <div className="mt-3 rounded-md border border-slate-100 bg-brand-light px-3 py-2 text-sm text-slate-700">
                      <span className="font-medium">Supervisor note:</span> {req.supervisor_comments}
                    </div>
                  )}

                  <LeaveHistoryPanel
                    annualEntitlement={req.applicant.annual_entitlement}
                    previousLeave={req.applicant.previousApprovedLeave}
                    balanceAtRequest={req.balance_of_leave}
                    recommendationDays={req.recommendation_days}
                  />

                  <div className="mt-4 grid grid-cols-2 gap-4">
                    <div className="flex flex-col gap-1.5">
                      <label className="text-sm font-medium text-slate-700" htmlFor={`days-${req.id}`}>
                        Days Approved <span className="text-red-500">*</span>
                      </label>
                      <input
                        id={`days-${req.id}`}
                        type="number"
                        min={0}
                        max={req.days_required}
                        className={inputClasses}
                        value={s.daysApproved}
                        onChange={(e) => update(req.id, { daysApproved: e.target.value })}
                      />
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <label className="text-sm font-medium text-slate-700" htmlFor={`advance-${req.id}`}>
                        Leave Advance Amount (GH₵) <span className="text-red-500">*</span>
                      </label>
                      <input
                        id={`advance-${req.id}`}
                        type="number"
                        min={0}
                        className={inputClasses}
                        placeholder="Enter 0 if none"
                        value={s.leaveAdvance}
                        onChange={(e) => update(req.id, { leaveAdvance: e.target.value })}
                      />
                    </div>
                  </div>

                  {/* Branch head signature preview */}
                  <div className="mt-4 rounded-md border border-slate-200 bg-slate-50 px-4 py-3">
                    <p className="text-xs text-slate-500 mb-1">Your signature</p>
                    <p className="font-cursive text-2xl text-slate-800 leading-none">{branchHeadName}</p>
                  </div>

                  <div className="mt-4 flex flex-col gap-1.5">
                    <label className="text-sm font-medium text-slate-700" htmlFor={`comment-bh-${req.id}`}>
                      Comments / Remarks
                    </label>
                    <textarea
                      id={`comment-bh-${req.id}`}
                      rows={2}
                      className={inputClasses}
                      placeholder="Optional"
                      value={s.comments}
                      onChange={(e) => update(req.id, { comments: e.target.value })}
                    />
                  </div>

                  {s.error && <p className="mt-2 text-sm text-red-600">{s.error}</p>}

                  <div className="mt-4 flex justify-end gap-3">
                    <button
                      disabled={s.loading}
                      onClick={() => handleReject(req.id)}
                      className="rounded-md border border-red-300 bg-white px-4 py-2 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
                    >
                      {s.loading ? "…" : "Reject"}
                    </button>
                    <button
                      disabled={s.loading || !canApprove}
                      onClick={() => handleApprove(req.id)}
                      className="rounded-md bg-brand-green px-4 py-2 text-sm font-semibold text-white hover:bg-brand-green/90 disabled:opacity-50"
                    >
                      {s.loading ? "…" : "Approve"}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* ── Monthly chart + org balances side by side ── */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {stats.monthlyApproved.length > 0 && (
          <div className="lg:col-span-1">
            <MonthlyChart data={stats.monthlyApproved} />
          </div>
        )}
        <div className={stats.monthlyApproved.length > 0 ? "lg:col-span-2" : "lg:col-span-3"}>
          <h2 className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-500">
            Organisation Leave Balances ({new Date().getFullYear()})
          </h2>
          <OrgBalanceTable staff={orgStaff} />
        </div>
      </div>

    </div>
  );
}
