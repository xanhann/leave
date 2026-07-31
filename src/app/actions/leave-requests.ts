"use server";

import { createServerClient } from "@/lib/supabase/server-client";
import { createAuthServerClient } from "@/lib/supabase/auth-server-client";
import { getDaysAlreadyTaken } from "@/lib/data/staff";
import { findClashingRequest, describeClash } from "@/lib/data/leave-requests";
import { notifySupervisorNewRequest } from "@/lib/email/notifications";
import { calculateReturnDate, isWorkingDay, todayISO } from "@/lib/working-days";
import type { LeaveRequestRow } from "@/types/database";

// Only the facts the applicant actually gets to assert are accepted here.
// The staff record, entitlement, days already taken, and date of return are all
// derived server-side — a client cannot influence its own leave balance.
export interface SubmitLeaveRequestInput {
  selectedSupervisorId: string;
  previousYearApproved: number;
  daysRequired: number;
  dateDeparture: string;
  leaveAddress: string;
  phoneNo: string;
  cellPhone: string;
}

export type SubmitLeaveRequestResult =
  | { success: true; data: LeaveRequestRow }
  | { success: false; error: string };

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_DAYS_REQUIRED = 366;

function toWholeNumber(value: unknown): number | null {
  const n = Math.trunc(Number(value));
  return Number.isFinite(n) ? n : null;
}

export async function submitLeaveRequest(
  input: SubmitLeaveRequestInput
): Promise<SubmitLeaveRequestResult> {
  const authClient = await createAuthServerClient();
  const {
    data: { user },
  } = await authClient.auth.getUser();
  if (!user) return { success: false, error: "Not authenticated." };

  const supabase = createServerClient();

  // Resolve the applicant from the session — never from a client-supplied id.
  const { data: me } = await supabase
    .from("staff")
    .select("id, name, annual_entitlement")
    .eq("auth_user_id", user.id)
    .single();
  if (!me) {
    return { success: false, error: "Your account is not linked to a staff record." };
  }

  // ── Validate the applicant's own assertions ────────────────────────────────
  const daysRequired = toWholeNumber(input.daysRequired);
  if (daysRequired === null || daysRequired < 1 || daysRequired > MAX_DAYS_REQUIRED) {
    return {
      success: false,
      error: `Number of days required must be a whole number between 1 and ${MAX_DAYS_REQUIRED}.`,
    };
  }

  if (!DATE_RE.test(input.dateDeparture)) {
    return { success: false, error: "Date of departure is not a valid date." };
  }

  // Leave cannot be applied for retrospectively through this form. A scribe
  // transcribing a signed paper form goes through submitManualEntry instead,
  // which deliberately accepts past dates.
  if (input.dateDeparture < todayISO()) {
    return {
      success: false,
      error:
        "Date of departure cannot be in the past. Leave must be applied for before it is taken — " +
        "ask your administrator to record leave you have already started.",
    };
  }

  if (!isWorkingDay(input.dateDeparture)) {
    return {
      success: false,
      error: "Date of departure must be a working day (not a weekend or public holiday).",
    };
  }

  const leaveAddress = input.leaveAddress.trim();
  if (!leaveAddress) return { success: false, error: "Leave address is required." };

  // The selected supervisor must exist, hold the supervisor role, and not be the applicant.
  const { data: supervisor } = await supabase
    .from("staff")
    .select("id, role")
    .eq("id", input.selectedSupervisorId)
    .single();
  if (!supervisor || supervisor.role !== "supervisor") {
    return { success: false, error: "Please select a valid Immediate Supervisor." };
  }
  if (supervisor.id === me.id) {
    return { success: false, error: "You cannot send your own request to yourself for approval." };
  }

  // ── Derive the entitlement snapshot server-side ────────────────────────────
  const currentYearEntitlement = me.annual_entitlement;
  const daysAlreadyTaken = await getDaysAlreadyTaken(me.id);

  // Carried-over leave is self-declared on the paper form and has no record in
  // the database, so it is clamped to at most one year's entitlement. This is
  // the only entitlement figure the applicant can influence at all.
  const previousYearApproved = Math.min(
    Math.max(toWholeNumber(input.previousYearApproved) ?? 0, 0),
    currentYearEntitlement
  );

  const dateReturn = calculateReturnDate(input.dateDeparture, daysRequired);

  // One person cannot be on leave twice at once. Checked against live requests
  // only — a rejected one frees its dates back up.
  const clash = await findClashingRequest(me.id, input.dateDeparture, dateReturn);
  if (clash) {
    return { success: false, error: describeClash(clash) };
  }

  const { data, error } = await supabase
    .from("leave_requests")
    .insert({
      staff_id: me.id,
      selected_supervisor_id: supervisor.id,
      previous_year_approved: previousYearApproved,
      current_year_entitlement: currentYearEntitlement,
      days_already_taken: daysAlreadyTaken,
      days_required: daysRequired,
      date_departure: input.dateDeparture,
      date_return: dateReturn,
      leave_address: leaveAddress,
      phone_no: input.phoneNo.trim() || null,
      cell_phone: input.cellPhone.trim() || null,
      status: "pending_supervisor" as const,
    })
    .select()
    .single();

  if (error) {
    return { success: false, error: error.message };
  }

  await notifySupervisorNewRequest(
    supervisor.id,
    me.name,
    daysRequired,
    input.dateDeparture,
    dateReturn
  );

  return { success: true, data };
}
