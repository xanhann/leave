"use server";

import { createServerClient } from "@/lib/supabase/server-client";
import { calculateReturnDate } from "@/lib/working-days";
import { getDaysChargedInYear } from "@/lib/data/staff";
import { describeShortfall, findBalanceShortfall, yearOf } from "@/lib/leave-balance";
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

// The day limits the client modals enforce (recommendation ≤ days requested,
// approval ≤ recommendation) must also hold here, so both guards return the
// figures needed to re-check them server-side.
type RequestGuard =
  | {
      ok: true;
      daysRequired: number;
      recommendationDays: number | null;
      dateDeparture: string;
      staffId: string | null;
    }
  | { ok: false; error: string };

function toWholeNumber(value: unknown): number | null {
  const n = Math.trunc(Number(value));
  return Number.isFinite(n) ? n : null;
}

// Checks that the request's stored selected_supervisor_id matches the caller.
async function verifyApplicantSupervisor(
  db: ReturnType<typeof createServerClient>,
  requestId: string,
  supervisorId: string
): Promise<RequestGuard> {
  const { data: req } = await db
    .from("leave_requests")
    .select("selected_supervisor_id, staff_id, days_required, recommendation_days, date_departure")
    .eq("id", requestId)
    .single();
  if (!req) return { ok: false, error: "Request not found." };
  if (req.selected_supervisor_id !== supervisorId)
    return { ok: false, error: "You are not the assigned supervisor for this request." };
  return {
    ok: true,
    daysRequired: req.days_required,
    recommendationDays: req.recommendation_days,
    dateDeparture: req.date_departure,
    staffId: req.staff_id,
  };
}

// Checks that the request's stored selected_approving_authority_id matches the caller.
async function verifyApplicantBranchHead(
  db: ReturnType<typeof createServerClient>,
  requestId: string,
  branchHeadId: string
): Promise<RequestGuard> {
  const { data: req } = await db
    .from("leave_requests")
    .select("selected_approving_authority_id, staff_id, days_required, recommendation_days, date_departure")
    .eq("id", requestId)
    .single();
  if (!req) return { ok: false, error: "Request not found." };
  if (req.selected_approving_authority_id !== branchHeadId)
    return { ok: false, error: "You are not the assigned approving authority for this request." };
  return {
    ok: true,
    daysRequired: req.days_required,
    recommendationDays: req.recommendation_days,
    dateDeparture: req.date_departure,
    staffId: req.staff_id,
  };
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

  // Safety: a supervisor cannot route a request to themselves.
  if (selectedApprovingAuthorityId === me.id)
    return {
      success: false,
      error:
        "The approving authority cannot be the same person as the supervisor. Please contact your administrator.",
    };

  const db = createServerClient();

  // The chosen approving authority must exist and hold that role.
  const { data: authority } = await db
    .from("staff")
    .select("id, role")
    .eq("id", selectedApprovingAuthorityId)
    .single();
  if (!authority || authority.role !== "branch_head")
    return { success: false, error: "Please select a valid Approving Authority." };

  const guard = await verifyApplicantSupervisor(db, requestId, me.id);
  if (!guard.ok) return { success: false, error: guard.error };

  const days = toWholeNumber(recommendationDays);
  if (days === null || days < 1)
    return { success: false, error: "Recommended number of days must be greater than zero." };
  if (days > guard.daysRequired)
    return {
      success: false,
      error: `Recommended days cannot exceed the ${guard.daysRequired} day(s) requested.`,
    };

  const { error } = await db
    .from("leave_requests")
    .update({
      status: "pending_branch_head",
      selected_approving_authority_id: selectedApprovingAuthorityId,
      supervisor_approval_status: "approved",
      supervisor_comments: comments || null,
      supervisor_approved_date: new Date().toISOString(),
      recommendation_days: days,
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
  const guard = await verifyApplicantSupervisor(db, requestId, me.id);
  if (!guard.ok) return { success: false, error: guard.error };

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
  const guard = await verifyApplicantBranchHead(db, requestId, me.id);
  if (!guard.ok) return { success: false, error: guard.error };

  // Approved days may not exceed the supervisor's recommendation, or the days
  // requested when no recommendation was recorded.
  const maxDays = guard.recommendationDays ?? guard.daysRequired;
  const days = toWholeNumber(daysApproved);
  if (days === null || days < 1)
    return { success: false, error: "Days approved must be greater than zero." };
  if (days > maxDays)
    return {
      success: false,
      error:
        guard.recommendationDays != null
          ? `Days approved cannot exceed the supervisor's recommendation of ${maxDays} day(s).`
          : `Days approved cannot exceed the ${maxDays} day(s) requested.`,
    };

  let advance: number | null = null;
  if (leaveAdvanceAmount != null) {
    advance = toWholeNumber(leaveAdvanceAmount);
    if (advance === null || advance < 0)
      return { success: false, error: "Leave advance must be zero or greater." };
  }

  // Approval is the point leave is actually granted, so it must still fit the
  // applicant's balance for each year it falls in. Only approved leave counts
  // here — other requests still in progress are checked when they are approved.
  if (guard.staffId) {
    const { data: applicant } = await db
      .from("staff")
      .select("annual_entitlement")
      .eq("id", guard.staffId)
      .single();
    if (applicant) {
      const leaveYear = yearOf(guard.dateDeparture);
      const usedByYear = new Map<number, number>();
      for (const year of [leaveYear, leaveYear + 1, leaveYear + 2]) {
        usedByYear.set(year, await getDaysChargedInYear(guard.staffId, year));
      }
      const shortfall = findBalanceShortfall(
        guard.dateDeparture,
        days,
        applicant.annual_entitlement,
        (year) => usedByYear.get(year) ?? 0
      );
      if (shortfall) {
        return {
          success: false,
          error: `${describeShortfall(shortfall)} Approve fewer days, or reject the request.`,
        };
      }
    }
  }

  // The stored return date was derived from the days originally requested. If a
  // different number is approved, that date now describes an absence the
  // applicant is not actually taking — it would print on the form and make
  // adjacent requests look like they overlap. Recompute it from the departure
  // date and the days actually granted.
  const dateReturn = calculateReturnDate(guard.dateDeparture, days);

  const { error } = await db
    .from("leave_requests")
    .update({
      status: "approved",
      branch_head_approval_status: "approved",
      branch_head_comments: comments || null,
      branch_head_approved_date: new Date().toISOString(),
      days_approved: days,
      date_return: dateReturn,
      leave_advance_amount: advance,
    })
    .eq("id", requestId)
    .eq("status", "pending_branch_head");

  if (!error) await notifyStaffApproved(requestId, days, advance);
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
  const guard = await verifyApplicantBranchHead(db, requestId, me.id);
  if (!guard.ok) return { success: false, error: guard.error };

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
