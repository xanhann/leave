import "server-only";
import { createServerClient } from "@/lib/supabase/server-client";
import { periodsOverlap } from "@/lib/working-days";
import { formatDate } from "@/lib/format";
import type {
  LeaveRequestRow,
  LeaveRequestWithApplicant,
  PreviousLeave,
  StaffRow,
  WorkflowStatus,
} from "@/types/database";

export type ManualEntryFull = LeaveRequestRow & {
  staffName: string;
  staffRank: string;
  staffPostingBranch: string;
};

export async function getManualEntriesForScribe(scribeId: string): Promise<ManualEntryFull[]> {
  const supabase = createServerClient();
  const { data: requests, error } = await supabase
    .from("leave_requests")
    .select("*")
    .eq("entry_method", "manual")
    .eq("created_by_id", scribeId)
    .order("scribe_created_at", { ascending: false });
  if (error) throw error;
  if (!requests || requests.length === 0) return [];

  const staffIds = [...new Set(requests.map((r) => r.staff_id).filter((id): id is string => id !== null))];
  const { data: staffData } = staffIds.length > 0
    ? await supabase.from("staff").select("id, name, rank, posting_branch").in("id", staffIds)
    : { data: [] };

  const staffMap = new Map((staffData ?? []).map((s) => [s.id, s]));
  return requests.map((r) => ({
    ...r,
    staffName: r.staff_id ? (staffMap.get(r.staff_id)?.name ?? "Unknown") : "Unknown",
    staffRank: r.staff_id ? (staffMap.get(r.staff_id)?.rank ?? "") : "",
    staffPostingBranch: r.staff_id ? (staffMap.get(r.staff_id)?.posting_branch ?? "") : "",
  }));
}

// A rejected request frees its dates back up, so only these block a new one.
const BLOCKING_STATUSES: WorkflowStatus[] = [
  "pending_supervisor",
  "pending_branch_head",
  "approved",
];

export type LeavePeriod = {
  dateDeparture: string;
  dateReturn: string;
  status: WorkflowStatus;
};

/**
 * A staff member's live leave periods, so the request form can warn about a
 * clash as soon as dates are chosen rather than on submit. The server still
 * re-checks — this is only to save the applicant filling in the whole form.
 */
export async function getActiveLeavePeriods(staffId: string): Promise<LeavePeriod[]> {
  const supabase = createServerClient();
  const { data } = await supabase
    .from("leave_requests")
    .select("date_departure, date_return, status")
    .eq("staff_id", staffId)
    .in("status", BLOCKING_STATUSES)
    .order("date_departure", { ascending: true });

  return (data ?? []).map((r) => ({
    dateDeparture: r.date_departure,
    dateReturn: r.date_return,
    status: r.status,
  }));
}

export type ClashingRequest = {
  id: string;
  dateDeparture: string;
  dateReturn: string;
  status: WorkflowStatus;
};

/**
 * Finds an existing request for this staff member whose leave period clashes
 * with the one given, or null when the dates are free.
 *
 * Filtering happens in JavaScript against `periodsOverlap` rather than in SQL so
 * that the half-open interval rule lives in one tested place. A person has only
 * a handful of live requests, so the query is small either way.
 *
 * `excludeRequestId` lets a scribe edit an existing entry without it clashing
 * with itself.
 */
export async function findClashingRequest(
  staffId: string,
  dateDeparture: string,
  dateReturn: string,
  excludeRequestId?: string
): Promise<ClashingRequest | null> {
  const supabase = createServerClient();

  let query = supabase
    .from("leave_requests")
    .select("id, date_departure, date_return, status")
    .eq("staff_id", staffId)
    .in("status", BLOCKING_STATUSES)
    .order("date_departure", { ascending: true });

  if (excludeRequestId) query = query.neq("id", excludeRequestId);

  const { data } = await query;

  const clash = (data ?? []).find((r) =>
    periodsOverlap(dateDeparture, dateReturn, r.date_departure, r.date_return)
  );

  return clash
    ? {
        id: clash.id,
        dateDeparture: clash.date_departure,
        dateReturn: clash.date_return,
        status: clash.status,
      }
    : null;
}

// Names the conflicting period so the applicant can see what they clashed with
// rather than being told "no" without explanation.
export function describeClash(clash: ClashingRequest): string {
  const stage =
    clash.status === "approved"
      ? "already approved"
      : clash.status === "pending_supervisor"
        ? "awaiting your supervisor"
        : "awaiting the approving authority";

  // The stored return date is the first day back, so the last day of leave is
  // the day before it — quote that, since it is what the applicant recognises.
  return (
    `This overlaps leave you have ${stage}: ` +
    `${formatDate(clash.dateDeparture)} until you return on ${formatDate(clash.dateReturn)}. ` +
    `Choose dates outside that period, or cancel the other request first.`
  );
}

