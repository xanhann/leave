"use server";

import { createServerClient } from "@/lib/supabase/server-client";
import { createAuthServerClient } from "@/lib/supabase/auth-server-client";
import type { WorkflowStatus, ApprovalStatus } from "@/types/database";

export type ManualEntryInput = {
  staffId: string;
  previousYearApproved: number;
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

  const totalLeaveDue = input.previousYearApproved + input.currentYearEntitlement;
  const balanceOfLeave = Math.max(0, totalLeaveDue - input.daysAlreadyTaken);

  // Derive overall workflow status from supervisor/BH approval statuses.
  let status: WorkflowStatus;
  if (input.supervisorApprovalStatus === "rejected") {
    status = "rejected";
  } else if (input.supervisorApprovalStatus === "pending") {
    status = "pending_supervisor";
  } else if (input.branchHeadApprovalStatus === "approved") {
    status = "approved";
  } else if (input.branchHeadApprovalStatus === "rejected") {
    status = "rejected";
  } else {
    status = "pending_branch_head";
  }

  const { data, error } = await db
    .from("leave_requests")
    .insert({
      staff_id: input.staffId,
      previous_year_approved: input.previousYearApproved,
      current_year_entitlement: input.currentYearEntitlement,
      total_leave_due: totalLeaveDue,
      days_already_taken: input.daysAlreadyTaken,
      balance_of_leave: balanceOfLeave,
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
      entry_method: "manual",
    })
    .select("id")
    .single();

  if (error) return { success: false, error: error.message };
  return { success: true, id: data.id };
}
