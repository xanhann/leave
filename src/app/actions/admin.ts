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

  // If a previous deletion left an orphaned auth user for this email,
  // remove it now so createUser can succeed.
  const { data: userList } = await db.auth.admin.listUsers();
  const orphan = userList?.users?.find((u) => u.email === email);
  if (orphan) {
    await db.auth.admin.deleteUser(orphan.id);
  }

  const { data: authData, error: authError } = await db.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { force_password_change: true },
  });

  if (authError) {
    return { success: false, error: authError.message };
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

  // Remove login access first so we catch any auth error before touching the DB.
  if (staffMember?.auth_user_id) {
    const { error: authError } = await db.auth.admin.deleteUser(staffMember.auth_user_id);
    if (authError) {
      return { success: false, error: `Failed to remove login access: ${authError.message}` };
    }
  }

  const { error } = await db.from("staff").delete().eq("id", staffId);
  if (error) return { success: false, error: error.message };

  return { success: true };
}

export async function resetStaffPassword(staffId: string, newPassword: string): Promise<AdminResult> {
  const admin = await requireAdmin();
  if (!admin) return { success: false, error: "Not authorised." };

  const trimmed = newPassword.trim();
  if (trimmed.length < 6) {
    return { success: false, error: "Password must be at least 6 characters." };
  }

  const db = createServerClient();

  const { data: staffMember } = await db
    .from("staff")
    .select("auth_user_id, email")
    .eq("id", staffId)
    .single();

  if (!staffMember) return { success: false, error: "Staff member not found." };

  let authUserId = staffMember.auth_user_id;

  if (!authUserId) {
    // No linked auth account — create one now using the staff email.
    const email = staffMember.email?.trim().toLowerCase();
    if (!email) {
      return { success: false, error: "This staff member has no email address. Add one before setting a password." };
    }

    // Remove any orphaned auth user for this email before creating a new one.
    const { data: userList } = await db.auth.admin.listUsers();
    const orphan = userList?.users?.find((u) => u.email === email);
    if (orphan) {
      await db.auth.admin.deleteUser(orphan.id);
    }

    const { data: authData, error: createError } = await db.auth.admin.createUser({
      email,
      password: trimmed,
      email_confirm: true,
      user_metadata: { force_password_change: true },
    });

    if (createError) return { success: false, error: createError.message };

    authUserId = authData.user.id;

    await db.from("staff").update({ auth_user_id: authUserId, force_password_change: true }).eq("id", staffId);
    return { success: true };
  }

  const { error: authError } = await db.auth.admin.updateUserById(authUserId, {
    password: trimmed,
    user_metadata: { force_password_change: true },
  });

  if (authError) return { success: false, error: authError.message };

  await db.from("staff").update({ force_password_change: true }).eq("id", staffId);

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

export async function checkExistingEmails(emails: string[]): Promise<string[]> {
  const admin = await requireAdmin();
  if (!admin) return [];
  if (emails.length === 0) return [];

  const normalized = emails.map((e) => e.trim().toLowerCase());
  const db = createServerClient();
  const { data } = await db.from("staff").select("email").in("email", normalized);
  return (data ?? []).map((r) => r.email).filter((e): e is string => e !== null);
}
