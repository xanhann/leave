"use client";

import { useState } from "react";
import type { LeaveRequestWithApplicant } from "@/types/database";
import { approveByBranchHead, rejectByBranchHead } from "@/app/actions/workflow";
import { inputClasses } from "@/components/form-field";

function formatDate(value: string | null) {
  if (!value) return "—";
  const [y, m, d] = value.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

interface CardState {
  comments: string;
  daysApproved: string;
  leaveAdvance: string;
  loading: boolean;
  error: string;
}

const defaultCardState = (req: LeaveRequestWithApplicant): CardState => ({
  comments: "",
  daysApproved: String(req.days_required),
  leaveAdvance: "",
  loading: false,
  error: "",
});

interface DashboardProps {
  requests: LeaveRequestWithApplicant[];
}

export function BranchHeadDashboard({ requests }: DashboardProps) {
  const [active, setActive] = useState(requests);
  const [states, setStates] = useState<Record<string, CardState>>(
    () => Object.fromEntries(requests.map((r) => [r.id, defaultCardState(r)]))
  );

  function update(id: string, patch: Partial<CardState>) {
    setStates((prev) => ({ ...prev, [id]: { ...prev[id], ...patch } }));
  }

  async function handleApprove(id: string) {
    const s = states[id];
    const days = Number(s.daysApproved);
    if (!days || days <= 0) {
      update(id, { error: "Enter the number of days approved." });
      return;
    }
    update(id, { loading: true, error: "" });
    const result = await approveByBranchHead(
      id,
      s.comments,
      days,
      s.leaveAdvance ? Number(s.leaveAdvance) : null
    );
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

  if (active.length === 0) {
    return (
      <div className="rounded-lg border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 shadow-sm">
        No requests pending your approval.
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      {active.map((req) => {
        const s = states[req.id] ?? defaultCardState(req);
        return (
          <div key={req.id} className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="font-semibold text-slate-900">{req.applicant.name}</p>
                <p className="text-sm text-slate-500">
                  {req.applicant.rank} · {req.applicant.posting_branch}
                </p>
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

            <div className="mt-4 grid grid-cols-2 gap-4">
              <div className="flex flex-col gap-1.5">
                <label className="text-sm font-medium text-slate-700" htmlFor={`days-${req.id}`}>
                  Days Approved *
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
                  Leave Advance Amount (GH₵)
                </label>
                <input
                  id={`advance-${req.id}`}
                  type="number"
                  min={0}
                  className={inputClasses}
                  placeholder="0.00"
                  value={s.leaveAdvance}
                  onChange={(e) => update(req.id, { leaveAdvance: e.target.value })}
                />
              </div>
            </div>

            <div className="mt-3 flex flex-col gap-1.5">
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
                disabled={s.loading}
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
  );
}
