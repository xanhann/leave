"use client";

import { useState, useMemo, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import type { LeaveRequestWithApplicant, StaffWithBalance, PreviousLeave } from "@/types/database";
import type { StaffOption } from "@/lib/data/staff";
import type { SupervisorStats, AllRequestSummary } from "@/lib/data/supervisor";
import { approveBySupervisor, rejectBySupervisor } from "@/app/actions/workflow";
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
  pending_branch_head: "With Branch Head",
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
  annualEntitlement, previousLeave, balanceAtRequest,
}: {
  annualEntitlement: number; previousLeave: PreviousLeave[]; balanceAtRequest: number;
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

// ── Request modal ─────────────────────────────────────────────────────────────
interface CardState {
  comments: string;
  recommendationDays: string;
  loading: boolean;
  error: string;
}

interface RequestModalProps {
  req: LeaveRequestWithApplicant;
  supervisorName: string;
  availableAuthorities: StaffOption[];
  selectedAuthorityId: string;
  onAuthorityChange: (id: string) => void;
  state: CardState;
  onStateChange: (patch: Partial<CardState>) => void;
  onApprove: () => void;
  onReject: () => void;
  onClose: () => void;
  noAuthorities: boolean;
}

function RequestModal({
  req, supervisorName, availableAuthorities, selectedAuthorityId,
  onAuthorityChange, state, onStateChange, onApprove, onReject, onClose, noAuthorities,
}: RequestModalProps) {
  const recDays = Number(state.recommendationDays);
  const maxRec = req.days_required;
  const recExceeds = recDays > 0 && recDays > maxRec;
  const recValid = recDays > 0 && !recExceeds;
  const discrepancy = recValid && recDays !== maxRec;
  const canApprove = !noAuthorities && !!selectedAuthorityId && recValid;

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

          <LeaveHistoryPanel
            annualEntitlement={req.applicant.annual_entitlement}
            previousLeave={req.applicant.previousApprovedLeave}
            balanceAtRequest={req.balance_of_leave}
          />

          {noAuthorities && (
            <div className="mt-4 rounded-md border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-800">
              No Approving Authority is available. Ask your administrator to add an AAG/DAG before approving.
            </div>
          )}

          {!noAuthorities && (
            <div className="mt-4">
              {availableAuthorities.length === 1 ? (
                <p className="text-sm text-slate-600">
                  <span className="font-medium">Approving Authority:</span>{" "}
                  {availableAuthorities[0].name}{" "}
                  <span className="text-slate-400">({availableAuthorities[0].rank})</span>
                  <span className="ml-2 text-xs text-slate-400">Auto-assigned</span>
                </p>
              ) : (
                <div className="flex flex-col gap-1.5">
                  <label className="text-sm font-medium text-slate-700" htmlFor={`modal-auth-${req.id}`}>
                    Approving Authority <span className="text-red-500">*</span>
                  </label>
                  <select
                    id={`modal-auth-${req.id}`}
                    className={inputClasses}
                    value={selectedAuthorityId}
                    onChange={(e) => onAuthorityChange(e.target.value)}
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

          {/* Recommended days — Feature 3: max = days_required */}
          <div className="mt-4">
            <label className="block text-sm font-medium text-slate-700 mb-1" htmlFor={`modal-rec-${req.id}`}>
              Recommended Number of Days <span className="text-red-500">*</span>
              <span className="ml-2 text-xs font-normal text-slate-400">max {maxRec} (days requested)</span>
            </label>
            <input
              id={`modal-rec-${req.id}`}
              type="number"
              min={1}
              max={maxRec}
              step={1}
              className={inputClasses}
              value={state.recommendationDays}
              onChange={(e) => onStateChange({ recommendationDays: e.target.value })}
            />
            {recExceeds && (
              <p className="mt-1.5 text-xs font-medium text-red-600">
                Cannot exceed the number of days requested ({maxRec}).
              </p>
            )}
            {discrepancy && (
              <p className="mt-1.5 text-xs text-amber-700 rounded border border-amber-200 bg-amber-50 px-2 py-1">
                Note: staff requested {maxRec} day(s) but you are recommending {recDays}.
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
            <label className="text-sm font-medium text-slate-700" htmlFor={`modal-comment-${req.id}`}>
              Comments / Remarks
            </label>
            <textarea
              id={`modal-comment-${req.id}`}
              rows={2}
              className={`mt-1.5 ${inputClasses}`}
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
              {state.loading ? "…" : "Approve → Branch Head"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ── Team balance table (paginated) ────────────────────────────────────────────
function TeamBalanceTable({ staff }: { staff: StaffWithBalance[] }) {
  const [page, setPage] = useState(1);
  const total = Math.ceil(staff.length / PAGE_SIZE);
  const paged = staff.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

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
        </tbody>
      </table>
      <Pagination page={page} total={total} onChange={setPage} />
    </div>
  );
}

// ── Main dashboard ────────────────────────────────────────────────────────────
interface DashboardProps {
  requests: LeaveRequestWithApplicant[];
  allRequests: AllRequestSummary[];
  approvingAuthorities: StaffOption[];
  currentSupervisorId: string;
  supervisorName: string;
  stats: SupervisorStats;
  teamStaff: StaffWithBalance[];
}

export function SupervisorDashboard({
  requests, allRequests, approvingAuthorities, currentSupervisorId, supervisorName, stats, teamStaff,
}: DashboardProps) {
  const router = useRouter();

  // Pending tray
  const [activePending, setActivePending] = useState(requests);
  const [openReqId, setOpenReqId] = useState<string | null>(null);
  const [viewedIds, setViewedIds] = useState<Set<string>>(new Set());
  const [toast, setToast] = useState<string | null>(null);

  const [states, setStates] = useState<Record<string, CardState>>(() =>
    Object.fromEntries(
      requests.map((r) => [r.id, { comments: "", recommendationDays: String(r.days_required), loading: false, error: "" }])
    )
  );
  const [selectedAuthorities, setSelectedAuthorities] = useState<Record<string, string>>(() => {
    const available = approvingAuthorities.filter((a) => a.id !== currentSupervisorId);
    return available.length === 1 ? Object.fromEntries(requests.map((r) => [r.id, available[0].id])) : {};
  });

  // Track which request IDs we've already shown in the tray so we can detect genuinely new ones.
  const seenIds = useRef(new Set(requests.map((r) => r.id)));

  // When the server re-renders (via router.refresh()), merge any new pending items in.
  useEffect(() => {
    const newItems = requests.filter((r) => !seenIds.current.has(r.id));
    if (newItems.length === 0) return;
    newItems.forEach((r) => seenIds.current.add(r.id));
    setActivePending((prev) => [...newItems, ...prev]);
    setStates((prev) => ({
      ...prev,
      ...Object.fromEntries(
        newItems.map((r) => [r.id, { comments: "", recommendationDays: String(r.days_required), loading: false, error: "" }])
      ),
    }));
    const msg = `${newItems.length} new request${newItems.length > 1 ? "s" : ""} in your tray.`;
    setToast(msg);
    const t = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(t);
  }, [requests]);

  // Supabase Realtime — subscribe to leave_requests changes relevant to this supervisor.
  useEffect(() => {
    const supabase = getSupabaseBrowser();
    const channel = supabase
      .channel("supervisor-queue")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "leave_requests", filter: `selected_supervisor_id=eq.${currentSupervisorId}` }, () => {
        router.refresh();
      })
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "leave_requests" }, () => {
        router.refresh();
      })
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [currentSupervisorId, router]);

  // History table filters / sort / pagination
  const [statusFilter, setStatusFilter] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [sortCol, setSortCol] = useState<SortCol>("submitted");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [histPage, setHistPage] = useState(1);

  const availableAuthorities = approvingAuthorities.filter((a) => a.id !== currentSupervisorId);
  const noAuthorities = availableAuthorities.length === 0;

  function updateState(id: string, patch: Partial<CardState>) {
    setStates((prev) => ({ ...prev, [id]: { ...prev[id], ...patch } }));
  }

  function openModal(id: string) {
    setOpenReqId(id);
    setViewedIds((prev) => new Set([...prev, id]));
  }

  async function handleApprove(id: string) {
    const s = states[id];
    const days = Number(s.recommendationDays);
    const authorityId = selectedAuthorities[id];
    if (!authorityId) { updateState(id, { error: "Please select an Approving Authority." }); return; }
    if (!days || days <= 0) { updateState(id, { error: "Enter a valid recommended number of days." }); return; }
    updateState(id, { loading: true, error: "" });
    const result = await approveBySupervisor(id, s.comments, authorityId, days);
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
    const result = await rejectBySupervisor(id, states[id].comments);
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
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <StatCard label="Team Size" value={stats.teamSize} />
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
          { label: "In Your Tray", value: "pending_supervisor" },
          { label: "With Branch Head", value: "pending_branch_head" },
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
          Awaiting Your Action {activePending.length > 0 && `(${activePending.length})`}
        </h2>

        {noAuthorities && (
          <div className="mb-4 rounded-md border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-800">
            <span className="font-semibold">No Approving Authority available.</span>{" "}
            Ask your administrator to add an AAG/DAG before you can approve requests.
          </div>
        )}

        {activePending.length === 0 ? (
          <div className="rounded-lg border border-slate-200 bg-white p-6 text-center text-sm text-slate-500 shadow-sm">
            No requests pending your approval.
          </div>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-amber-200 bg-white shadow-sm">
            <table className="w-full min-w-[560px] text-sm">
              <thead className="border-b border-amber-100 bg-amber-50">
                <tr>
                  {["Staff", "Rank", "Submitted", "Days Requested", "Departure", ""].map((h) => (
                    <th key={h} className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-amber-800">{h}</th>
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
                          <span className="ml-2 rounded-full bg-amber-500 px-1.5 py-0.5 text-[10px] font-bold text-white">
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

      {/* ── Team leave balances ── */}
      <div>
        <h2 className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-500">
          Team Leave Balances ({new Date().getFullYear()})
        </h2>
        <TeamBalanceTable staff={teamStaff} />
      </div>

      {/* ── Request modal ── */}
      {openReq && (
        <RequestModal
          req={openReq}
          supervisorName={supervisorName}
          availableAuthorities={availableAuthorities}
          selectedAuthorityId={selectedAuthorities[openReq.id] ?? ""}
          onAuthorityChange={(id) => setSelectedAuthorities((p) => ({ ...p, [openReq.id]: id }))}
          state={states[openReq.id] ?? { comments: "", recommendationDays: String(openReq.days_required), loading: false, error: "" }}
          onStateChange={(patch) => updateState(openReq.id, patch)}
          onApprove={() => handleApprove(openReq.id)}
          onReject={() => handleReject(openReq.id)}
          onClose={() => setOpenReqId(null)}
          noAuthorities={noAuthorities}
        />
      )}

      {toast && (
        <div className="fixed bottom-6 right-6 z-50 animate-in slide-in-from-bottom-2 rounded-lg border border-green-300 bg-green-50 px-4 py-3 text-sm font-medium text-green-800 shadow-lg">
          {toast}
        </div>
      )}
    </div>
  );
}
