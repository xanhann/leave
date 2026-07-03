"use server";

import { createServerClient } from "@/lib/supabase/server-client";
import { createAuthServerClient } from "@/lib/supabase/auth-server-client";
import {
  notifyBranchHeadPendingApproval,
  notifyStaffApproved,
  notifyStaffRejected,
} from "@/lib/email/notifications";

export type WorkflowResult = { success: true } | { success: false; error: string };

// ─── helpers ─────────────────────────────────────────────────────────────────

async function getCurrentStaff() {
  const authClient = await createAuthServerClient();
  const {
    data: { user },
  } = await authClient.auth.getUser();
  if (!user) return null;

  const db = createServerClient();
  const { data } = await db
    .from("staff")
    .select("id, role, supervisor_id, approving_authority_id")
    .eq("auth_user_id", user.id)
    .single();
  return data ?? null;
}

// Checks that the request's stored selected_supervisor_id matches the caller.
async function verifyApplicantSupervisor(
  db: ReturnType<typeof createServerClient>,
  requestId: string,
  supervisorId: string
) {
  const { data: req } = await db
    .from("leave_requests")
    .select("selected_supervisor_id")
    .eq("id", requestId)
    .single();
  if (!req) return "Request not found.";
  if (req.selected_supervisor_id !== supervisorId)
    return "You are not the assigned supervisor for this request.";
  return null;
}

// Checks that the request's stored selected_approving_authority_id matches the caller.
async function verifyApplicantBranchHead(
  db: ReturnType<typeof createServerClient>,
  requestId: string,
  branchHeadId: string
) {
  const { data: req } = await db
    .from("leave_requests")
    .select("selected_approving_authority_id")
    .eq("id", requestId)
    .single();
  if (!req) return "Request not found.";
  if (req.selected_approving_authority_id !== branchHeadId)
    return "You are not the assigned approving authority for this request.";
  return null;
}

// ─── supervisor actions ───────────────────────────────────────────────────────

export async function approveBySupervisor(
  requestId: string,
  comments: string,
  selectedApprovingAuthorityId: string,
  recommendationDays: number
): Promise<WorkflowResult> {
  const me = await getCurrentStaff();
  if (!me || me.role !== "supervisor")
    return { success: false, error: "Not authorised." };

  if (recommendationDays <= 0)
    return { success: false, error: "Recommended number of days must be greater than zero." };

  // Safety: a supervisor cannot route a request to themselves.
  if (selectedApprovingAuthorityId === me.id)
    return {
      success: false,
      error:
        "The approving authority cannot be the same person as the supervisor. Please contact your administrator.",
    };

  const db = createServerClient();
  const authErr = await verifyApplicantSupervisor(db, requestId, me.id);
  if (authErr) return { success: false, error: authErr };

  const { error } = await db
    .from("leave_requests")
    .update({
      status: "pending_branch_head",
      selected_approving_authority_id: selectedApprovingAuthorityId,
      supervisor_approval_status: "approved",
      supervisor_comments: comments || null,
      supervisor_approved_date: new Date().toISOString(),
      recommendation_days: recommendationDays,
    })
    .eq("id", requestId)
    .eq("status", "pending_supervisor");

  if (!error) await notifyBranchHeadPendingApproval(requestId);
  return error ? { success: false, error: error.message } : { success: true };
}

export async function rejectBySupervisor(
  requestId: string,
  comments: string
): Promise<WorkflowResult> {
  const me = await getCurrentStaff();
  if (!me || me.role !== "supervisor")
    return { success: false, error: "Not authorised." };

  const db = createServerClient();
  const authErr = await verifyApplicantSupervisor(db, requestId, me.id);
  if (authErr) return { success: false, error: authErr };

  const { error } = await db
    .from("leave_requests")
    .update({
      status: "rejected",
      supervisor_approval_status: "rejected",
      supervisor_comments: comments || null,
      supervisor_approved_date: new Date().toISOString(),
    })
    .eq("id", requestId)
    .eq("status", "pending_supervisor");

  if (!error) await notifyStaffRejected(requestId, "supervisor", comments || null);
  return error ? { success: false, error: error.message } : { success: true };
}

// ─── branch head actions ──────────────────────────────────────────────────────

export async function approveByBranchHead(
  requestId: string,
  comments: string,
  daysApproved: number,
  leaveAdvanceAmount: number | null
): Promise<WorkflowResult> {
  const me = await getCurrentStaff();
  if (!me || me.role !== "branch_head")
    return { success: false, error: "Not authorised." };

  const db = createServerClient();
  const authErr = await verifyApplicantBranchHead(db, requestId, me.id);
  if (authErr) return { success: false, error: authErr };

  const { error } = await db
    .from("leave_requests")
    .update({
      status: "approved",
      branch_head_approval_status: "approved",
      branch_head_comments: comments || null,
      branch_head_approved_date: new Date().toISOString(),
      days_approved: daysApproved,
      leave_advance_amount: leaveAdvanceAmount,
    })
    .eq("id", requestId)
    .eq("status", "pending_branch_head");

  if (!error) await notifyStaffApproved(requestId, daysApproved, leaveAdvanceAmount);
  return error ? { success: false, error: error.message } : { success: true };
}

export async function rejectByBranchHead(
  requestId: string,
  comments: string
): Promise<WorkflowResult> {
  const me = await getCurrentStaff();
  if (!me || me.role !== "branch_head")
    return { success: false, error: "Not authorised." };

  const db = createServerClient();
  const authErr = await verifyApplicantBranchHead(db, requestId, me.id);
  if (authErr) return { success: false, error: authErr };

  const { error } = await db
    .from("leave_requests")
    .update({
      status: "rejected",
      branch_head_approval_status: "rejected",
      branch_head_comments: comments || null,
      branch_head_approved_date: new Date().toISOString(),
    })
    .eq("id", requestId)
    .eq("status", "pending_branch_head");

  if (!error) await notifyStaffRejected(requestId, "branch_head", comments || null);
  return error ? { success: false, error: error.message } : { success: true };
}
