import type { ReactNode } from "react";

// Workflow and per-stage approval statuses share one badge vocabulary. The two
// approval dashboards label pending_branch_head differently — a supervisor sees
// "With Branch Head" because it has left their tray — so the label is overridable.
const STATUS: Record<string, { label: string; style: string }> = {
  pending_supervisor: { label: "Pending Supervisor", style: "bg-amber-100 text-amber-800" },
  pending_branch_head: { label: "Pending Branch Head", style: "bg-sky-100 text-sky-800" },
  approved: { label: "Approved", style: "bg-green-100 text-green-800" },
  rejected: { label: "Rejected", style: "bg-red-100 text-red-700" },
  pending: { label: "Pending", style: "bg-amber-100 text-amber-800" },
};

const FALLBACK = "bg-slate-100 text-slate-700";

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
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${cfg?.style ?? FALLBACK}`}
    >
      {label ?? cfg?.label ?? status}
    </span>
  );
}
