import "server-only";
import { createServerClient } from "@/lib/supabase/server-client";
import type { StaffRole, StaffRow, StaffWithBalance } from "@/types/database";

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

// Days of approved leave a staff member has taken in a given calendar year.
// Single source of truth — the leave request action and every dashboard that
// displays a balance must agree on this number, so they all call through here.
export async function getDaysAlreadyTaken(
  staffId: string,
  year: number = new Date().getFullYear()
): Promise<number> {
  const supabase = createServerClient();
  const { data } = await supabase
    .from("leave_requests")
    .select("days_approved, days_required")
    .eq("staff_id", staffId)
    .eq("status", "approved")
    .gte("date_departure", `${year}-01-01`)
    .lt("date_departure", `${year + 1}-01-01`);

  return (data ?? []).reduce(
    (sum, row) => sum + (row.days_approved ?? row.days_required ?? 0),
    0
  );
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

  const currentYear = new Date().getFullYear();
  const [staffResult, approvedResult] = await Promise.all([
    supabase.from("staff").select("*").order("name"),
    supabase
      .from("leave_requests")
      .select("staff_id, days_approved, days_required")
      .eq("status", "approved")
      .gte("date_departure", `${currentYear}-01-01`)
      .lt("date_departure", `${currentYear + 1}-01-01`),
  ]);

  if (staffResult.error) throw staffResult.error;
  if (approvedResult.error) throw approvedResult.error;

  const takenByStaffId = new Map<string, number>();
  for (const row of approvedResult.data ?? []) {
    const days = row.days_approved ?? row.days_required ?? 0;
    if (row.staff_id) takenByStaffId.set(row.staff_id, (takenByStaffId.get(row.staff_id) ?? 0) + days);
  }

  return (staffResult.data ?? []).map((staff) => ({
    ...staff,
    daysAlreadyTaken: takenByStaffId.get(staff.id) ?? 0,
  }));
}
