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

export type BranchHeadStats = {
  totalAllTime: number;
  totalCurrentYear: number;
  byStatus: {
    pending: number;
    approved: number;
    rejected: number;
  };
  monthlyApproved: { month: string; label: string; count: number }[];
};

const MONTH_LABELS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export async function getBranchHeadStats(branchHeadId: string): Promise<BranchHeadStats> {
  const supabase = createServerClient();
  const currentYear = new Date().getFullYear();

  const [allResult, currentYearResult, approvedResult] = await Promise.all([
    supabase
      .from("leave_requests")
      .select("id, status")
      .eq("selected_approving_authority_id", branchHeadId),
    supabase
      .from("leave_requests")
      .select("id")
      .eq("selected_approving_authority_id", branchHeadId)
      .gte("date_submitted", `${currentYear}-01-01`)
      .lt("date_submitted", `${currentYear + 1}-01-01`),
    supabase
      .from("leave_requests")
      .select("branch_head_approved_date")
      .eq("selected_approving_authority_id", branchHeadId)
      .eq("status", "approved")
      .gte("branch_head_approved_date", `${currentYear}-01-01`),
  ]);

  const byStatus = { pending: 0, approved: 0, rejected: 0 };
  for (const r of allResult.data ?? []) {
    if (r.status === "pending_branch_head") byStatus.pending++;
    else if (r.status === "approved") byStatus.approved++;
    else if (r.status === "rejected") byStatus.rejected++;
  }

  const monthMap = new Map<string, number>();
  for (const r of approvedResult.data ?? []) {
    if (!r.branch_head_approved_date) continue;
    const m = r.branch_head_approved_date.substring(5, 7);
    monthMap.set(m, (monthMap.get(m) ?? 0) + 1);
  }

  const monthlyApproved = Array.from({ length: 12 }, (_, i) => {
    const m = String(i + 1).padStart(2, "0");
    return { month: m, label: MONTH_LABELS[i], count: monthMap.get(m) ?? 0 };
  }).filter((m) => m.count > 0);

  return {
    totalAllTime: allResult.data?.length ?? 0,
    totalCurrentYear: currentYearResult.data?.length ?? 0,
    byStatus,
    monthlyApproved,
  };
}

export async function getBranchHeadAllRequests(branchHeadId: string): Promise<AllRequestSummary[]> {
  const supabase = createServerClient();
  const { data } = await supabase
    .from("leave_requests")
    .select("id, status, days_required, date_departure, date_return, date_submitted, staff:staff_id(name, rank, posting_branch)")
    .eq("selected_approving_authority_id", branchHeadId)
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

export async function getOrgStaffBalances(): Promise<StaffWithBalance[]> {
  const supabase = createServerClient();
  const currentYear = new Date().getFullYear();

  const [staffResult, takenResult] = await Promise.all([
    supabase.from("staff").select("*").neq("role", "admin").order("name"),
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
