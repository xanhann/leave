import type { ReactNode } from "react";

// Workflow and per-stage approval statuses share one badge vocabulary. The two
// approval dashboards label pending_branch_head differently — a supervisor sees
// "With Branch Head" because it has left their tray — so the label is overridable.
const STATUS: Record<string, { label: string; style: string }> = {
  pending_supervisor: { label: "Pending Supervisor", style: "bg-amber-50 text-amber-800 ring-amber-600/20 before:bg-amber-500" },
  pending_branch_head: { label: "Pending Branch Head", style: "bg-indigo-50 text-indigo-700 ring-indigo-600/20 before:bg-indigo-500" },
  approved: { label: "Approved", style: "bg-emerald-50 text-emerald-700 ring-emerald-600/20 before:bg-emerald-500" },
  rejected: { label: "Rejected", style: "bg-red-50 text-red-700 ring-red-600/20 before:bg-red-500" },
  pending: { label: "Pending", style: "bg-amber-50 text-amber-800 ring-amber-600/20 before:bg-amber-500" },
};

const FALLBACK = "bg-slate-50 text-slate-700 ring-slate-500/20 before:bg-slate-400";

export function statusLabel(status: string): string {
  return STATUS[status]?.label ?? status;
}

export function StatusBadge({
  status,
  label,
}: {
  status: string;
  label?: ReactNode;
}) {
  const cfg = STATUS[status];
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset before:h-1.5 before:w-1.5 before:rounded-full before:content-[''] ${cfg?.style ?? FALLBACK}`}
    >
      {label ?? cfg?.label ?? status}
    </span>
  );
}
