"use server";

import { createServerClient } from "@/lib/supabase/server-client";
import { createAuthServerClient } from "@/lib/supabase/auth-server-client";
import type { StaffRole } from "@/types/database";

export type AdminResult = { success: true } | { success: false; error: string };

async function requireAdmin() {
  const authClient = await createAuthServerClient();
  const { data: { user } } = await authClient.auth.getUser();
  if (!user) return null;
  const db = createServerClient();
  const { data } = await db.from("staff").select("id, role").eq("auth_user_id", user.id).single();
  return data?.role === "admin" ? data : null;
}

export interface StaffFormInput {
  name: string;
  rank: string;
  postingBranch: string;
  email: string;
  role: StaffRole;
  annualEntitlement: number;
  basicAnnualPay: string;
  salaryRange: string;
  supervisorId: string;
  approvingAuthorityId: string;
  tempPassword?: string;
}

function buildPayload(input: StaffFormInput) {
  return {
    name: input.name.trim(),
    rank: input.rank.trim(),
    posting_branch: input.postingBranch.trim(),
    salary_range: input.salaryRange.trim(),
    email: input.email.trim().toLowerCase() || null,
    role: input.role,
    annual_entitlement: input.annualEntitlement,
    basic_annual_pay: input.basicAnnualPay ? Number(input.basicAnnualPay) : null,
    supervisor_id: input.supervisorId || null,
    approving_authority_id: input.approvingAuthorityId || null,
  };
}

export async function createStaff(input: StaffFormInput): Promise<AdminResult> {
  const admin = await requireAdmin();
  if (!admin) return { success: false, error: "Not authorised." };

  const password = input.tempPassword?.trim() ?? "";
  if (password.length < 6) {
    return { success: false, error: "Temporary password must be at least 6 characters." };
  }

  const email = input.email.trim().toLowerCase();
  const db = createServerClient();

  const { data: authData, error: authError } = await db.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { force_password_change: true },
  });

  if (authError) {
    return {
      success: false,
      error: authError.message.includes("already")
        ? "An account with that email already exists."
        : authError.message,
    };
  }

  const { error } = await db.from("staff").insert({
    ...buildPayload(input),
    auth_user_id: authData.user.id,
    force_password_change: true,
  });

  if (error) {
    await db.auth.admin.deleteUser(authData.user.id);
    return {
      success: false,
      error: error.message.includes("unique")
        ? "A staff record with that email already exists."
        : error.message,
    };
  }

  return { success: true };
}

export async function deleteStaff(staffId: string): Promise<AdminResult> {
  const admin = await requireAdmin();
  if (!admin) return { success: false, error: "Not authorised." };

  const db = createServerClient();

  // Fetch auth_user_id before deleting (the FK ON DELETE SET NULL already
  // preserves leave_request rows automatically when the staff row is removed).
  const { data: staffMember } = await db
    .from("staff")
    .select("auth_user_id")
    .eq("id", staffId)
    .single();

  const { error } = await db.from("staff").delete().eq("id", staffId);
  if (error) return { success: false, error: error.message };

  // Remove their login access after the DB record is gone.
  if (staffMember?.auth_user_id) {
    await db.auth.admin.deleteUser(staffMember.auth_user_id);
  }

  return { success: true };
}

export async function updateStaff(id: string, input: StaffFormInput): Promise<AdminResult> {
  const admin = await requireAdmin();
  if (!admin) return { success: false, error: "Not authorised." };

  const db = createServerClient();
  const { error } = await db.from("staff").update(buildPayload(input)).eq("id", id);

  if (error) {
    return {
      success: false,
      error: error.message.includes("unique")
        ? "A staff record with that email already exists."
        : error.message,
    };
  }
  return { success: true };
}
