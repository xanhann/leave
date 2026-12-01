"use client";

import { useState, useMemo, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import type { LeaveRequestWithApplicant, StaffWithBalance } from "@/types/database";
import type { BranchHeadStats, AllRequestSummary } from "@/lib/data/branch-head";
import { approveByBranchHead, rejectByBranchHead } from "@/app/actions/workflow";
import { inputClasses } from "@/components/form-field";
import { getSupabaseBrowser } from "@/lib/supabase/browser-client";
import { formatDate } from "@/lib/format";
import { StatusBadge } from "@/components/status-badge";
import {
  PAGE_SIZE,
  Pagination,
  StatCard,
  SortHeader,
  LeaveHistoryPanel,
  BalanceTable,
  type SortCol,
} from "@/components/dashboard-primitives";

// ── Monthly chart (with tooltip on hover) ─────────────────────────────────────
function MonthlyChart({ data }: { data: BranchHeadStats["monthlyApproved"] }) {
  if (data.length === 0) return null;
  const max = Math.max(...data.map((d) => d.count));
  return (
    <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-sm">
      <h3 className="mb-4 text-xs font-semibold uppercase tracking-wide text-slate-500">
        Monthly Approvals ({new Date().getFullYear()})
      </h3>
      <div className="flex flex-col gap-2">
        {data.map((d) => (
          <div key={d.month} className="flex items-center gap-3">
            <span className="w-8 text-xs text-slate-500">{d.label}</span>
            <div className="group relative flex-1 h-5 bg-slate-100 rounded overflow-hidden">
              <div
                className="h-full bg-brand-primary rounded"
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
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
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
              className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-50"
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
          label="All-Time Approved" value={stats.byStatus.approved} accent="text-emerald-700"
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
                ? "bg-brand-primary text-white"
                : "border border-slate-200 bg-white text-slate-600 hover:border-brand-primary"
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
            className="flex-1 min-w-[200px] rounded-md border border-slate-300 px-3 py-2 text-sm shadow-sm focus:border-brand-primary focus:outline-none focus:ring-1 focus:ring-brand-primary"
            value={search}
            onChange={(e) => { setSearch(e.target.value); setHistPage(1); }}
          />
          <label className="flex items-center gap-1.5 text-xs text-slate-500">
            <span>Departure from</span>
            <input
              type="date"
              className="rounded-md border border-slate-300 px-2 py-1.5 text-sm shadow-sm focus:border-brand-primary focus:outline-none focus:ring-1 focus:ring-brand-primary"
              value={dateFrom}
              onChange={(e) => { setDateFrom(e.target.value); setHistPage(1); }}
            />
          </label>
          <label className="flex items-center gap-1.5 text-xs text-slate-500">
            <span>to</span>
            <input
              type="date"
              className="rounded-md border border-slate-300 px-2 py-1.5 text-sm shadow-sm focus:border-brand-primary focus:outline-none focus:ring-1 focus:ring-brand-primary"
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

        <div className="overflow-x-auto rounded-xl border border-slate-200/80 bg-white shadow-sm">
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
                  <tr key={r.id} className="transition-colors hover:bg-brand-tint/60">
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
          <div className="rounded-xl border border-slate-200/80 bg-white p-6 text-center text-sm text-slate-500 shadow-sm">
            No requests pending your approval.
          </div>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-indigo-200 bg-white shadow-sm">
            <table className="w-full min-w-[560px] text-sm">
              <thead className="border-b border-indigo-100 bg-brand-tint">
                <tr>
                  {["Staff", "Rank", "Submitted", "Days Requested", "Departure", ""].map((h) => (
                    <th key={h} className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-indigo-800">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {activePending.map((req) => {
                  const isNew = !viewedIds.has(req.id);
                  return (
                    <tr key={req.id} className={`hover:bg-brand-tint/60 ${isNew ? "font-semibold" : "font-normal"}`}>
                      <td className="px-4 py-3 text-slate-900">
                        {req.applicant.name}
                        {isNew && (
                          <span className="ml-2 rounded-full bg-brand-tint0 px-1.5 py-0.5 text-[10px] font-bold text-white">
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
                          className="rounded-lg bg-brand-primary shadow-sm shadow-indigo-500/25 px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-primary-hover"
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
          <BalanceTable staff={orgStaff} emptyMessage="No staff records found." />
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
        <div className="fixed bottom-6 right-6 z-50 rounded-lg border border-indigo-300 bg-brand-tint px-4 py-3 text-sm font-medium text-indigo-800 shadow-lg">
          {toast}
        </div>
      )}
    </div>
  );
}
