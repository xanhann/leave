"use server";

import { createServerClient } from "@/lib/supabase/server-client";
import { createAuthServerClient } from "@/lib/supabase/auth-server-client";
import { notifySupervisorNewRequest } from "@/lib/email/notifications";
import type { LeaveRequestRow } from "@/types/database";

export interface SubmitLeaveRequestInput {
  staffId: string;
  selectedSupervisorId: string;
  previousYearApproved: number;
  currentYearEntitlement: number;
  daysAlreadyTaken: number;
  daysRequired: number;
  dateDeparture: string;
  dateReturn: string;
  leaveAddress: string;
  phoneNo: string;
  cellPhone: string;
}

export type SubmitLeaveRequestResult =
  | { success: true; data: LeaveRequestRow }
  | { success: false; error: string };

export async function submitLeaveRequest(
  input: SubmitLeaveRequestInput
): Promise<SubmitLeaveRequestResult> {
  const authClient = await createAuthServerClient();
  const {
    data: { user },
  } = await authClient.auth.getUser();
  if (!user) return { success: false, error: "Not authenticated." };

  const supabase = createServerClient();

  // Verify the caller owns the staff record they are submitting for.
  const { data: callerStaff } = await supabase
    .from("staff")
    .select("id, name")
    .eq("id", input.staffId)
    .eq("auth_user_id", user.id)
    .single();
  if (!callerStaff) return { success: false, error: "Not authorised." };

  const { data, error } = await supabase
    .from("leave_requests")
    .insert({
      staff_id: input.staffId,
      selected_supervisor_id: input.selectedSupervisorId,
      previous_year_approved: input.previousYearApproved,
      current_year_entitlement: input.currentYearEntitlement,
      days_already_taken: input.daysAlreadyTaken,
      days_required: input.daysRequired,
      date_departure: input.dateDeparture,
      date_return: input.dateReturn,
      leave_address: input.leaveAddress,
      phone_no: input.phoneNo || null,
      cell_phone: input.cellPhone || null,
      status: "pending_supervisor" as const,
    })
    .select()
    .single();

  if (error) {
    return { success: false, error: error.message };
  }

  await notifySupervisorNewRequest(
    input.selectedSupervisorId,
    callerStaff.name,
    input.daysRequired,
    input.dateDeparture,
    input.dateReturn
  );

  return { success: true, data };
}
