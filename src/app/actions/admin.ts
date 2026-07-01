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

  const db = createServerClient();
  const { error } = await db.from("staff").insert(buildPayload(input));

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
