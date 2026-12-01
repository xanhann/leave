"use server";

import { createServerClient } from "@/lib/supabase/server-client";
import { createAuthServerClient } from "@/lib/supabase/auth-server-client";
import { deriveWorkflowStatus } from "@/lib/workflow-status";
import { findClashingRequest, describeClash } from "@/lib/data/leave-requests";
import type { WorkflowStatus, ApprovalStatus } from "@/types/database";

// Note on dates: unlike submitLeaveRequest, nothing here rejects a date in the
// past. A scribe transcribes a signed paper form, which is retrospective by
// definition — the leave may already have been taken. Do not add a
// "not before today" rule to this path.
export type ManualEntryInput = {
  staffId: string;
  applicantDate: string; // Section 8 — date the applicant signed the paper form
  currentYearEntitlement: number;
  daysAlreadyTaken: number;
  daysRequired: number;
  dateDeparture: string;
  dateReturn: string;
  leaveAddress: string;
  phoneNo: string;
  cellPhone: string;
  // Supervisor section (Section 9)
  selectedSupervisorId: string | null;
  supervisorApprovalStatus: ApprovalStatus;
  supervisorComments: string;
  supervisorApprovedDate: string;
  recommendationDays: number | null;
  // Branch head section (Section 10)
  selectedApprovingAuthorityId: string | null;
  branchHeadApprovalStatus: ApprovalStatus;
  branchHeadComments: string;
  branchHeadApprovedDate: string;
  daysApproved: number | null;
  leaveAdvanceAmount: number | null;
};

export type ManualEntryResult = { success: true; id: string } | { success: false; error: string };

// describeClash is written for the applicant reading it. A scribe is entering
// the form on someone else's behalf, so the wording is reframed for them.
function describeClashForScribe(clash: Parameters<typeof describeClash>[0]): string {
  return describeClash(clash)
    .replace("This overlaps leave you have", "This applicant already has leave")
    .replace("until you return on", "returning on")
    .replace("Choose dates outside that period, or cancel the other request first.",
             "Check whether this paper form has already been entered.");
}

function deriveStatus(input: ManualEntryInput): WorkflowStatus {
  return deriveWorkflowStatus(input.supervisorApprovalStatus, input.branchHeadApprovalStatus);
}

function buildPayload(input: ManualEntryInput, status: WorkflowStatus) {
  return {
    staff_id: input.staffId,
    date_submitted: input.applicantDate || new Date().toISOString().split("T")[0],
    // Leave resets on 31 December and nothing is carried forward.
    previous_year_approved: 0,
    current_year_entitlement: input.currentYearEntitlement,
    days_already_taken: input.daysAlreadyTaken,
    days_required: input.daysRequired,
    date_departure: input.dateDeparture,
    date_return: input.dateReturn,
    leave_address: input.leaveAddress,
    phone_no: input.phoneNo || null,
    cell_phone: input.cellPhone || null,
    status,
    selected_supervisor_id: input.selectedSupervisorId || null,
    supervisor_approval_status: input.supervisorApprovalStatus,
    supervisor_comments: input.supervisorComments || null,
    supervisor_approved_date: input.supervisorApprovedDate || null,
    recommendation_days: input.recommendationDays,
    selected_approving_authority_id: input.selectedApprovingAuthorityId || null,
    branch_head_approval_status: input.branchHeadApprovalStatus,
    branch_head_comments: input.branchHeadComments || null,
    branch_head_approved_date: input.branchHeadApprovedDate || null,
    days_approved: input.daysApproved,
    leave_advance_amount: input.leaveAdvanceAmount,
    entry_method: "manual" as const,
  };
}

export async function submitManualEntry(input: ManualEntryInput): Promise<ManualEntryResult> {
  const authClient = await createAuthServerClient();
  const { data: { user } } = await authClient.auth.getUser();
  if (!user) return { success: false, error: "Not authenticated." };

  const db = createServerClient();
  const { data: me } = await db
    .from("staff")
    .select("id, role")
    .eq("auth_user_id", user.id)
    .single();
  if (!me || me.role !== "scribe") return { success: false, error: "Not authorised." };

  const status = deriveStatus(input);

  // Same rule as the staff form: one person cannot be on leave twice at once.
  // A duplicate paper form is the likeliest cause of a clash here.
  const clash = await findClashingRequest(input.staffId, input.dateDeparture, input.dateReturn);
  if (clash) return { success: false, error: describeClashForScribe(clash) };

  const { data, error } = await db
    .from("leave_requests")
    .insert({
      ...buildPayload(input, status),
      created_by_id: me.id,
      scribe_created_at: new Date().toISOString(),
    })
    .select("id")
    .single();

  if (error) return { success: false, error: error.message };
  return { success: true, id: data.id };
}

export async function updateManualEntry(requestId: string, input: ManualEntryInput): Promise<ManualEntryResult> {
  const authClient = await createAuthServerClient();
  const { data: { user } } = await authClient.auth.getUser();
  if (!user) return { success: false, error: "Not authenticated." };

  const db = createServerClient();
  const { data: me } = await db
    .from("staff")
    .select("id, name, role")
    .eq("auth_user_id", user.id)
    .single();
  if (!me || me.role !== "scribe") return { success: false, error: "Not authorised." };

  const status = deriveStatus(input);

  // Exclude this record, or an unchanged period would clash with itself.
  const clash = await findClashingRequest(
    input.staffId,
    input.dateDeparture,
    input.dateReturn,
    requestId
  );
  if (clash) return { success: false, error: describeClashForScribe(clash) };

  // Scope the update to a manual entry this scribe created. Without these two
  // filters any scribe could pass an arbitrary request id and overwrite someone
  // else's request — including an approved digital one.
  const { data: updated, error } = await db
    .from("leave_requests")
    .update({
      ...buildPayload(input, status),
      last_edited_by: me.name,
      last_edited_at: new Date().toISOString(),
    })
    .eq("id", requestId)
    .eq("entry_method", "manual")
    .eq("created_by_id", me.id)
    .select("id");

  if (error) return { success: false, error: error.message };
  if (!updated || updated.length === 0) {
    return {
      success: false,
      error: "Entry not found, or it was not created by you. You can only edit your own manual entries.",
    };
  }
  return { success: true, id: requestId };
}
