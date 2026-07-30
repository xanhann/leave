import "server-only";
import type { WorkflowStatus } from "@/types/database";

// One row of the "All Requests" history table on the supervisor and branch-head
// dashboards. Both build it from the same query shape, so it lives here rather
// than being declared identically in each module.
export type AllRequestSummary = {
  id: string;
  staffName: string;
  staffRank: string;
  postingBranch: string;
  daysRequired: number;
  dateDeparture: string;
  dateReturn: string;
  dateSubmitted: string;
  status: string;
};

export const REQUEST_SUMMARY_COLUMNS =
  "id, status, days_required, date_departure, date_return, date_submitted, staff:staff_id(name, rank, posting_branch)";

// The hand-written Database type declares no relationships, so postgrest-js
// cannot infer the shape of the embedded staff row. This describes what
// REQUEST_SUMMARY_COLUMNS actually returns.
type JoinedRequestRow = {
  id: string;
  status: WorkflowStatus;
  days_required: number;
  date_departure: string;
  date_return: string;
  date_submitted: string;
  staff: { name: string; rank: string; posting_branch: string } | null;
};

export function toRequestSummaries(rows: unknown): AllRequestSummary[] {
  return ((rows ?? []) as JoinedRequestRow[]).map((r) => ({
    id: r.id,
    staffName: r.staff?.name ?? "Unknown",
    staffRank: r.staff?.rank ?? "",
    postingBranch: r.staff?.posting_branch ?? "",
    daysRequired: r.days_required,
    dateDeparture: r.date_departure,
    dateReturn: r.date_return,
    dateSubmitted: r.date_submitted,
    status: r.status,
  }));
}
