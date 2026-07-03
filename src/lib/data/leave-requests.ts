import "server-only";
import { createServerClient } from "@/lib/supabase/server-client";
import type { LeaveRequestRow, LeaveRequestWithApplicant, StaffRow } from "@/types/database";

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

// Attach applicant details to an already-fetched set of request rows.
async function enrichWithApplicants(
  supabase: ReturnType<typeof createServerClient>,
  requests: LeaveRequestRow[]
): Promise<LeaveRequestWithApplicant[]> {
  if (requests.length === 0) return [];
  const applicantIds = requests
    .map((r) => r.staff_id)
    .filter((id): id is string => id !== null);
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

  // Supervisor and approving authority are pulled from the per-request
  // selected IDs, not from the applicant's staff profile.
  const [supervisorResult, branchHeadResult] = await Promise.all([
    request.selected_supervisor_id
      ? supabase
          .from("staff")
          .select("name, rank")
          .eq("id", request.selected_supervisor_id)
          .single()
      : Promise.resolve({ data: null }),
    request.selected_approving_authority_id
      ? supabase
          .from("staff")
          .select("name, rank")
          .eq("id", request.selected_approving_authority_id)
          .single()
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
