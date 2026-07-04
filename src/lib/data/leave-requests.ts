import "server-only";
import { createServerClient } from "@/lib/supabase/server-client";
import type { LeaveRequestRow, LeaveRequestWithApplicant, PreviousLeave, StaffRow } from "@/types/database";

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
