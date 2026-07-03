import "server-only";
import { createServerClient } from "@/lib/supabase/server-client";
import { resend, FROM_ADDRESS, APP_URL } from "@/lib/email/client";
import {
  newRequestEmail,
  supervisorApprovedEmail,
  approvedEmail,
  rejectedEmail,
} from "@/lib/email/templates";

// All functions return void and swallow errors so that a failed email
// never blocks or rolls back the workflow action that triggered it.

export async function notifySupervisorNewRequest(
  supervisorId: string,
  applicantName: string,
  daysRequired: number,
  dateDeparture: string,
  dateReturn: string
): Promise<void> {
  if (!resend) return;
  try {
    const db = createServerClient();
    const { data: supervisor } = await db
      .from("staff")
      .select("name, email")
      .eq("id", supervisorId)
      .single();
    if (!supervisor?.email) return;

    const { subject, html } = newRequestEmail({
      applicantName,
      daysRequired,
      dateDeparture,
      dateReturn,
      supervisorName: supervisor.name,
      appUrl: APP_URL,
    });

    await resend.emails.send({
      from: FROM_ADDRESS,
      to: supervisor.email,
      subject,
      html,
    });
  } catch (err) {
    console.error("[email] notifySupervisorNewRequest failed:", err);
  }
}

export async function notifyBranchHeadPendingApproval(requestId: string): Promise<void> {
  if (!resend) return;
  try {
    const db = createServerClient();

    // Fetch the request — the selected approving authority and supervisor
    // are stored directly on the request record.
    const { data: req } = await db
      .from("leave_requests")
      .select(
        "staff_id, days_required, date_departure, date_return, supervisor_comments, selected_approving_authority_id, selected_supervisor_id"
      )
      .eq("id", requestId)
      .single();
    if (!req?.selected_approving_authority_id) return;

    const [applicantResult, branchHeadResult, supervisorNameResult] = await Promise.all([
      req.staff_id
        ? db.from("staff").select("name").eq("id", req.staff_id).single()
        : Promise.resolve({ data: null }),
      db.from("staff").select("name, email").eq("id", req.selected_approving_authority_id).single(),
      req.selected_supervisor_id
        ? db.from("staff").select("name").eq("id", req.selected_supervisor_id).single()
        : Promise.resolve({ data: null }),
    ]);

    if (!branchHeadResult.data?.email) return;

    const { subject, html } = supervisorApprovedEmail({
      applicantName: applicantResult.data?.name ?? "Unknown",
      daysRequired: req.days_required,
      dateDeparture: req.date_departure,
      dateReturn: req.date_return,
      supervisorName: supervisorNameResult.data?.name ?? "the supervisor",
      supervisorComments: req.supervisor_comments,
      branchHeadName: branchHeadResult.data.name,
      appUrl: APP_URL,
    });

    await resend.emails.send({
      from: FROM_ADDRESS,
      to: branchHeadResult.data.email,
      subject,
      html,
    });
  } catch (err) {
    console.error("[email] notifyBranchHeadPendingApproval failed:", err);
  }
}

export async function notifyStaffApproved(
  requestId: string,
  daysApproved: number,
  leaveAdvanceAmount: number | null
): Promise<void> {
  if (!resend) return;
  try {
    const db = createServerClient();
    const { data: req } = await db
      .from("leave_requests")
      .select("staff_id, days_required, date_departure, date_return, branch_head_comments")
      .eq("id", requestId)
      .single();
    if (!req?.staff_id) return;

    const { data: staff } = await db
      .from("staff")
      .select("name, email")
      .eq("id", req.staff_id)
      .single();
    if (!staff?.email) return;

    const { subject, html } = approvedEmail({
      applicantName: staff.name,
      daysRequired: req.days_required,
      daysApproved,
      dateDeparture: req.date_departure,
      dateReturn: req.date_return,
      leaveAdvanceAmount,
      branchHeadComments: req.branch_head_comments,
      appUrl: APP_URL,
    });

    await resend.emails.send({
      from: FROM_ADDRESS,
      to: staff.email,
      subject,
      html,
    });
  } catch (err) {
    console.error("[email] notifyStaffApproved failed:", err);
  }
}

export async function notifyStaffRejected(
  requestId: string,
  rejectedBy: "supervisor" | "branch_head",
  comments: string | null
): Promise<void> {
  if (!resend) return;
  try {
    const db = createServerClient();
    const { data: req } = await db
      .from("leave_requests")
      .select("staff_id, days_required, date_departure, date_return")
      .eq("id", requestId)
      .single();
    if (!req?.staff_id) return;

    const { data: staff } = await db
      .from("staff")
      .select("name, email")
      .eq("id", req.staff_id)
      .single();
    if (!staff?.email) return;

    const { subject, html } = rejectedEmail({
      applicantName: staff.name,
      daysRequired: req.days_required,
      dateDeparture: req.date_departure,
      dateReturn: req.date_return,
      rejectedBy,
      comments,
      appUrl: APP_URL,
    });

    await resend.emails.send({
      from: FROM_ADDRESS,
      to: staff.email,
      subject,
      html,
    });
  } catch (err) {
    console.error("[email] notifyStaffRejected failed:", err);
  }
}
