"use server";

import { createServerClient } from "@/lib/supabase/server-client";
import { notifySupervisorNewRequest } from "@/lib/email/notifications";
import type { LeaveRequestRow } from "@/types/database";

export interface SubmitLeaveRequestInput {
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
}

export type SubmitLeaveRequestResult =
  | { success: true; data: LeaveRequestRow }
  | { success: false; error: string };

export async function submitLeaveRequest(
  input: SubmitLeaveRequestInput
): Promise<SubmitLeaveRequestResult> {
  const supabase = createServerClient();

  const { data, error } = await supabase
    .from("leave_requests")
    .insert({
      staff_id: input.staffId,
      previous_year_approved: input.previousYearApproved,
      current_year_entitlement: input.currentYearEntitlement,
      days_already_taken: input.daysAlreadyTaken,
      days_required: input.daysRequired,
      date_departure: input.dateDeparture,
      date_return: input.dateReturn,
      leave_address: input.leaveAddress,
      phone_no: input.phoneNo || null,
      cell_phone: input.cellPhone,
      status: "pending_supervisor" as const,
    })
    .select()
    .single();

  if (error) {
    return { success: false, error: error.message };
  }

  await notifySupervisorNewRequest(
    input.staffId,
    input.daysRequired,
    input.dateDeparture,
    input.dateReturn
  );

  return { success: true, data };
}
