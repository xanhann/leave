"use client";

import { useState } from "react";
import type { LeaveRequestWithApplicant, StaffWithBalance, PreviousLeave } from "@/types/database";
import type { StaffOption } from "@/lib/data/staff";
import type { SupervisorStats } from "@/lib/data/supervisor";
import { approveBySupervisor, rejectBySupervisor } from "@/app/actions/workflow";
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
}: {
  annualEntitlement: number;
  previousLeave: PreviousLeave[];
  balanceAtRequest: number;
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
      {previousLeave.length === 0 ? (
        <p className="text-xs text-slate-400 italic">No approved leave taken this year.</p>
      ) : (
        <ul className="space-y-1">
          {previousLeave.map((r) => (
            <li key={r.id} className="flex items-center justify-between text-xs text-slate-600">
              <span>
                {formatShort(r.date_departure)} → {formatShort(r.date_return)}
              </span>
              <span className="font-medium">{r.days_approved ?? r.days_required} day(s)</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// ── Team leave balance table ──────────────────────────────────────────────────
function TeamBalanceTable({ staff }: { staff: StaffWithBalance[] }) {
  if (staff.length === 0) {
    return (
      <div className="rounded-lg border border-slate-200 bg-white p-6 text-center text-sm text-slate-500 shadow-sm">
        No staff are assigned to you in the directory yet.
      </div>
    );
  }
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
        </tbody>
      </table>
    </div>
  );
}

// ── Main dashboard ────────────────────────────────────────────────────────────
interface DashboardProps {
  requests: LeaveRequestWithApplicant[];
  approvingAuthorities: StaffOption[];
  currentSupervisorId: string;
  supervisorName: string;
  stats: SupervisorStats;
  teamStaff: StaffWithBalance[];
}

interface CardState {
  comments: string;
  recommendationDays: string;
  loading: boolean;
  error: string;
}

export function SupervisorDashboard({
  requests,
  approvingAuthorities,
  currentSupervisorId,
  supervisorName,
  stats,
  teamStaff,
}: DashboardProps) {
  const [active, setActive] = useState(requests);
  const [states, setStates] = useState<Record<string, CardState>>(() =>
    Object.fromEntries(
      requests.map((r) => [r.id, { comments: "", recommendationDays: String(r.days_required), loading: false, error: "" }])
    )
  );
  const [selectedAuthorities, setSelectedAuthorities] = useState<Record<string, string>>(() => {
    const available = approvingAuthorities.filter((a) => a.id !== currentSupervisorId);
    if (available.length === 1) {
      return Object.fromEntries(requests.map((r) => [r.id, available[0].id]));
    }
    return {};
  });

  function update(id: string, patch: Partial<CardState>) {
    setStates((prev) => ({ ...prev, [id]: { ...prev[id], ...patch } }));
  }

  async function handleApprove(id: string) {
    const s = states[id];
    const days = Number(s.recommendationDays);
    const authorityId = selectedAuthorities[id];
    if (!authorityId) {
      update(id, { error: "Please select an Approving Authority." });
      return;
    }
    if (!days || days <= 0) {
      update(id, { error: "Enter a valid recommended number of days." });
      return;
    }
    update(id, { loading: true, error: "" });
    const result = await approveBySupervisor(id, s.comments, authorityId, days);
    update(id, { loading: false });
    if (!result.success) {
      update(id, { error: result.error ?? "Something went wrong." });
    } else {
      setActive((prev) => prev.filter((r) => r.id !== id));
    }
  }

  async function handleReject(id: string) {
    update(id, { loading: true, error: "" });
    const result = await rejectBySupervisor(id, states[id].comments);
    update(id, { loading: false });
    if (!result.success) {
      update(id, { error: result.error ?? "Something went wrong." });
    } else {
      setActive((prev) => prev.filter((r) => r.id !== id));
    }
  }

  const availableAuthorities = approvingAuthorities.filter((a) => a.id !== currentSupervisorId);
  const noAuthorities = availableAuthorities.length === 0;

  return (
    <div className="flex flex-col gap-8">

      {/* ── Stats ── */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <StatCard label="Team Size" value={stats.teamSize} />
        <StatCard label={`${new Date().getFullYear()} Requests`} value={stats.totalCurrentYear} />
        <StatCard label="All-Time Approved" value={stats.byStatus.approved} accent="text-green-700" />
        <StatCard label="All-Time Rejected" value={stats.byStatus.rejected} accent="text-red-700" />
      </div>

      {/* ── Status breakdown ── */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 text-sm">
        {[
          { label: "In your tray", value: stats.byStatus.pendingSupervisor, cls: "border-amber-300 bg-amber-50 text-amber-800" },
          { label: "With Branch Head", value: stats.byStatus.pendingBranchHead, cls: "border-sky-300 bg-sky-50 text-sky-800" },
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
          Awaiting Your Action {active.length > 0 && `(${active.length})`}
        </h2>

        {noAuthorities && (
          <div className="mb-4 rounded-md border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-800">
            <span className="font-semibold">No Approving Authority available.</span>{" "}
            Ask your administrator to add an AAG/DAG before you can approve requests.
          </div>
        )}

        {active.length === 0 ? (
          <div className="rounded-lg border border-slate-200 bg-white p-6 text-center text-sm text-slate-500 shadow-sm">
            No requests pending your approval.
          </div>
        ) : (
          <div className="flex flex-col gap-5">
            {active.map((req) => {
              const s = states[req.id] ?? { comments: "", recommendationDays: String(req.days_required), loading: false, error: "" };
              const recDays = Number(s.recommendationDays);
              const recValid = recDays > 0 && recDays <= req.balance_of_leave;
              const discrepancy = recDays > 0 && recDays !== req.days_required;
              const canApprove = !noAuthorities && !!selectedAuthorities[req.id] && recValid;

              return (
                <div key={req.id} className="rounded-lg border-2 border-amber-300 bg-white p-6 shadow-sm">
                  {/* Applicant header */}
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <p className="font-semibold text-slate-900">{req.applicant.name}</p>
                      <p className="text-sm text-slate-500">{req.applicant.rank} · {req.applicant.posting_branch}</p>
                    </div>
                    <span className="shrink-0 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-medium text-amber-800">
                      Pending Supervisor
                    </span>
                  </div>

                  {/* Request details */}
                  <div className="mt-4 grid grid-cols-2 gap-x-6 gap-y-1.5 text-sm text-slate-700">
                    <span><span className="font-medium">Period:</span> {formatDate(req.date_departure)} → {formatDate(req.date_return)}</span>
                    <span><span className="font-medium">Days requested:</span> {req.days_required}</span>
                    <span><span className="font-medium">Balance at time:</span> {req.balance_of_leave} days</span>
                    <span><span className="font-medium">Submitted:</span> {formatDate(req.date_submitted.split("T")[0])}</span>
                    <span className="col-span-2"><span className="font-medium">Leave address:</span> {req.leave_address}</span>
                    <span><span className="font-medium">Cell phone:</span> {req.cell_phone}</span>
                  </div>

                  {/* Staff leave history */}
                  <LeaveHistoryPanel
                    annualEntitlement={req.applicant.annual_entitlement}
                    previousLeave={req.applicant.previousApprovedLeave}
                    balanceAtRequest={req.balance_of_leave}
                  />

                  {/* Approving authority */}
                  {!noAuthorities && (
                    <div className="mt-4">
                      {availableAuthorities.length === 1 ? (
                        <p className="text-sm text-slate-600">
                          <span className="font-medium">Approving Authority:</span>{" "}
                          {availableAuthorities[0].name}{" "}
                          <span className="text-slate-400">({availableAuthorities[0].rank})</span>
                          <span className="ml-2 text-xs text-slate-400">Auto-assigned — only one available</span>
                        </p>
                      ) : (
                        <div className="flex flex-col gap-1.5">
                          <label className="text-sm font-medium text-slate-700" htmlFor={`auth-${req.id}`}>
                            Approving Authority <span className="text-red-500">*</span>
                          </label>
                          <select
                            id={`auth-${req.id}`}
                            className={inputClasses}
                            value={selectedAuthorities[req.id] ?? ""}
                            onChange={(e) => setSelectedAuthorities((p) => ({ ...p, [req.id]: e.target.value }))}
                          >
                            <option value="" disabled>— Select —</option>
                            {availableAuthorities.map((a) => (
                              <option key={a.id} value={a.id}>{a.name} ({a.rank})</option>
                            ))}
                          </select>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Recommended days */}
                  <div className="mt-4">
                    <label className="block text-sm font-medium text-slate-700 mb-1.5" htmlFor={`rec-${req.id}`}>
                      Recommended Number of Days <span className="text-red-500">*</span>
                    </label>
                    <input
                      id={`rec-${req.id}`}
                      type="number"
                      min={1}
                      max={req.balance_of_leave}
                      className={inputClasses}
                      value={s.recommendationDays}
                      onChange={(e) => update(req.id, { recommendationDays: e.target.value })}
                    />
                    {discrepancy && recValid && (
                      <p className="mt-1.5 text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded px-2 py-1">
                        Note: staff requested {req.days_required} day(s) but you are recommending {recDays}. Make sure this is intentional.
                      </p>
                    )}
                    {recDays > req.balance_of_leave && recDays > 0 && (
                      <p className="mt-1 text-xs text-red-600">
                        Cannot exceed the balance of {req.balance_of_leave} days.
                      </p>
                    )}
                  </div>

                  {/* Supervisor signature preview */}
                  <div className="mt-4 rounded-md border border-slate-200 bg-slate-50 px-4 py-3">
                    <p className="text-xs text-slate-500 mb-1">Your signature</p>
                    <p className="font-cursive text-2xl text-slate-800 leading-none">{supervisorName}</p>
                  </div>

                  {/* Comments */}
                  <div className="mt-4">
                    <label className="text-sm font-medium text-slate-700" htmlFor={`comment-${req.id}`}>
                      Comments / Remarks
                    </label>
                    <textarea
                      id={`comment-${req.id}`}
                      rows={2}
                      className={`mt-1.5 ${inputClasses}`}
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
                      {s.loading ? "…" : "Approve — Forward to Branch Head"}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* ── Team leave balances ── */}
      <div>
        <h2 className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-500">
          Team Leave Balances ({new Date().getFullYear()})
        </h2>
        <TeamBalanceTable staff={teamStaff} />
      </div>

    </div>
  );
}
