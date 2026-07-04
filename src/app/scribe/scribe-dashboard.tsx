"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import type { LeaveRequestRow } from "@/types/database";
import type { StaffBasic, StaffOption } from "@/lib/data/staff";
import type { ApprovalStatus } from "@/types/database";
import { inputClasses } from "@/components/form-field";
import { addWorkingDays, isWorkingDay } from "@/lib/working-days";
import { submitManualEntry } from "@/app/actions/scribe";

// ── Helpers ───────────────────────────────────────────────────────────────────

function formatDate(value: string | null): string {
  if (!value) return "—";
  const d = value.includes("T") ? value.split("T")[0] : value;
  const [y, m, day] = d.split("-").map(Number);
  return new Date(y, m - 1, day).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

function today(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

// ── Status badge (reused from my-requests) ────────────────────────────────────
const statusConfig: Record<string, { label: string; style: string }> = {
  pending_supervisor: { label: "Pending Supervisor", style: "bg-amber-100 text-amber-800" },
  pending_branch_head: { label: "Pending Branch Head", style: "bg-sky-100 text-sky-800" },
  approved: { label: "Approved", style: "bg-green-100 text-green-800" },
  rejected: { label: "Rejected", style: "bg-red-100 text-red-700" },
  pending: { label: "Pending", style: "bg-amber-100 text-amber-800" },
};

function StatusBadge({ status }: { status: string }) {
  const cfg = statusConfig[status] ?? { label: status, style: "bg-slate-100 text-slate-700" };
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${cfg.style}`}>
      {cfg.label}
    </span>
  );
}

// ── My Requests tab ───────────────────────────────────────────────────────────
function MyRequestsTab({ requests }: { requests: LeaveRequestRow[] }) {
  if (requests.length === 0) {
    return (
      <div className="rounded-lg border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 shadow-sm">
        No leave requests yet.{" "}
        <Link href="/new-request" className="font-medium text-slate-700 underline">
          Submit your first request.
        </Link>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-4">
      {requests.map((req) => (
        <div key={req.id} className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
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
                {req.entry_method === "manual" && (
                  <span className="ml-2 rounded-full bg-purple-100 px-1.5 py-0.5 text-[10px] font-semibold text-purple-700">manual</span>
                )}
              </p>
            </div>
            <StatusBadge status={req.status} />
          </div>
          <div className="mt-3 grid grid-cols-2 gap-x-6 gap-y-1 text-xs text-slate-500">
            <span>Submitted: {formatDate(req.date_submitted)}</span>
            <span>Balance at time: {req.balance_of_leave} days</span>
          </div>
          {req.status === "approved" && (
            <div className="mt-3 flex justify-end">
              <Link href={`/print/${req.id}`} className="text-xs font-medium text-slate-500 hover:text-slate-900 underline">
                Print Form
              </Link>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

// ── Manual Entry form state ───────────────────────────────────────────────────
interface ManualFormState {
  staffId: string;
  previousYearApproved: string;
  currentYearEntitlement: string;
  daysAlreadyTaken: string;
  daysRequired: string;
  dateDeparture: string;
  dateReturn: string;
  leaveAddress: string;
  phoneNo: string;
  cellPhone: string;
  supervisorId: string;
  supervisorStatus: ApprovalStatus;
  supervisorComments: string;
  supervisorDate: string;
  recommendationDays: string;
  branchHeadId: string;
  branchHeadStatus: ApprovalStatus;
  branchHeadComments: string;
  branchHeadDate: string;
  daysApproved: string;
  leaveAdvanceAmount: string;
}

const emptyForm: ManualFormState = {
  staffId: "",
  previousYearApproved: "0",
  currentYearEntitlement: "30",
  daysAlreadyTaken: "0",
  daysRequired: "",
  dateDeparture: "",
  dateReturn: "",
  leaveAddress: "",
  phoneNo: "",
  cellPhone: "",
  supervisorId: "",
  supervisorStatus: "pending",
  supervisorComments: "",
  supervisorDate: "",
  recommendationDays: "",
  branchHeadId: "",
  branchHeadStatus: "pending",
  branchHeadComments: "",
  branchHeadDate: "",
  daysApproved: "",
  leaveAdvanceAmount: "",
};

// ── Manual Entry tab ──────────────────────────────────────────────────────────
interface ManualEntryTabProps {
  allStaff: StaffBasic[];
  supervisors: StaffOption[];
  approvingAuthorities: StaffOption[];
  onSuccess: (id: string) => void;
}

function ManualEntryTab({ allStaff, supervisors, approvingAuthorities, onSuccess }: ManualEntryTabProps) {
  const [form, setForm] = useState<ManualFormState>(emptyForm);
  const [staffSearch, setStaffSearch] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const set = useCallback((patch: Partial<ManualFormState>) => {
    setForm((prev) => ({ ...prev, ...patch }));
  }, []);

  // Auto-populate from staff selection
  const selectedStaff = allStaff.find((s) => s.id === form.staffId);
  useEffect(() => {
    if (selectedStaff) {
      set({
        currentYearEntitlement: String(selectedStaff.annual_entitlement ?? 30),
      });
    }
  }, [selectedStaff, set]);

  // Auto-compute date of return when departure + days change
  useEffect(() => {
    const days = Number(form.daysRequired);
    if (!form.dateDeparture || !days || days <= 0) return;
    if (!isWorkingDay(form.dateDeparture)) return;
    set({ dateReturn: addWorkingDays(form.dateDeparture, days) });
  }, [form.dateDeparture, form.daysRequired, set]);

  const totalLeaveDue = (Number(form.previousYearApproved) || 0) + (Number(form.currentYearEntitlement) || 0);
  const balanceOfLeave = Math.max(0, totalLeaveDue - (Number(form.daysAlreadyTaken) || 0));

  const filteredStaff = allStaff.filter((s) =>
    staffSearch === "" ||
    s.name.toLowerCase().includes(staffSearch.toLowerCase()) ||
    s.rank.toLowerCase().includes(staffSearch.toLowerCase())
  );

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!form.staffId) { setError("Please select a staff member."); return; }
    if (!form.daysRequired || !form.dateDeparture || !form.dateReturn) {
      setError("Days required, date of departure, and date of return are all required.");
      return;
    }
    if (!form.leaveAddress) { setError("Leave address is required."); return; }

    setLoading(true);
    const result = await submitManualEntry({
      staffId: form.staffId,
      previousYearApproved: Number(form.previousYearApproved) || 0,
      currentYearEntitlement: Number(form.currentYearEntitlement) || 0,
      daysAlreadyTaken: Number(form.daysAlreadyTaken) || 0,
      daysRequired: Number(form.daysRequired),
      dateDeparture: form.dateDeparture,
      dateReturn: form.dateReturn,
      leaveAddress: form.leaveAddress,
      phoneNo: form.phoneNo,
      cellPhone: form.cellPhone,
      selectedSupervisorId: form.supervisorId || null,
      supervisorApprovalStatus: form.supervisorStatus,
      supervisorComments: form.supervisorComments,
      supervisorApprovedDate: form.supervisorDate,
      recommendationDays: form.recommendationDays ? Number(form.recommendationDays) : null,
      selectedApprovingAuthorityId: form.branchHeadId || null,
      branchHeadApprovalStatus: form.branchHeadStatus,
      branchHeadComments: form.branchHeadComments,
      branchHeadApprovedDate: form.branchHeadDate,
      daysApproved: form.daysApproved ? Number(form.daysApproved) : null,
      leaveAdvanceAmount: form.leaveAdvanceAmount ? Number(form.leaveAdvanceAmount) : null,
    });
    setLoading(false);
    if (!result.success) {
      setError(result.error ?? "Something went wrong.");
    } else {
      setForm(emptyForm);
      setStaffSearch("");
      onSuccess(result.id);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-6">
      {/* ── Staff Selection ── */}
      <div className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
        <h3 className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-500">Applicant</h3>
        <div className="flex flex-col gap-3">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1" htmlFor="staff-search">
              Search Staff <span className="text-red-500">*</span>
            </label>
            <input
              id="staff-search"
              type="search"
              className={inputClasses}
              placeholder="Type name or rank…"
              value={staffSearch}
              onChange={(e) => setStaffSearch(e.target.value)}
            />
          </div>
          {staffSearch && (
            <div className="max-h-48 overflow-y-auto rounded-md border border-slate-200 bg-white shadow-sm">
              {filteredStaff.length === 0 ? (
                <p className="px-4 py-3 text-sm text-slate-400">No staff found.</p>
              ) : (
                filteredStaff.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => { set({ staffId: s.id }); setStaffSearch(""); }}
                    className={`w-full px-4 py-2 text-left text-sm hover:bg-brand-light transition-colors ${form.staffId === s.id ? "bg-brand-light font-semibold" : ""}`}
                  >
                    {s.name}{" "}
                    <span className="text-slate-500">· {s.rank} · {s.posting_branch}</span>
                  </button>
                ))
              )}
            </div>
          )}
          {selectedStaff && (
            <div className="rounded-md border border-green-200 bg-green-50 px-4 py-2 text-sm text-green-800">
              <span className="font-semibold">{selectedStaff.name}</span>{" "}
              · {selectedStaff.rank} · {selectedStaff.posting_branch}
              <button type="button" className="ml-3 text-xs text-green-600 underline" onClick={() => set({ staffId: "" })}>
                Change
              </button>
            </div>
          )}
        </div>
      </div>

      {/* ── Section 4: Leave Entitlement ── */}
      <div className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
        <h3 className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-500">4. Leave Entitlement</h3>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1" htmlFor="prevYear">
              a) Previous Year (days)
            </label>
            <input id="prevYear" type="number" min={0} className={inputClasses} value={form.previousYearApproved}
              onChange={(e) => set({ previousYearApproved: e.target.value })} />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1" htmlFor="currYear">
              b) Current Year (days)
            </label>
            <input id="currYear" type="number" min={0} className={inputClasses} value={form.currentYearEntitlement}
              onChange={(e) => set({ currentYearEntitlement: e.target.value })} />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">c) Total Leave Due</label>
            <div className={`${inputClasses} bg-slate-50 text-slate-600`}>{totalLeaveDue} days</div>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1" htmlFor="daysTaken">
              d) Days Already Taken
            </label>
            <input id="daysTaken" type="number" min={0} className={inputClasses} value={form.daysAlreadyTaken}
              onChange={(e) => set({ daysAlreadyTaken: e.target.value })} />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">e) Balance of Leave</label>
            <div className={`${inputClasses} bg-slate-50 text-slate-600`}>{balanceOfLeave} days</div>
          </div>
        </div>
      </div>

      {/* ── Section 5: Leave Period ── */}
      <div className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
        <h3 className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-500">5. Leave Period</h3>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1" htmlFor="daysReq">
              Days Required <span className="text-red-500">*</span>
            </label>
            <input id="daysReq" type="number" min={1} required className={inputClasses} value={form.daysRequired}
              onChange={(e) => set({ daysRequired: e.target.value })} />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1" htmlFor="departure">
              Date of Departure <span className="text-red-500">*</span>
            </label>
            <input id="departure" type="date" required className={inputClasses} value={form.dateDeparture}
              onChange={(e) => set({ dateDeparture: e.target.value })} />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1" htmlFor="returnDate">
              Date of Return <span className="text-red-500">*</span>
            </label>
            <input id="returnDate" type="date" required className={inputClasses} value={form.dateReturn}
              onChange={(e) => set({ dateReturn: e.target.value })} />
            {form.dateReturn && form.dateDeparture && (
              <p className="mt-1 text-xs text-slate-400">Auto-calculated from departure + days</p>
            )}
          </div>
        </div>
      </div>

      {/* ── Sections 6–7: Address + Phone ── */}
      <div className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
        <h3 className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-500">6–7. Contact & Address</h3>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="block text-sm font-medium text-slate-700 mb-1" htmlFor="leaveAddr">
              Leave Address <span className="text-red-500">*</span>
            </label>
            <input id="leaveAddr" type="text" required className={inputClasses} value={form.leaveAddress}
              onChange={(e) => set({ leaveAddress: e.target.value })} />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1" htmlFor="phoneNo">Phone No.</label>
            <input id="phoneNo" type="text" className={inputClasses} value={form.phoneNo}
              onChange={(e) => set({ phoneNo: e.target.value })} />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1" htmlFor="cellPhone">Cell Phone</label>
            <input id="cellPhone" type="text" className={inputClasses} value={form.cellPhone}
              onChange={(e) => set({ cellPhone: e.target.value })} />
          </div>
        </div>
      </div>

      {/* ── Section 9: Supervisor ── */}
      <div className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
        <h3 className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-500">9. Immediate Supervisor</h3>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1" htmlFor="supvId">Supervisor</label>
            <select id="supvId" className={inputClasses} value={form.supervisorId}
              onChange={(e) => set({ supervisorId: e.target.value })}>
              <option value="">— None / Not in system —</option>
              {supervisors.map((s) => (
                <option key={s.id} value={s.id}>{s.name} ({s.rank})</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1" htmlFor="supvStatus">
              Recommendation Status
            </label>
            <select id="supvStatus" className={inputClasses} value={form.supervisorStatus}
              onChange={(e) => set({ supervisorStatus: e.target.value as ApprovalStatus })}>
              <option value="pending">Pending</option>
              <option value="approved">Recommended</option>
              <option value="rejected">Not Recommended</option>
            </select>
          </div>

          {form.supervisorStatus !== "pending" && (
            <>
              {form.supervisorStatus === "approved" && (
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1" htmlFor="recDays">
                    Recommendation (days)
                  </label>
                  <input id="recDays" type="number" min={1} className={inputClasses} value={form.recommendationDays}
                    onChange={(e) => set({ recommendationDays: e.target.value })} />
                </div>
              )}
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1" htmlFor="supvDate">Date</label>
                <input id="supvDate" type="date" className={inputClasses} value={form.supervisorDate}
                  onChange={(e) => set({ supervisorDate: e.target.value })} />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-sm font-medium text-slate-700 mb-1" htmlFor="supvComments">
                  Comments / Remarks
                </label>
                <input id="supvComments" type="text" className={inputClasses} value={form.supervisorComments}
                  onChange={(e) => set({ supervisorComments: e.target.value })} />
              </div>
            </>
          )}
        </div>
      </div>

      {/* ── Section 10: Branch Head (only if supervisor approved) ── */}
      {form.supervisorStatus === "approved" && (
        <div className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
          <h3 className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-500">
            10. Approving Authority
          </h3>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1" htmlFor="bhId">Approving Authority</label>
              <select id="bhId" className={inputClasses} value={form.branchHeadId}
                onChange={(e) => set({ branchHeadId: e.target.value })}>
                <option value="">— None / Not in system —</option>
                {approvingAuthorities.map((s) => (
                  <option key={s.id} value={s.id}>{s.name} ({s.rank})</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1" htmlFor="bhStatus">Decision</label>
              <select id="bhStatus" className={inputClasses} value={form.branchHeadStatus}
                onChange={(e) => set({ branchHeadStatus: e.target.value as ApprovalStatus })}>
                <option value="pending">Pending</option>
                <option value="approved">Approved</option>
                <option value="rejected">Not Approved</option>
              </select>
            </div>

            {form.branchHeadStatus !== "pending" && (
              <>
                {form.branchHeadStatus === "approved" && (
                  <>
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-1" htmlFor="daysApproved">
                        Days Approved <span className="text-red-500">*</span>
                      </label>
                      <input id="daysApproved" type="number" min={1} className={inputClasses} value={form.daysApproved}
                        onChange={(e) => set({ daysApproved: e.target.value })} />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-1" htmlFor="leaveAdv">
                        Leave Advance (days){" "}
                        <span className="text-xs font-normal text-slate-400">(optional)</span>
                      </label>
                      <input id="leaveAdv" type="number" min={0} className={inputClasses} placeholder="Leave blank if none"
                        value={form.leaveAdvanceAmount} onChange={(e) => set({ leaveAdvanceAmount: e.target.value })} />
                    </div>
                  </>
                )}
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1" htmlFor="bhDate">Date</label>
                  <input id="bhDate" type="date" className={inputClasses} value={form.branchHeadDate}
                    onChange={(e) => set({ branchHeadDate: e.target.value })} />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-sm font-medium text-slate-700 mb-1" htmlFor="bhComments">
                    Comments / Remarks
                  </label>
                  <input id="bhComments" type="text" className={inputClasses} value={form.branchHeadComments}
                    onChange={(e) => set({ branchHeadComments: e.target.value })} />
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {error && (
        <p className="rounded-md border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>
      )}

      <div className="flex justify-end gap-3">
        <button type="button" onClick={() => { setForm(emptyForm); setStaffSearch(""); setError(null); }}
          className="rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-brand-light">
          Reset
        </button>
        <button type="submit" disabled={loading}
          className="rounded-md bg-brand-dark px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-mid disabled:opacity-60">
          {loading ? "Saving…" : "Save Manual Entry"}
        </button>
      </div>
    </form>
  );
}

// ── Main ScribeDashboard ──────────────────────────────────────────────────────
interface ScribeDashboardProps {
  myRequests: LeaveRequestRow[];
  allStaff: StaffBasic[];
  supervisors: StaffOption[];
  approvingAuthorities: StaffOption[];
  myStaffId: string;
}

export function ScribeDashboard({
  myRequests, allStaff, supervisors, approvingAuthorities,
}: ScribeDashboardProps) {
  const router = useRouter();
  const params = useSearchParams();
  const initialTab = params.get("tab") === "manual" ? "manual" : "my-requests";
  const [activeTab, setActiveTab] = useState<"my-requests" | "manual">(initialTab);
  const [successId, setSuccessId] = useState<string | null>(null);

  function handleSuccess(id: string) {
    setSuccessId(id);
    setActiveTab("my-requests");
    router.refresh();
    setTimeout(() => setSuccessId(null), 5000);
  }

  return (
    <div className="flex flex-col gap-6">
      {/* Tab Bar */}
      <div className="flex gap-1 rounded-lg border border-slate-200 bg-white p-1 shadow-sm w-fit">
        {([
          { id: "my-requests", label: "My Requests" },
          { id: "manual", label: "Manual Entry" },
        ] as const).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`rounded-md px-4 py-2 text-sm font-medium transition-colors ${
              activeTab === tab.id
                ? "bg-brand-dark text-white"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {successId && (
        <div className="rounded-lg border border-green-300 bg-green-50 px-4 py-3 text-sm text-green-800 flex items-center justify-between">
          <span>Manual entry saved.{" "}
            <Link href={`/print/${successId}`} className="font-semibold underline">Print form →</Link>
          </span>
          <button type="button" onClick={() => setSuccessId(null)} className="text-green-600 hover:text-green-800">✕</button>
        </div>
      )}

      {activeTab === "my-requests" && <MyRequestsTab requests={myRequests} />}
      {activeTab === "manual" && (
        <ManualEntryTab
          allStaff={allStaff}
          supervisors={supervisors}
          approvingAuthorities={approvingAuthorities}
          onSuccess={handleSuccess}
        />
      )}
    </div>
  );
}
