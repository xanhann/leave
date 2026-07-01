import "server-only";
import { createServerClient } from "@/lib/supabase/server-client";
import type { LeaveRequestRow, LeaveRequestWithApplicant, StaffRow, WorkflowStatus } from "@/types/database";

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

async function fetchWithApplicants(
  supabase: ReturnType<typeof createServerClient>,
  staffIds: string[],
  status: WorkflowStatus
): Promise<LeaveRequestWithApplicant[]> {
  if (staffIds.length === 0) return [];

  const { data: requests, error } = await supabase
    .from("leave_requests")
    .select("*")
    .in("staff_id", staffIds)
    .eq("status", status)
    .order("date_submitted", { ascending: true });

  if (error) throw error;
  if (!requests || requests.length === 0) return [];

  // Pending requests always have a non-null staff_id; the nullable type
  // only applies to historical records of deleted staff.
  const applicantIds = requests.map((r) => r.staff_id).filter((id): id is string => id !== null);

  const { data: staffData } = await supabase
    .from("staff")
    .select("id, name, rank, posting_branch")
    .in("id", applicantIds);

  const staffMap = new Map((staffData ?? []).map((s) => [s.id, s]));

  return requests.map((req) => ({
    ...req,
    applicant: staffMap.get(req.staff_id!) ?? {
      id: req.staff_id!,
      name: "Unknown",
      rank: "",
      posting_branch: "",
    },
  }));
}

export async function getPendingForSupervisor(supervisorStaffId: string): Promise<LeaveRequestWithApplicant[]> {
  const supabase = createServerClient();
  const { data: reportees } = await supabase
    .from("staff")
    .select("id")
    .eq("supervisor_id", supervisorStaffId);
  return fetchWithApplicants(supabase, (reportees ?? []).map((r) => r.id), "pending_supervisor");
}

export async function getPendingForBranchHead(branchHeadStaffId: string): Promise<LeaveRequestWithApplicant[]> {
  const supabase = createServerClient();
  const { data: reportees } = await supabase
    .from("staff")
    .select("id")
    .eq("approving_authority_id", branchHeadStaffId);
  return fetchWithApplicants(supabase, (reportees ?? []).map((r) => r.id), "pending_branch_head");
}

export type LeaveRequestForPrint = {
  request: LeaveRequestRow;
  applicant: Pick<StaffRow, "name" | "rank" | "posting_branch" | "basic_annual_pay" | "salary_range">;
  supervisorName: string | null;
  supervisorRank: string | null;
  branchHeadName: string | null;
  branchHeadRank: string | null;
};

export async function getLeaveRequestForPrint(requestId: string): Promise<LeaveRequestForPrint | null> {
  const supabase = createServerClient();

  const { data: request } = await supabase
    .from("leave_requests")
    .select("*")
    .eq("id", requestId)
    .single();
  if (!request || !request.staff_id) return null;

  const { data: applicant } = await supabase
    .from("staff")
    .select("name, rank, posting_branch, basic_annual_pay, salary_range, supervisor_id, approving_authority_id")
    .eq("id", request.staff_id)
    .single();
  if (!applicant) return null;

  const [supervisorResult, branchHeadResult] = await Promise.all([
    applicant.supervisor_id
      ? supabase.from("staff").select("name, rank").eq("id", applicant.supervisor_id).single()
      : Promise.resolve({ data: null }),
    applicant.approving_authority_id
      ? supabase.from("staff").select("name, rank").eq("id", applicant.approving_authority_id).single()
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
