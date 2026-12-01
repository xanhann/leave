"use client";

import { useState } from "react";
import type { StaffWithBalance, PreviousLeave } from "@/types/database";
import { formatDateShort } from "@/lib/format";

// Presentational pieces shared by the supervisor and branch-head dashboards.
// Their approval modals differ substantially and stay separate; everything in
// here was byte-identical in both files.

export const PAGE_SIZE = 10;

// ── Pagination ────────────────────────────────────────────────────────────────
export function Pagination({
  page,
  total,
  onChange,
}: {
  page: number;
  total: number;
  onChange: (p: number) => void;
}) {
  if (total <= 1) return null;
  return (
    <div className="flex items-center justify-end gap-2 border-t border-slate-100 px-4 py-2 text-sm text-slate-600">
      <button
        disabled={page <= 1}
        onClick={() => onChange(page - 1)}
        aria-label="Previous page"
        className="rounded-lg px-2.5 py-1 hover:bg-brand-tint hover:text-brand-primary disabled:opacity-40"
      >
        ‹
      </button>
      <span className="text-xs">
        Page {page} of {total}
      </span>
      <button
        disabled={page >= total}
        onClick={() => onChange(page + 1)}
        aria-label="Next page"
        className="rounded-lg px-2.5 py-1 hover:bg-brand-tint hover:text-brand-primary disabled:opacity-40"
      >
        ›
      </button>
    </div>
  );
}

// ── Stat card (optionally clickable as a filter) ──────────────────────────────
export function StatCard({
  label,
  value,
  accent,
  active,
  onClick,
}: {
  label: string;
  value: number;
  accent?: string;
  active?: boolean;
  onClick?: () => void;
}) {
  const base =
    "group relative w-full overflow-hidden text-left rounded-xl border p-4 shadow-sm transition-all focus:outline-none focus-visible:ring-4 focus-visible:ring-indigo-500/20";
  const style = active
    ? "border-brand-primary bg-brand-tint ring-1 ring-brand-primary"
    : onClick
      ? "border-slate-200/80 bg-white hover:-translate-y-0.5 hover:border-indigo-300 hover:shadow-md cursor-pointer"
      : "border-slate-200/80 bg-white cursor-default";
  return (
    <button type="button" onClick={onClick} className={`${base} ${style}`}>
      <span
        aria-hidden="true"
        className={`absolute inset-y-0 left-0 w-1 ${active ? "bg-brand-primary" : "bg-gradient-to-b from-indigo-500 to-cyan-400 opacity-0 transition-opacity group-hover:opacity-100"}`}
      />
      <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</p>
      <p className={`mt-1.5 text-3xl font-semibold tabular-nums tracking-tight ${accent ?? "text-slate-900"}`}>{value}</p>
      {onClick && (
        <p className="mt-1 text-[10px] text-slate-400">
          {active ? "Click to clear filter" : "Click to filter"}
        </p>
      )}
    </button>
  );
}

// ── Sortable column header ────────────────────────────────────────────────────
export type SortCol = "name" | "submitted" | "days" | "departure";

export function SortHeader<T extends string>({
  label,
  col,
  sortCol,
  sortDir,
  onSort,
}: {
  label: string;
  col: T;
  sortCol: T;
  sortDir: "asc" | "desc";
  onSort: (col: T) => void;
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
        <span className={`text-[10px] ${active ? "text-brand-primary" : "text-slate-300"}`}>
          {active && sortDir === "desc" ? "▼" : "▲"}
        </span>
      </button>
    </th>
  );
}

// ── Leave history panel ───────────────────────────────────────────────────────
export function LeaveHistoryPanel({
  annualEntitlement,
  previousLeave,
  balanceAtRequest,
  recommendationDays,
}: {
  annualEntitlement: number;
  previousLeave: PreviousLeave[];
  balanceAtRequest: number;
  // Only the branch head sees this — the supervisor is the one who sets it.
  recommendationDays?: number | null;
}) {
  const taken = previousLeave.reduce((s, r) => s + (r.days_approved ?? r.days_required ?? 0), 0);
  const pct = annualEntitlement > 0 ? Math.min(100, Math.round((taken / annualEntitlement) * 100)) : 0;
  const barColor = pct >= 95 ? "bg-red-400" : pct >= 70 ? "bg-amber-400" : "bg-brand-primary";

  return (
    <div className="mt-4 rounded-xl border border-indigo-100 bg-brand-tint/60 p-4">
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
              <span>
                {formatDateShort(r.date_departure)} → {formatDateShort(r.date_return)}
              </span>
              <span className="font-medium">{r.days_approved ?? r.days_required} day(s)</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// ── Staff leave balance table (paginated) ─────────────────────────────────────
export function BalanceTable({
  staff,
  emptyMessage,
}: {
  staff: StaffWithBalance[];
  emptyMessage: string;
}) {
  const [page, setPage] = useState(1);
  const total = Math.ceil(staff.length / PAGE_SIZE);
  const paged = staff.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  if (staff.length === 0) {
    return (
      <div className="rounded-xl border border-slate-200/80 bg-white p-6 text-center text-sm text-slate-500 shadow-sm">
        {emptyMessage}
      </div>
    );
  }

  return (
    <div className="overflow-x-auto rounded-xl border border-slate-200/80 bg-white shadow-sm">
      <table className="w-full min-w-[480px] text-sm">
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
          {paged.map((s) => {
            const remaining = Math.max(0, s.annual_entitlement - s.daysAlreadyTaken);
            const pct =
              s.annual_entitlement > 0
                ? Math.min(100, Math.round((s.daysAlreadyTaken / s.annual_entitlement) * 100))
                : 0;
            const bar = pct >= 95 ? "bg-red-400" : pct >= 70 ? "bg-amber-400" : "bg-brand-primary";
            return (
              <tr key={s.id} className="transition-colors hover:bg-brand-tint/60">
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
