import { redirect, notFound } from "next/navigation";
import Link from "next/link";
import { createAuthServerClient } from "@/lib/supabase/auth-server-client";
import { getLeaveRequestForPrint } from "@/lib/data/leave-requests";
import { LeavePrintView, type OfficialSectionData } from "@/components/leave-print-view";
import type { LeaveRequestFormData } from "@/types/leave";
import { PrintButton } from "./print-button";

export const dynamic = "force-dynamic";

export default async function PrintPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  const authClient = await createAuthServerClient();
  const { data: { user } } = await authClient.auth.getUser();
  if (!user) redirect("/login");

  const result = await getLeaveRequestForPrint(id);
  if (!result) notFound();

  const { request: req, applicant, supervisorName, supervisorRank, branchHeadName, branchHeadRank } = result;

  const formData: LeaveRequestFormData = {
    staffId: req.staff_id ?? "",
    name: applicant.name,
    postingBranch: applicant.posting_branch,
    rank: applicant.rank,
    basicAnnualPay: applicant.basic_annual_pay != null ? String(applicant.basic_annual_pay) : "",
    salaryRange: applicant.salary_range,
    previousYearLeave: String(req.previous_year_approved),
    currentYearLeave: String(req.current_year_entitlement),
    daysAlreadyTaken: String(req.days_already_taken),
    daysRequired: String(req.days_required),
    dateOfDeparture: req.date_departure,
    dateOfReturn: req.date_return,
    leaveAddress: req.leave_address,
    phoneNo: req.phone_no ?? "",
    cellPhone: req.cell_phone,
    date: req.date_submitted.split("T")[0],
    signature: "",
  };

  // Build the supervisor recommendation text: status prefix + any comments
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
    supervisorDate: req.supervisor_approved_date,
    branchHeadName,
    branchHeadRank,
    branchHeadDecision:
      req.branch_head_approval_status === "approved"
        ? "Approved"
        : req.branch_head_approval_status === "rejected"
          ? "Not Approved"
          : undefined,
    branchHeadComments: req.branch_head_comments,
    branchHeadDate: req.branch_head_approved_date,
    daysApproved: req.days_approved,
    leaveAdvanceAmount: req.leave_advance_amount,
  };

  return (
    <>
      <div className="no-print flex items-center justify-between gap-4 border-b border-slate-200 bg-white px-6 py-3">
        <Link href="/my-requests" className="text-sm text-slate-600 hover:text-slate-900">
          ← Back to My Requests
        </Link>
        <PrintButton />
      </div>
      <LeavePrintView
        data={formData}
        totalLeaveDue={req.total_leave_due}
        balanceOfLeave={req.balance_of_leave}
        official={official}
      />
    </>
  );
}
