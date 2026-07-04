"use client";

import { useState, useMemo, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import type { LeaveRequestWithApplicant, StaffWithBalance, PreviousLeave } from "@/types/database";
import type { BranchHeadStats, AllRequestSummary } from "@/lib/data/branch-head";
import { approveByBranchHead, rejectByBranchHead } from "@/app/actions/workflow";
import { inputClasses } from "@/components/form-field";
import { getSupabaseBrowser } from "@/lib/supabase/browser-client";

const PAGE_SIZE = 10;

function formatDate(value: string | null | undefined) {
  if (!value) return "—";
  const d = value.includes("T") ? value.split("T")[0] : value;
  const [y, m, day] = d.split("-").map(Number);
  return new Date(y, m - 1, day).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

function formatShort(value: string | null) {
  if (!value) return "—";
  const [y, m, d] = value.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-GB", { day: "2-digit", month: "short" });
}

// ── Pagination ────────────────────────────────────────────────────────────────
function Pagination({ page, total, onChange }: { page: number; total: number; onChange: (p: number) => void }) {
  if (total <= 1) return null;
  return (
    <div className="flex items-center justify-end gap-2 border-t border-slate-100 px-4 py-2 text-sm text-slate-600">
      <button disabled={page <= 1} onClick={() => onChange(page - 1)} className="rounded px-2 py-1 hover:bg-slate-100 disabled:opacity-40">‹</button>
      <span className="text-xs">Page {page} of {total}</span>
      <button disabled={page >= total} onClick={() => onChange(page + 1)} className="rounded px-2 py-1 hover:bg-slate-100 disabled:opacity-40">›</button>
    </div>
  );
}

// ── Stat card (clickable) ─────────────────────────────────────────────────────
function StatCard({
  label, value, accent, active, onClick,
}: {
  label: string; value: number; accent?: string; active?: boolean; onClick?: () => void;
}) {
  const base = "w-full text-left rounded-lg border p-4 shadow-sm transition-all focus:outline-none focus:ring-2 focus:ring-brand-green";
  const style = active
    ? "border-brand-green bg-brand-light ring-1 ring-brand-green"
    : onClick
    ? "border-slate-200 bg-white hover:border-brand-green/60 cursor-pointer"
    : "border-slate-200 bg-white cursor-default";
  return (
    <button type="button" onClick={onClick} className={`${base} ${style}`}>
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p>
      <p className={`mt-1.5 text-2xl font-bold ${accent ?? "text-slate-900"}`}>{value}</p>
      {onClick && <p className="mt-1 text-[10px] text-slate-400">{active ? "Click to clear filter" : "Click to filter"}</p>}
    </button>
  );
}

// ── Sortable column header ────────────────────────────────────────────────────
type SortCol = "name" | "submitted" | "days" | "departure";

function SortHeader({
  label, col, sortCol, sortDir, onSort,
}: {
  label: string; col: SortCol; sortCol: SortCol; sortDir: "asc" | "desc"; onSort: (col: SortCol) => void;
}) {
  const active = col === sortCol;
  return (
    <th className="px-4 py-3 text-left">
      <button
        type="button"
        onClick={() => onSort(col)}
        className="flex items-center gap-1 text-xs font-semibold uppercase tracking-wide text-slate-500 hover:text-slate-800"
      >
        {label}
        <span className={`text-[10px] ${active ? "text-brand-green" : "text-slate-300"}`}>
          {active && sortDir === "desc" ? "▼" : "▲"}
        </span>
      </button>
    </th>
  );
}

// ── Status badge ──────────────────────────────────────────────────────────────
const STATUS_STYLE: Record<string, string> = {
  pending_supervisor: "bg-amber-100 text-amber-800",
  pending_branch_head: "bg-sky-100 text-sky-800",
  approved: "bg-green-100 text-green-800",
  rejected: "bg-red-100 text-red-700",
};
const STATUS_LABEL: Record<string, string> = {
  pending_supervisor: "Pending Supervisor",
  pending_branch_head: "Pending Branch Head",
  approved: "Approved",
  rejected: "Rejected",
};

function StatusBadge({ status }: { status: string }) {
  return (
    <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_STYLE[status] ?? "bg-slate-100 text-slate-600"}`}>
      {STATUS_LABEL[status] ?? status}
    </span>
  );
}

// ── Leave history panel ───────────────────────────────────────────────────────
function LeaveHistoryPanel({
  annualEntitlement, previousLeave, balanceAtRequest, recommendationDays,
}: {
  annualEntitlement: number;
  previousLeave: PreviousLeave[];
  balanceAtRequest: number;
  recommendationDays: number | null;
}) {
  const taken = previousLeave.reduce((s, r) => s + (r.days_approved ?? r.days_required ?? 0), 0);
  const pct = annualEntitlement > 0 ? Math.min(100, Math.round((taken / annualEntitlement) * 100)) : 0;
  const barColor = pct >= 95 ? "bg-red-400" : pct >= 70 ? "bg-amber-400" : "bg-brand-green";

  return (
    <div className="mt-4 rounded-lg border border-slate-200 bg-brand-light p-4">
      <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-500">Staff Leave History</p>
      <div className="flex items-center gap-3 mb-1">
        <div className="flex-1 h-3 overflow-hidden rounded-full bg-slate-200">
          <div className={`h-full rounded-full ${barColor}`} style={{ width: `${pct}%` }} />
        </div>
        <span className="text-xs text-slate-600 whitespace-nowrap">{taken} / {annualEntitlement} days</span>
      </div>
      <div className="flex justify-between text-xs text-slate-500 mb-3">
        <span>{taken} taken this year</span>
        <span>{balanceAtRequest} balance at time of request</span>
      </div>
      {recommendationDays != null && (
        <p className="mb-3 text-xs font-medium text-slate-700 rounded border border-slate-200 bg-white px-2 py-1">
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

// ── Monthly chart (with tooltip on hover) ─────────────────────────────────────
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
            <div className="group relative flex-1 h-5 bg-slate-100 rounded overflow-hidden">
              <div
                className="h-full bg-brand-green rounded"
                style={{ width: `${max > 0 ? (d.count / max) * 100 : 0}%` }}
              />
              <span className="pointer-events-none absolute inset-0 flex items-center justify-center text-[10px] font-semibold text-transparent group-hover:text-white transition-colors">
                {d.count}
              </span>
            </div>
            <span className="w-6 text-right text-xs font-medium text-slate-700">{d.count}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

// ── Org balance table (paginated) ─────────────────────────────────────────────
function OrgBalanceTable({ staff }: { staff: StaffWithBalance[] }) {
  const [page, setPage] = useState(1);
  const total = Math.ceil(staff.length / PAGE_SIZE);
  const paged = staff.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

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
          {paged.map((s) => {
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
      <Pagination page={page} total={total} onChange={setPage} />
    </div>
  );
}

// ── Request modal (branch head) ───────────────────────────────────────────────
interface CardState {
  comments: string;
  daysApproved: string;
  leaveAdvance: string;
  loading: boolean;
  error: string;
}

interface RequestModalProps {
  req: LeaveRequestWithApplicant;
  branchHeadName: string;
  state: CardState;
  onStateChange: (patch: Partial<CardState>) => void;
  onApprove: () => void;
  onReject: () => void;
  onClose: () => void;
}

function RequestModal({ req, branchHeadName, state, onStateChange, onApprove, onReject, onClose }: RequestModalProps) {
  // Feature 3: BH days approved ≤ recommendation_days (or days_required if no rec)
  const maxDays = req.recommendation_days ?? req.days_required;
  const daysVal = Number(state.daysApproved);
  const daysExceed = daysVal > 0 && daysVal > maxDays;
  const daysValid = daysVal > 0 && !daysExceed;
  const canApprove = daysValid;

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-4 pt-10">
      <div className="relative mb-10 w-full max-w-2xl rounded-xl border border-slate-200 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div>
            <p className="font-semibold text-slate-900">{req.applicant.name}</p>
            <p className="text-sm text-slate-500">{req.applicant.rank} · {req.applicant.posting_branch}</p>
          </div>
          <button
            onClick={onClose}
            className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            aria-label="Close"
          >
            ✕
          </button>
        </div>

        <div className="p-6">
          {/* Request details */}
          <div className="grid grid-cols-2 gap-x-6 gap-y-1.5 text-sm text-slate-700">
            <span><span className="font-medium">Period:</span> {formatDate(req.date_departure)} → {formatDate(req.date_return)}</span>
            <span><span className="font-medium">Days requested:</span> {req.days_required}</span>
            <span><span className="font-medium">Balance at time:</span> {req.balance_of_leave} days</span>
            <span><span className="font-medium">Submitted:</span> {formatDate(req.date_submitted)}</span>
            <span className="col-span-2"><span className="font-medium">Leave address:</span> {req.leave_address}</span>
            {req.phone_no && <span><span className="font-medium">Phone:</span> {req.phone_no}</span>}
            {req.cell_phone && <span><span className="font-medium">Cell:</span> {req.cell_phone}</span>}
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

          {/* Approval fields */}
          <div className="mt-4 grid grid-cols-2 gap-4">
            <div className="flex flex-col gap-1.5">
              {/* Feature 3: max = recommendation_days ?? days_required */}
              <label className="text-sm font-medium text-slate-700" htmlFor={`modal-days-${req.id}`}>
                Days Approved <span className="text-red-500">*</span>
                <span className="ml-2 text-xs font-normal text-slate-400">max {maxDays}</span>
              </label>
              <input
                id={`modal-days-${req.id}`}
                type="number"
                min={1}
                max={maxDays}
                step={1}
                className={inputClasses}
                value={state.daysApproved}
                onChange={(e) => onStateChange({ daysApproved: e.target.value })}
              />
              {daysExceed && (
                <p className="text-xs font-medium text-red-600">
                  Cannot exceed {req.recommendation_days != null
                    ? `supervisor's recommendation (${maxDays} days)`
                    : `days requested (${maxDays})`}.
                </p>
              )}
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-sm font-medium text-slate-700" htmlFor={`modal-advance-${req.id}`}>
                Amount of Leave Advance (days){" "}
                <span className="text-xs font-normal text-slate-400">(optional)</span>
              </label>
              <input
                id={`modal-advance-${req.id}`}
                type="number"
                min={0}
                step={1}
                className={inputClasses}
                placeholder="Leave blank if none"
                value={state.leaveAdvance}
                onChange={(e) => onStateChange({ leaveAdvance: e.target.value })}
              />
            </div>
          </div>

          {/* Branch head signature preview */}
          <div className="mt-4 rounded-md border border-slate-200 bg-slate-50 px-4 py-3">
            <p className="text-xs text-slate-500 mb-1">Your signature</p>
            <p className="font-cursive text-2xl text-slate-800 leading-none">{branchHeadName}</p>
          </div>

          <div className="mt-4 flex flex-col gap-1.5">
            <label className="text-sm font-medium text-slate-700" htmlFor={`modal-comment-bh-${req.id}`}>
              Comments / Remarks
            </label>
            <textarea
              id={`modal-comment-bh-${req.id}`}
              rows={2}
              className={inputClasses}
              placeholder="Optional"
              value={state.comments}
              onChange={(e) => onStateChange({ comments: e.target.value })}
            />
          </div>

          {state.error && <p className="mt-2 text-sm text-red-600">{state.error}</p>}

          <div className="mt-5 flex justify-end gap-3 border-t border-slate-100 pt-4">
            <button
              onClick={onClose}
              className="rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              disabled={state.loading}
              onClick={onReject}
              className="rounded-md border border-red-300 bg-white px-4 py-2 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
            >
              {state.loading ? "…" : "Reject"}
            </button>
            <button
              disabled={state.loading || !canApprove}
              onClick={onApprove}
              className="rounded-md bg-brand-green px-4 py-2 text-sm font-semibold text-white hover:bg-brand-green/90 disabled:opacity-50"
            >
              {state.loading ? "…" : "Approve"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ── Main dashboard ────────────────────────────────────────────────────────────
interface DashboardProps {
  requests: LeaveRequestWithApplicant[];
  allRequests: AllRequestSummary[];
  stats: BranchHeadStats;
  orgStaff: StaffWithBalance[];
  branchHeadName: string;
  branchHeadId: string;
}

export function BranchHeadDashboard({ requests, allRequests, stats, orgStaff, branchHeadName, branchHeadId }: DashboardProps) {
  const router = useRouter();

  const [activePending, setActivePending] = useState(requests);
  const [openReqId, setOpenReqId] = useState<string | null>(null);
  const [viewedIds, setViewedIds] = useState<Set<string>>(new Set());
  const [toast, setToast] = useState<string | null>(null);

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

  const seenIds = useRef(new Set(requests.map((r) => r.id)));

  useEffect(() => {
    const newItems = requests.filter((r) => !seenIds.current.has(r.id));
    if (newItems.length === 0) return;
    newItems.forEach((r) => seenIds.current.add(r.id));
    setActivePending((prev) => [...newItems, ...prev]);
    setStates((prev) => ({
      ...prev,
      ...Object.fromEntries(
        newItems.map((r) => [r.id, { comments: "", daysApproved: String(r.recommendation_days ?? r.days_required), leaveAdvance: "", loading: false, error: "" }])
      ),
    }));
    const msg = `${newItems.length} new request${newItems.length > 1 ? "s" : ""} forwarded to you.`;
    setToast(msg);
    const t = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(t);
  }, [requests]);

  useEffect(() => {
    const supabase = getSupabaseBrowser();
    const channel = supabase
      .channel("bh-queue")
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "leave_requests", filter: `selected_approving_authority_id=eq.${branchHeadId}` }, () => {
        router.refresh();
      })
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "leave_requests" }, () => {
        router.refresh();
      })
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [branchHeadId, router]);

  // History table filters / sort / pagination
  const [statusFilter, setStatusFilter] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [sortCol, setSortCol] = useState<SortCol>("submitted");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [histPage, setHistPage] = useState(1);

  function updateState(id: string, patch: Partial<CardState>) {
    setStates((prev) => ({ ...prev, [id]: { ...prev[id], ...patch } }));
  }

  function openModal(id: string) {
    setOpenReqId(id);
    setViewedIds((prev) => new Set([...prev, id]));
  }

  async function handleApprove(id: string) {
    const s = states[id];
    const req = activePending.find((r) => r.id === id);
    const days = Number(s.daysApproved);
    const advance = s.leaveAdvance.trim();
    const maxDays = req ? (req.recommendation_days ?? req.days_required) : Infinity;

    if (!days || days <= 0) { updateState(id, { error: "Enter the number of days approved." }); return; }
    if (days > maxDays) { updateState(id, { error: `Cannot exceed ${maxDays} days.` }); return; }
    updateState(id, { loading: true, error: "" });
    const result = await approveByBranchHead(id, s.comments, days, advance ? Number(advance) : null);
    updateState(id, { loading: false });
    if (!result.success) {
      updateState(id, { error: result.error ?? "Something went wrong." });
    } else {
      setActivePending((prev) => prev.filter((r) => r.id !== id));
      setOpenReqId(null);
    }
  }

  async function handleReject(id: string) {
    updateState(id, { loading: true, error: "" });
    const result = await rejectByBranchHead(id, states[id].comments);
    updateState(id, { loading: false });
    if (!result.success) {
      updateState(id, { error: result.error ?? "Something went wrong." });
    } else {
      setActivePending((prev) => prev.filter((r) => r.id !== id));
      setOpenReqId(null);
    }
  }

  function handleSort(col: SortCol) {
    if (col === sortCol) setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    else { setSortCol(col); setSortDir("asc"); }
    setHistPage(1);
  }

  function handleStatFilter(status: string | null) {
    setStatusFilter((prev) => (prev === status ? null : status));
    setHistPage(1);
  }

  const filteredHistory = useMemo(() => {
    return allRequests
      .filter((r) => !statusFilter || r.status === statusFilter)
      .filter((r) => {
        if (!search) return true;
        const q = search.toLowerCase();
        return (
          r.staffName.toLowerCase().includes(q) ||
          r.staffRank.toLowerCase().includes(q) ||
          r.postingBranch.toLowerCase().includes(q)
        );
      })
      .filter((r) => !dateFrom || r.dateDeparture >= dateFrom)
      .filter((r) => !dateTo || r.dateDeparture <= dateTo)
      .sort((a, b) => {
        let cmp = 0;
        if (sortCol === "name") cmp = a.staffName.localeCompare(b.staffName);
        else if (sortCol === "submitted") cmp = a.dateSubmitted.localeCompare(b.dateSubmitted);
        else if (sortCol === "days") cmp = a.daysRequired - b.daysRequired;
        else if (sortCol === "departure") cmp = a.dateDeparture.localeCompare(b.dateDeparture);
        return sortDir === "asc" ? cmp : -cmp;
      });
  }, [allRequests, statusFilter, search, dateFrom, dateTo, sortCol, sortDir]);

  const histTotalPages = Math.ceil(filteredHistory.length / PAGE_SIZE);
  const pagedHistory = filteredHistory.slice((histPage - 1) * PAGE_SIZE, histPage * PAGE_SIZE);

  const openReq = activePending.find((r) => r.id === openReqId);
  const hasActiveFilters = !!(search || dateFrom || dateTo || statusFilter);

  return (
    <div className="flex flex-col gap-8">

      {/* ── Stats (clickable) ── */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
        <StatCard label={`${new Date().getFullYear()} Requests`} value={stats.totalCurrentYear} />
        <StatCard
          label="All-Time Approved" value={stats.byStatus.approved} accent="text-green-700"
          active={statusFilter === "approved"}
          onClick={() => handleStatFilter("approved")}
        />
        <StatCard
          label="All-Time Rejected" value={stats.byStatus.rejected} accent="text-red-700"
          active={statusFilter === "rejected"}
          onClick={() => handleStatFilter("rejected")}
        />
      </div>

      {/* ── Status filter pills ── */}
      <div className="flex flex-wrap gap-2">
        {[
          { label: "All", value: null },
          { label: "In Your Tray", value: "pending_branch_head" },
          { label: "Approved", value: "approved" },
          { label: "Rejected", value: "rejected" },
        ].map((item) => (
          <button
            key={item.label}
            type="button"
            onClick={() => handleStatFilter(item.value)}
            className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
              statusFilter === item.value
                ? "bg-brand-dark text-white"
                : "border border-slate-200 bg-white text-slate-600 hover:border-brand-green"
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* ── All-requests history table ── */}
      <div>
        <h2 className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-500">
          All Requests {allRequests.length > 0 && `(${filteredHistory.length}${filteredHistory.length !== allRequests.length ? ` of ${allRequests.length}` : ""})`}
        </h2>

        {/* Search + date range filter */}
        <div className="mb-3 flex flex-wrap items-center gap-3">
          <input
            type="search"
            placeholder="Search by name, rank or branch…"
            className="flex-1 min-w-[200px] rounded-md border border-slate-300 px-3 py-2 text-sm shadow-sm focus:border-brand-green focus:outline-none focus:ring-1 focus:ring-brand-green"
            value={search}
            onChange={(e) => { setSearch(e.target.value); setHistPage(1); }}
          />
          <label className="flex items-center gap-1.5 text-xs text-slate-500">
            <span>Departure from</span>
            <input
              type="date"
              className="rounded-md border border-slate-300 px-2 py-1.5 text-sm shadow-sm focus:border-brand-green focus:outline-none focus:ring-1 focus:ring-brand-green"
              value={dateFrom}
              onChange={(e) => { setDateFrom(e.target.value); setHistPage(1); }}
            />
          </label>
          <label className="flex items-center gap-1.5 text-xs text-slate-500">
            <span>to</span>
            <input
              type="date"
              className="rounded-md border border-slate-300 px-2 py-1.5 text-sm shadow-sm focus:border-brand-green focus:outline-none focus:ring-1 focus:ring-brand-green"
              value={dateTo}
              onChange={(e) => { setDateTo(e.target.value); setHistPage(1); }}
            />
          </label>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={() => { setSearch(""); setDateFrom(""); setDateTo(""); setStatusFilter(null); setHistPage(1); }}
              className="text-xs text-slate-500 underline hover:text-slate-800"
            >
              Clear all
            </button>
          )}
        </div>

        <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white shadow-sm">
          <table className="w-full min-w-[600px] text-sm">
            <thead className="border-b border-slate-200 bg-brand-light">
              <tr>
                <SortHeader label="Name" col="name" sortCol={sortCol} sortDir={sortDir} onSort={handleSort} />
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">Rank</th>
                <SortHeader label="Submitted" col="submitted" sortCol={sortCol} sortDir={sortDir} onSort={handleSort} />
                <SortHeader label="Days" col="days" sortCol={sortCol} sortDir={sortDir} onSort={handleSort} />
                <SortHeader label="Departure" col="departure" sortCol={sortCol} sortDir={sortDir} onSort={handleSort} />
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {pagedHistory.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-6 text-center text-sm text-slate-400">
                    {allRequests.length === 0 ? "No leave requests yet." : "No records match the current filters."}
                  </td>
                </tr>
              ) : (
                pagedHistory.map((r) => (
                  <tr key={r.id} className="hover:bg-brand-light">
                    <td className="px-4 py-2.5 font-medium text-slate-900">{r.staffName}</td>
                    <td className="px-4 py-2.5 text-slate-600">{r.staffRank}</td>
                    <td className="px-4 py-2.5 text-slate-600">{formatDate(r.dateSubmitted)}</td>
                    <td className="px-4 py-2.5 text-center font-medium text-slate-800">{r.daysRequired}</td>
                    <td className="px-4 py-2.5 text-slate-600">{formatDate(r.dateDeparture)}</td>
                    <td className="px-4 py-2.5"><StatusBadge status={r.status} /></td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
          <Pagination page={histPage} total={histTotalPages} onChange={setHistPage} />
        </div>
      </div>

      {/* ── Pending tray (collapsed rows) — Feature 2 ── */}
      <div>
        <h2 className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-500">
          Awaiting Your Decision {activePending.length > 0 && `(${activePending.length})`}
        </h2>

        {activePending.length === 0 ? (
          <div className="rounded-lg border border-slate-200 bg-white p-6 text-center text-sm text-slate-500 shadow-sm">
            No requests pending your approval.
          </div>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-sky-200 bg-white shadow-sm">
            <table className="w-full min-w-[560px] text-sm">
              <thead className="border-b border-sky-100 bg-sky-50">
                <tr>
                  {["Staff", "Rank", "Submitted", "Days Requested", "Departure", ""].map((h) => (
                    <th key={h} className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-sky-800">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {activePending.map((req) => {
                  const isNew = !viewedIds.has(req.id);
                  return (
                    <tr key={req.id} className={`hover:bg-brand-light ${isNew ? "font-semibold" : "font-normal"}`}>
                      <td className="px-4 py-3 text-slate-900">
                        {req.applicant.name}
                        {isNew && (
                          <span className="ml-2 rounded-full bg-sky-500 px-1.5 py-0.5 text-[10px] font-bold text-white">
                            New
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-slate-600 font-normal">{req.applicant.rank}</td>
                      <td className="px-4 py-3 text-slate-600 font-normal">{formatDate(req.date_submitted)}</td>
                      <td className="px-4 py-3 text-center font-medium text-slate-800">{req.days_required}</td>
                      <td className="px-4 py-3 text-slate-600 font-normal">{formatDate(req.date_departure)}</td>
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          onClick={() => openModal(req.id)}
                          className="rounded-md bg-brand-dark px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-mid"
                        >
                          View Request
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ── Monthly chart + org balances ── */}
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

      {/* ── Request modal ── */}
      {openReq && (
        <RequestModal
          req={openReq}
          branchHeadName={branchHeadName}
          state={states[openReq.id] ?? {
            comments: "", daysApproved: String(openReq.recommendation_days ?? openReq.days_required),
            leaveAdvance: "", loading: false, error: "",
          }}
          onStateChange={(patch) => updateState(openReq.id, patch)}
          onApprove={() => handleApprove(openReq.id)}
          onReject={() => handleReject(openReq.id)}
          onClose={() => setOpenReqId(null)}
        />
      )}

      {toast && (
        <div className="fixed bottom-6 right-6 z-50 rounded-lg border border-sky-300 bg-sky-50 px-4 py-3 text-sm font-medium text-sky-800 shadow-lg">
          {toast}
        </div>
      )}
    </div>
  );
}
