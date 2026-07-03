import { NextRequest, NextResponse } from "next/server";
import path from "path";
import { Font, renderToBuffer } from "@react-pdf/renderer";
import type { DocumentProps } from "@react-pdf/renderer";
import { createAuthServerClient } from "@/lib/supabase/auth-server-client";
import { getLeaveRequestForPrint } from "@/lib/data/leave-requests";
import { getStaffForUser } from "@/lib/data/staff";
import { LeavePDF } from "@/components/leave-pdf";
import type { LeaveRequestFormData } from "@/types/leave";
import type { OfficialSectionData } from "@/components/leave-print-view";
import { createElement } from "react";
import type { ReactElement } from "react";

// Must run in Node.js runtime — @react-pdf/renderer uses Node APIs.
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Register fonts once at module load (before any renderToBuffer call).
Font.register({
  family: "DancingScript",
  src: path.join(process.cwd(), "public", "fonts", "DancingScript-Regular.woff2"),
});

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;

  // ── Auth ────────────────────────────────────────────────────────────────────
  const authClient = await createAuthServerClient();
  const { data: { user } } = await authClient.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // ── Data ────────────────────────────────────────────────────────────────────
  const [result, me] = await Promise.all([
    getLeaveRequestForPrint(id),
    getStaffForUser(user.id),
  ]);

  if (!result) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const isPrivileged =
    me?.role === "admin" ||
    me?.role === "supervisor" ||
    me?.role === "branch_head";
  if (!isPrivileged && result.request.staff_id !== me?.id) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { request: req, applicant, supervisorName, supervisorRank, branchHeadName, branchHeadRank } = result;

  // ── Build props ─────────────────────────────────────────────────────────────
  const formData: LeaveRequestFormData = {
    staffId:           req.staff_id ?? "",
    name:              applicant.name,
    postingBranch:     applicant.posting_branch,
    rank:              applicant.rank,
    basicAnnualPay:    applicant.basic_annual_pay != null ? String(applicant.basic_annual_pay) : "",
    salaryRange:       applicant.salary_range,
    previousYearLeave: String(req.previous_year_approved),
    currentYearLeave:  String(req.current_year_entitlement),
    daysAlreadyTaken:  String(req.days_already_taken),
    daysRequired:      String(req.days_required),
    dateOfDeparture:   req.date_departure,
    dateOfReturn:      req.date_return,
    leaveAddress:      req.leave_address,
    phoneNo:           req.phone_no ?? "",
    cellPhone:         req.cell_phone ?? "",
    date:              req.date_submitted.split("T")[0],
    signature:         "",
  };

  const supervisorRecommendationText =
    req.supervisor_approval_status === "approved"
      ? req.supervisor_comments
        ? `Recommended — ${req.supervisor_comments}`
        : "Recommended"
      : req.supervisor_approval_status === "rejected"
        ? req.supervisor_comments
          ? `Not Recommended — ${req.supervisor_comments}`
          : "Not Recommended"
        : null;

  const official: OfficialSectionData = {
    supervisorName,
    supervisorRank,
    supervisorRecommendation: supervisorRecommendationText,
    recommendationDays:      req.recommendation_days,
    supervisorDate:          req.supervisor_approved_date,
    branchHeadName,
    branchHeadRank,
    branchHeadDecision:
      req.branch_head_approval_status === "approved" ? "Approved"
      : req.branch_head_approval_status === "rejected" ? "Not Approved"
      : undefined,
    branchHeadComments:  req.branch_head_comments,
    branchHeadDate:      req.branch_head_approved_date,
    daysApproved:        req.days_approved,
    leaveAdvanceAmount:  req.leave_advance_amount,
  };

  const totalLeaveDue  = req.total_leave_due;
  const balanceOfLeave = req.balance_of_leave;

  // ── Render ──────────────────────────────────────────────────────────────────
  const element = createElement(
    LeavePDF,
    { data: formData, totalLeaveDue, balanceOfLeave, official },
  ) as ReactElement<DocumentProps>;

  const buffer = await renderToBuffer(element);

  const staffName = applicant.name.replace(/[^a-zA-Z0-9\s-]/g, "").trim().replace(/\s+/g, "_");
  const filename  = `leave_application_${staffName}.pdf`;

  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type":        "application/pdf",
      "Content-Disposition": `inline; filename="${filename}"`,
      "Cache-Control":       "no-store",
    },
  });
}