export async function getLeaveRequestsForStaff(staffId: string): Promise<LeaveRequestRow[]> {
  const supabase = createServerClient();
  const { data, error } = await supabase
    .from("leave_requests")
    .select("*")
    .eq("staff_id", staffId)
    .order("date_submitted", { ascending: false });
  if (error) throw error;
  return data ?? [];
}

// Attach applicant details (including leave history) to a set of request rows.
async function enrichWithApplicants(
  supabase: ReturnType<typeof createServerClient>,
  requests: LeaveRequestRow[]
): Promise<LeaveRequestWithApplicant[]> {
  if (requests.length === 0) return [];

  const applicantIds = [
    ...new Set(requests.map((r) => r.staff_id).filter((id): id is string => id !== null)),
  ];

  const [staffResult, historyResult] = await Promise.all([
    supabase
      .from("staff")
      .select("id, name, rank, posting_branch, annual_entitlement")
      .in("id", applicantIds),
    supabase
      .from("leave_requests")
      .select("id, staff_id, date_departure, date_return, days_approved, days_required")
      .in("staff_id", applicantIds)
      .eq("status", "approved")
      .order("date_departure", { ascending: false }),
  ]);

  const staffMap = new Map((staffResult.data ?? []).map((s) => [s.id, s]));

  const historyByStaff = new Map<string, PreviousLeave[]>();
  for (const row of historyResult.data ?? []) {
    if (!row.staff_id) continue;
    const existing = historyByStaff.get(row.staff_id) ?? [];
    existing.push({
      id: row.id,
      date_departure: row.date_departure,
      date_return: row.date_return,
      days_approved: row.days_approved,
      days_required: row.days_required,
    });
    historyByStaff.set(row.staff_id, existing);
  }

  return requests.map((req) => {
    const staff = staffMap.get(req.staff_id!) ?? {
      id: req.staff_id!,
      name: "Unknown",
      rank: "",
      posting_branch: "",
      annual_entitlement: 0,
    };
    return {
      ...req,
      applicant: {
        ...staff,
        previousApprovedLeave: historyByStaff.get(req.staff_id!) ?? [],
      },
    };
  });
}

export async function getPendingForSupervisor(
  supervisorStaffId: string
): Promise<LeaveRequestWithApplicant[]> {
  const supabase = createServerClient();
  const { data, error } = await supabase
    .from("leave_requests")
    .select("*")
    .eq("selected_supervisor_id", supervisorStaffId)
    .eq("status", "pending_supervisor")
    .order("date_submitted", { ascending: true });
  if (error) throw error;
  return enrichWithApplicants(supabase, data ?? []);
}

export async function getPendingForBranchHead(
  branchHeadStaffId: string
): Promise<LeaveRequestWithApplicant[]> {
  const supabase = createServerClient();
  const { data, error } = await supabase
    .from("leave_requests")
    .select("*")
    .eq("selected_approving_authority_id", branchHeadStaffId)
    .eq("status", "pending_branch_head")
    .order("date_submitted", { ascending: true });
  if (error) throw error;
  return enrichWithApplicants(supabase, data ?? []);
}

export type LeaveRequestForPrint = {
  request: LeaveRequestRow;
  applicant: Pick<StaffRow, "name" | "rank" | "posting_branch" | "basic_annual_pay" | "salary_range">;
  supervisorName: string | null;
  supervisorRank: string | null;
  branchHeadName: string | null;
  branchHeadRank: string | null;
};

export async function getLeaveRequestForPrint(
  requestId: string
): Promise<LeaveRequestForPrint | null> {
  const supabase = createServerClient();

  const { data: request } = await supabase
    .from("leave_requests")
    .select("*")
    .eq("id", requestId)
    .single();
  if (!request || !request.staff_id) return null;

  const { data: applicant } = await supabase
    .from("staff")
    .select("name, rank, posting_branch, basic_annual_pay, salary_range")
    .eq("id", request.staff_id)
    .single();
  if (!applicant) return null;

  const [supervisorResult, branchHeadResult] = await Promise.all([
    request.selected_supervisor_id
      ? supabase.from("staff").select("name, rank").eq("id", request.selected_supervisor_id).single()
      : Promise.resolve({ data: null }),
    request.selected_approving_authority_id
      ? supabase.from("staff").select("name, rank").eq("id", request.selected_approving_authority_id).single()
      : Promise.resolve({ data: null }),
  ]);

  return {
    request,
    applicant,
    supervisorName: supervisorResult.data?.name ?? null,
    supervisorRank: supervisorResult.data?.rank ?? null,
    branchHeadName: branchHeadResult.data?.name ?? null,
    branchHeadRank: branchHeadResult.data?.rank ?? null,
  };
}
