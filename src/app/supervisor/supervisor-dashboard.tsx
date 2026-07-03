"use client";

import { useState } from "react";
import type { LeaveRequestWithApplicant } from "@/types/database";
import type { StaffOption } from "@/lib/data/staff";
import { approveBySupervisor, rejectBySupervisor } from "@/app/actions/workflow";
import { inputClasses } from "@/components/form-field";

function formatDate(value: string | null) {
  if (!value) return "—";
  const [y, m, d] = value.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

interface DashboardProps {
  requests: LeaveRequestWithApplicant[];
  approvingAuthorities: StaffOption[];
  currentSupervisorId: string;
}

export function SupervisorDashboard({
  requests,
  approvingAuthorities,
  currentSupervisorId,
}: DashboardProps) {
  const [active, setActive] = useState(requests);
  const [comments, setComments] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});

  // Per-request authority selection. Pre-set if there is exactly one option.
  const [selectedAuthorities, setSelectedAuthorities] = useState<Record<string, string>>(() => {
    if (approvingAuthorities.length === 1) {
      return Object.fromEntries(requests.map((r) => [r.id, approvingAuthorities[0].id]));
    }
    return {};
  });

  // Authorities who are not the current supervisor (safety filter).
  const availableAuthorities = approvingAuthorities.filter((a) => a.id !== currentSupervisorId);

  function setComment(id: string, value: string) {
    setComments((prev) => ({ ...prev, [id]: value }));
  }

  function setAuthority(id: string, authorityId: string) {
    setSelectedAuthorities((prev) => ({ ...prev, [id]: authorityId }));
  }

  async function handleApprove(id: string) {
    const authorityId = selectedAuthorities[id];
    if (!authorityId) {
      setErrors((prev) => ({ ...prev, [id]: "Please select an Approving Authority before approving." }));
      return;
    }
    setLoading(id);
    setErrors((prev) => ({ ...prev, [id]: "" }));
    const result = await approveBySupervisor(id, comments[id] ?? "", authorityId);
    setLoading(null);
    if (!result.success) {
      setErrors((prev) => ({ ...prev, [id]: result.error ?? "Something went wrong." }));
    } else {
      setActive((prev) => prev.filter((r) => r.id !== id));
    }
  }

  async function handleReject(id: string) {
    setLoading(id);
    setErrors((prev) => ({ ...prev, [id]: "" }));
    const result = await rejectBySupervisor(id, comments[id] ?? "");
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

  const noAuthoritiesAvailable = availableAuthorities.length === 0;

  return (
    <div className="flex flex-col gap-5">
      {noAuthoritiesAvailable && (
        <div className="rounded-md border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          <span className="font-semibold">No Approving Authority available.</span> There are no
          AAG/DAG staff in the system to forward approved requests to. Please ask your administrator
          to add an Approving Authority before you can approve requests.
        </div>
      )}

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
            <span>
              <span className="font-medium">Period:</span>{" "}
              {formatDate(req.date_departure)} → {formatDate(req.date_return)}
            </span>
            <span>
              <span className="font-medium">Days requested:</span> {req.days_required}
            </span>
            <span>
              <span className="font-medium">Balance at time:</span> {req.balance_of_leave} days
            </span>
            <span>
              <span className="font-medium">Submitted:</span>{" "}
              {formatDate(req.date_submitted.split("T")[0])}
            </span>
            <span className="col-span-2">
              <span className="font-medium">Leave address:</span> {req.leave_address}
            </span>
            <span>
              <span className="font-medium">Cell phone:</span> {req.cell_phone}
            </span>
            {req.phone_no && (
              <span>
                <span className="font-medium">Phone:</span> {req.phone_no}
              </span>
            )}
          </div>

          {/* Approving Authority selection */}
          {!noAuthoritiesAvailable && (
            <div className="mt-4">
              {availableAuthorities.length === 1 ? (
                <p className="text-sm text-slate-600">
                  <span className="font-medium">Approving Authority:</span>{" "}
                  {availableAuthorities[0].name}{" "}
                  <span className="text-slate-400">({availableAuthorities[0].rank})</span>
                  <span className="ml-2 text-xs text-slate-400">
                    Auto-assigned — only one available
                  </span>
                </p>
              ) : (
                <div className="flex flex-col gap-1.5">
                  <label
                    className="text-sm font-medium text-slate-700"
                    htmlFor={`authority-${req.id}`}
                  >
                    Approving Authority <span className="text-red-500">*</span>
                  </label>
                  <select
                    id={`authority-${req.id}`}
                    className={inputClasses}
                    value={selectedAuthorities[req.id] ?? ""}
                    onChange={(e) => setAuthority(req.id, e.target.value)}
                  >
                    <option value="" disabled>
                      — Select an Approving Authority —
                    </option>
                    {availableAuthorities.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name} ({a.rank})
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          )}

          <div className="mt-4">
            <label
              className="text-sm font-medium text-slate-700"
              htmlFor={`comment-${req.id}`}
            >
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
              onClick={() => handleReject(req.id)}
              className="rounded-md border border-red-300 bg-white px-4 py-2 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
            >
              {loading === req.id ? "…" : "Reject"}
            </button>
            <button
              disabled={
                loading === req.id ||
                noAuthoritiesAvailable ||
                !selectedAuthorities[req.id]
              }
              onClick={() => handleApprove(req.id)}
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
