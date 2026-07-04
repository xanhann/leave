import "server-only";
import { createServerClient } from "@/lib/supabase/server-client";
import type { WorkflowStatus } from "@/types/database";

export type PendingItem = {
  id: string;
  staffName: string;
  dateDeparture: string;
  dateReturn: string;
  daysRequired: number;
  status: WorkflowStatus;
  dateSubmitted: string;
  // True when the selected supervisor/authority was deleted (ON DELETE SET NULL)
  // and the request is now effectively unrouted.
  isOrphaned: boolean;
};

export type AdminStats = {
  totalStaff: number;
  yearRequests: { status: string; count: number }[];
  pendingPipeline: PendingItem[];
  manualEntries: number;
  digitalEntries: number;
};

export async function getAdminStats(year: number): Promise<AdminStats> {
  const supabase = createServerClient();

  const [staffCount, yearRequestData, pendingData] = await Promise.all([
    supabase
      .from("staff")
      .select("id", { count: "exact", head: true })
      .neq("role", "admin"),
    supabase
      .from("leave_requests")
      .select("status, entry_method")
      .gte("date_submitted", `${year}-01-01`)
      .lt("date_submitted", `${year + 1}-01-01`),
    supabase
      .from("leave_requests")
      .select(
        "id, staff_id, date_departure, date_return, days_required, status, date_submitted, selected_supervisor_id, selected_approving_authority_id"
      )
      .in("status", ["pending_supervisor", "pending_branch_head"] as WorkflowStatus[])
      .order("date_submitted", { ascending: true }),
  ]);

  const statusMap = new Map<string, number>();
  let manualEntries = 0;
  let digitalEntries = 0;
  for (const r of yearRequestData.data ?? []) {
    statusMap.set(r.status, (statusMap.get(r.status) ?? 0) + 1);
    if (r.entry_method === "manual") manualEntries++;
    else digitalEntries++;
  }

  const pendingItems = pendingData.data ?? [];
  const staffIdSet = [
    ...new Set(
      pendingItems.map((r) => r.staff_id).filter((id): id is string => id !== null)
    ),
  ];

  let nameMap = new Map<string, string>();
  if (staffIdSet.length > 0) {
    const { data } = await supabase
      .from("staff")
      .select("id, name")
      .in("id", staffIdSet);
    nameMap = new Map((data ?? []).map((s) => [s.id, s.name]));
  }

  return {
    totalStaff: staffCount.count ?? 0,
    yearRequests: Array.from(statusMap.entries()).map(([status, count]) => ({
      status,
      count,
    })),
    manualEntries,
    digitalEntries,
    pendingPipeline: pendingItems.map((r) => {
      const isOrphaned =
        (r.status === "pending_supervisor" && r.selected_supervisor_id === null) ||
        (r.status === "pending_branch_head" && r.selected_approving_authority_id === null);
      return {
        id: r.id,
        staffName: r.staff_id ? (nameMap.get(r.staff_id) ?? "Unknown") : "Unknown",
        dateDeparture: r.date_departure,
        dateReturn: r.date_return,
        daysRequired: r.days_required,
        status: r.status as WorkflowStatus,
        dateSubmitted: r.date_submitted,
        isOrphaned,
      };
    }),
  };
}
