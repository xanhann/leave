"use client";

import { useState } from "react";
import type { LeaveRequestWithApplicant } from "@/types/database";
import { approveBySupervisor, rejectBySupervisor } from "@/app/actions/workflow";
import { inputClasses } from "@/components/form-field";

function formatDate(value: string | null) {
  if (!value) return "—";
  const [y, m, d] = value.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

interface DashboardProps {
  requests: LeaveRequestWithApplicant[];
}

export function SupervisorDashboard({ requests }: DashboardProps) {
  const [active, setActive] = useState(requests);
  const [comments, setComments] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});

  function setComment(id: string, value: string) {
    setComments((prev) => ({ ...prev, [id]: value }));
  }

  async function handleAction(
    id: string,
    action: (id: string, comments: string) => Promise<{ success: boolean; error?: string }>
  ) {
    setLoading(id);
    setErrors((prev) => ({ ...prev, [id]: "" }));
    const result = await action(id, comments[id] ?? "");
    setLoading(null);
    if (!result.success) {
      setErrors((prev) => ({ ...prev, [id]: result.error ?? "Something went wrong." }));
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
      {active.map((req) => (
        <div key={req.id} className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="font-semibold text-slate-900">{req.applicant.name}</p>
              <p className="text-sm text-slate-500">
                {req.applicant.rank} · {req.applicant.posting_branch}
              </p>
            </div>
            <span className="shrink-0 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-medium text-amber-800">
              Pending Supervisor
            </span>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-x-6 gap-y-1.5 text-sm text-slate-700">
            <span><span className="font-medium">Period:</span> {formatDate(req.date_departure)} → {formatDate(req.date_return)}</span>
            <span><span className="font-medium">Days requested:</span> {req.days_required}</span>
            <span><span className="font-medium">Balance at time:</span> {req.balance_of_leave} days</span>
            <span><span className="font-medium">Submitted:</span> {formatDate(req.date_submitted.split("T")[0])}</span>
            <span className="col-span-2"><span className="font-medium">Leave address:</span> {req.leave_address}</span>
            <span><span className="font-medium">Cell phone:</span> {req.cell_phone}</span>
            {req.phone_no && <span><span className="font-medium">Phone:</span> {req.phone_no}</span>}
          </div>

          <div className="mt-4">
            <label className="text-sm font-medium text-slate-700" htmlFor={`comment-${req.id}`}>
              Comments / Remarks
            </label>
            <textarea
              id={`comment-${req.id}`}
              rows={2}
              className={`mt-1.5 ${inputClasses}`}
              placeholder="Optional"
              value={comments[req.id] ?? ""}
              onChange={(e) => setComment(req.id, e.target.value)}
            />
          </div>

          {errors[req.id] && (
            <p className="mt-2 text-sm text-red-600">{errors[req.id]}</p>
          )}

          <div className="mt-4 flex justify-end gap-3">
            <button
              disabled={loading === req.id}
              onClick={() => handleAction(req.id, rejectBySupervisor)}
              className="rounded-md border border-red-300 bg-white px-4 py-2 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
            >
              {loading === req.id ? "…" : "Reject"}
            </button>
            <button
              disabled={loading === req.id}
              onClick={() => handleAction(req.id, approveBySupervisor)}
              className="rounded-md bg-brand-green px-4 py-2 text-sm font-semibold text-white hover:bg-brand-green/90 disabled:opacity-50"
            >
              {loading === req.id ? "…" : "Approve — Forward to Branch Head"}
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}
