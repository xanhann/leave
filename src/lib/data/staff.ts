import "server-only";
import { createServerClient } from "@/lib/supabase/server-client";
import { daysChargedInYear } from "@/lib/leave-balance";
import type { StaffRole, StaffRow, StaffWithBalance, WorkflowStatus } from "@/types/database";

export type StaffOption = { id: string; name: string; rank: string };

// Lightweight staff record used in admin dropdowns and the staff directory.
export type StaffBasic = Pick<StaffRow, "id" | "name" | "rank" | "posting_branch" | "role" | "email" | "supervisor_id" | "approving_authority_id" | "annual_entitlement" | "basic_annual_pay" | "salary_range">;

// Admin: full staff list with supervisor/branch-head names resolved.
export type StaffWithOfficials = StaffBasic & {
  supervisorName: string | null;
  approvingAuthorityName: string | null;
};

export async function getAllStaffBasic(): Promise<StaffBasic[]> {
  const supabase = createServerClient();
  const { data, error } = await supabase
    .from("staff")
    .select("id, name, rank, posting_branch, role, email, supervisor_id, approving_authority_id, annual_entitlement, basic_annual_pay, salary_range")
    .order("name");
  if (error) throw error;
  return data ?? [];
}

export async function getStaffWithOfficials(): Promise<StaffWithOfficials[]> {
  const all = await getAllStaffBasic();
  const nameById = new Map(all.map((s) => [s.id, s.name]));
  return all.map((s) => ({
    ...s,
    supervisorName: s.supervisor_id ? (nameById.get(s.supervisor_id) ?? null) : null,
    approvingAuthorityName: s.approving_authority_id ? (nameById.get(s.approving_authority_id) ?? null) : null,
  }));
}

export async function getSupervisors(): Promise<StaffOption[]> {
  const supabase = createServerClient();
  const { data, error } = await supabase
    .from("staff")
    .select("id, name, rank")
    .eq("role", "supervisor")
    .order("name");
  if (error) throw error;
  return data ?? [];
}

export async function getApprovingAuthorities(): Promise<StaffOption[]> {
  const supabase = createServerClient();
  const { data, error } = await supabase
    .from("staff")
    .select("id, name, rank")
    .eq("role", "branch_head")
    .order("name");
  if (error) throw error;
  return data ?? [];
}

export async function getStaffRole(authUserId: string): Promise<StaffRole | null> {
  const supabase = createServerClient();
  const { data } = await supabase.from("staff").select("role").eq("auth_user_id", authUserId).single();
  return (data?.role as StaffRole) ?? null;
}

// Days of leave charged to a staff member in a given calendar year.
// Single source of truth — the leave request action, the approval action and
// every dashboard that displays a balance must agree on this number, so they
// all call through here.
//
// Entitlement resets on 31 December with no carry-over, so only days falling
// inside `year` count: leave that runs over the year end is split, its December
// days charged to the old year and the rest to the new one.
//
// By default only approved leave counts (what has been taken). Pass
// `includePending` to also count requests still in progress — used when
// checking a new request, so two pending requests cannot together overdraw.
export async function getDaysChargedInYear(
  staffId: string,
  year: number,
  opts: { includePending?: boolean; excludeRequestId?: string } = {}
): Promise<number> {
  const supabase = createServerClient();
  const statuses: WorkflowStatus[] = opts.includePending
    ? ["approved", "pending_supervisor", "pending_branch_head"]
    : ["approved"];

  let query = supabase
    .from("leave_requests")
    .select("status, date_departure, days_required, recommendation_days, days_approved")
    .eq("staff_id", staffId)
    .in("status", statuses)
    // Any period that touches the year: starts before it ends, returns after it starts.
    .lt("date_departure", `${year + 1}-01-01`)
    .gt("date_return", `${year}-01-01`);
  if (opts.excludeRequestId) query = query.neq("id", opts.excludeRequestId);

  const { data, error } = await query;
  if (error) throw error;
  return daysChargedInYear(data ?? [], year);
}

// Days of approved leave a staff member has taken in a given calendar year.
export async function getDaysAlreadyTaken(
  staffId: string,
  year: number = new Date().getFullYear()
): Promise<number> {
  return getDaysChargedInYear(staffId, year);
}

// Approved days taken in `year`, for every staff member at once (dashboards).
export async function getDaysTakenByStaff(year: number): Promise<Map<string, number>> {
  const supabase = createServerClient();
  const { data, error } = await supabase
    .from("leave_requests")
    .select("staff_id, status, date_departure, days_required, recommendation_days, days_approved")
    .eq("status", "approved")
    .lt("date_departure", `${year + 1}-01-01`)
    .gt("date_return", `${year}-01-01`);
  if (error) throw error;

  const rowsByStaff = new Map<string, NonNullable<typeof data>>();
  for (const row of data ?? []) {
    if (!row.staff_id) continue;
    const rows = rowsByStaff.get(row.staff_id) ?? [];
    rows.push(row);
    rowsByStaff.set(row.staff_id, rows);
  }

  const taken = new Map<string, number>();
  for (const [staffId, rows] of rowsByStaff) taken.set(staffId, daysChargedInYear(rows, year));
  return taken;
}

export async function getStaffForUser(authUserId: string): Promise<StaffWithBalance | null> {
  const supabase = createServerClient();

  const { data: staff, error } = await supabase
    .from("staff")
    .select("*")
    .eq("auth_user_id", authUserId)
    .single();

  if (error || !staff) return null;

  const daysAlreadyTaken = await getDaysAlreadyTaken(staff.id);

  return { ...staff, daysAlreadyTaken };
}

export async function getStaffList(): Promise<StaffWithBalance[]> {
  const supabase = createServerClient();

  const [staffResult, takenByStaffId] = await Promise.all([
    supabase.from("staff").select("*").order("name"),
    getDaysTakenByStaff(new Date().getFullYear()),
  ]);

  if (staffResult.error) throw staffResult.error;

  return (staffResult.data ?? []).map((staff) => ({
    ...staff,
    daysAlreadyTaken: takenByStaffId.get(staff.id) ?? 0,
  }));
}
