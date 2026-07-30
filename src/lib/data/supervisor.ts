import "server-only";
import { createServerClient } from "@/lib/supabase/server-client";
import type { StaffWithBalance } from "@/types/database";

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

export type SupervisorStats = {
  teamSize: number;
  totalAllTime: number;
  totalCurrentYear: number;
  byStatus: {
    pendingSupervisor: number;
    pendingBranchHead: number;
    approved: number;
    rejected: number;
  };
};

export async function getSupervisorStats(supervisorId: string): Promise<SupervisorStats> {
  const supabase = createServerClient();
  const currentYear = new Date().getFullYear();

  const [teamCountResult, allRequestsResult, currentYearResult] = await Promise.all([
    supabase
      .from("staff")
      .select("id", { count: "exact", head: true })
      .eq("supervisor_id", supervisorId),
    supabase
      .from("leave_requests")
      .select("id, status")
      .eq("selected_supervisor_id", supervisorId),
    supabase
      .from("leave_requests")
      .select("id")
      .eq("selected_supervisor_id", supervisorId)
      .gte("date_submitted", `${currentYear}-01-01`)
      .lt("date_submitted", `${currentYear + 1}-01-01`),
  ]);

  const byStatus = { pendingSupervisor: 0, pendingBranchHead: 0, approved: 0, rejected: 0 };
  for (const r of allRequestsResult.data ?? []) {
    if (r.status === "pending_supervisor") byStatus.pendingSupervisor++;
    else if (r.status === "pending_branch_head") byStatus.pendingBranchHead++;
    else if (r.status === "approved") byStatus.approved++;
    else if (r.status === "rejected") byStatus.rejected++;
  }

  return {
    teamSize: teamCountResult.count ?? 0,
    totalAllTime: allRequestsResult.data?.length ?? 0,
    totalCurrentYear: currentYearResult.data?.length ?? 0,
    byStatus,
  };
}

export async function getSupervisorAllRequests(supervisorId: string): Promise<AllRequestSummary[]> {
  const supabase = createServerClient();
  const { data } = await supabase
    .from("leave_requests")
    .select("id, status, days_required, date_departure, date_return, date_submitted, staff:staff_id(name, rank, posting_branch)")
    .eq("selected_supervisor_id", supervisorId)
    .order("date_submitted", { ascending: false });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return (data ?? []).map((r: any) => ({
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

export async function getTeamStaffBalances(supervisorId: string): Promise<StaffWithBalance[]> {
  const supabase = createServerClient();
  const currentYear = new Date().getFullYear();

  const [staffResult, takenResult] = await Promise.all([
    supabase
      .from("staff")
      .select("*")
      .eq("supervisor_id", supervisorId)
      .neq("role", "admin")
      .order("name"),
    supabase
      .from("leave_requests")
      .select("staff_id, days_approved, days_required")
      .eq("status", "approved")
      .gte("date_departure", `${currentYear}-01-01`)
      .lt("date_departure", `${currentYear + 1}-01-01`),
  ]);

  const takenMap = new Map<string, number>();
  for (const r of takenResult.data ?? []) {
    const days = r.days_approved ?? r.days_required ?? 0;
    if (r.staff_id) takenMap.set(r.staff_id, (takenMap.get(r.staff_id) ?? 0) + days);
  }

  return (staffResult.data ?? []).map((s) => ({
    ...s,
    daysAlreadyTaken: takenMap.get(s.id) ?? 0,
  }));
}
