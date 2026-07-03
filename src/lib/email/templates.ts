import "server-only";

export function fmtDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = iso.includes("T") ? iso.split("T")[0] : iso;
  const [y, m, day] = d.split("-").map(Number);
  return new Date(y, m - 1, day).toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  });
}

function shell(content: string): string {
  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#f8fafc;">
<div style="max-width:600px;margin:32px auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:8px;overflow:hidden;">
  <div style="background:#0f172a;padding:24px 32px;">
    <p style="margin:0;color:#94a3b8;font-family:Arial,sans-serif;font-size:11px;letter-spacing:0.1em;text-transform:uppercase;">Audit Service</p>
    <h1 style="margin:4px 0 0;color:#ffffff;font-family:Arial,sans-serif;font-size:18px;font-weight:700;">Leave Application System</h1>
  </div>
  <div style="padding:32px;font-family:Arial,sans-serif;font-size:15px;color:#1e293b;line-height:1.6;">
    ${content}
  </div>
  <div style="padding:16px 32px;background:#f8fafc;border-top:1px solid #e2e8f0;">
    <p style="margin:0;font-family:Arial,sans-serif;font-size:12px;color:#94a3b8;">
      This is an automated message from the Audit Service Leave Application System.
      Please do not reply to this email.
    </p>
  </div>
</div>
</body></html>`;
}

function detailsTable(rows: Array<[string, string]>): string {
  const cells = rows
    .map(
      ([label, value]) =>
        `<tr>
          <td style="padding:8px 12px;color:#64748b;font-size:13px;white-space:nowrap;border-bottom:1px solid #f1f5f9;">${label}</td>
          <td style="padding:8px 12px;font-weight:600;border-bottom:1px solid #f1f5f9;">${value}</td>
        </tr>`
    )
    .join("");
  return `<table style="width:100%;border-collapse:collapse;margin:20px 0;border:1px solid #e2e8f0;border-radius:6px;overflow:hidden;">${cells}</table>`;
}

function ctaButton(href: string, label: string): string {
  return `<a href="${href}" style="display:inline-block;margin-top:8px;background:#0f172a;color:#ffffff;padding:12px 24px;border-radius:6px;text-decoration:none;font-family:Arial,sans-serif;font-size:14px;font-weight:600;">${label} →</a>`;
}

// ─── Email 1: Staff submitted → supervisor notified ───────────────────────────

export interface NewRequestTemplateData {
  applicantName: string;
  daysRequired: number;
  dateDeparture: string;
  dateReturn: string;
  supervisorName: string;
  appUrl: string;
}

export function newRequestEmail(d: NewRequestTemplateData): { subject: string; html: string } {
  const subject = `Leave Request from ${d.applicantName} — Awaiting Your Approval`;
  const html = shell(`
    <p>Dear ${d.supervisorName},</p>
    <p>A leave request has been submitted by <strong>${d.applicantName}</strong> and is awaiting your recommendation.</p>
    ${detailsTable([
      ["Applicant", d.applicantName],
      ["Days Requested", `${d.daysRequired} day${d.daysRequired === 1 ? "" : "s"}`],
      ["Date of Departure", fmtDate(d.dateDeparture)],
      ["Date of Return", fmtDate(d.dateReturn)],
    ])}
    <p>Please log in to review the request and add your recommendation.</p>
    ${ctaButton(`${d.appUrl}/supervisor`, "Review Request")}
  `);
  return { subject, html };
}

// ─── Email 2: Supervisor approved → branch head notified ──────────────────────

export interface SupervisorApprovedTemplateData {
  applicantName: string;
  daysRequired: number;
  dateDeparture: string;
  dateReturn: string;
  supervisorName: string;
  supervisorComments: string | null;
  branchHeadName: string;
  appUrl: string;
}

export function supervisorApprovedEmail(d: SupervisorApprovedTemplateData): { subject: string; html: string } {
  const subject = `Leave Request from ${d.applicantName} — Awaiting Final Approval`;
  const rows: Array<[string, string]> = [
    ["Applicant", d.applicantName],
    ["Days Requested", `${d.daysRequired} day${d.daysRequired === 1 ? "" : "s"}`],
    ["Date of Departure", fmtDate(d.dateDeparture)],
    ["Date of Return", fmtDate(d.dateReturn)],
    ["Supervisor Recommendation", d.supervisorComments ? `Recommended — ${d.supervisorComments}` : "Recommended"],
  ];
  const html = shell(`
    <p>Dear ${d.branchHeadName},</p>
    <p>A leave request from <strong>${d.applicantName}</strong> has been recommended by ${d.supervisorName} and requires your final approval.</p>
    ${detailsTable(rows)}
    ${ctaButton(`${d.appUrl}/branch-head`, "Review Request")}
  `);
  return { subject, html };
}

// ─── Email 3: Branch head approved → staff notified ──────────────────────────

export interface ApprovedTemplateData {
  applicantName: string;
  daysRequired: number;
  daysApproved: number;
  dateDeparture: string;
  dateReturn: string;
  leaveAdvanceAmount: number | null;
  branchHeadComments: string | null;
  appUrl: string;
}

export function approvedEmail(d: ApprovedTemplateData): { subject: string; html: string } {
  const subject = `Your Leave Request Has Been Approved`;
  const rows: Array<[string, string]> = [
    ["Days Requested", `${d.daysRequired} day${d.daysRequired === 1 ? "" : "s"}`],
    ["Days Approved", `${d.daysApproved} day${d.daysApproved === 1 ? "" : "s"}`],
    ["Date of Departure", fmtDate(d.dateDeparture)],
    ["Date of Return", fmtDate(d.dateReturn)],
  ];
  if (d.leaveAdvanceAmount != null) {
    rows.push(["Leave Advance", `GH₵ ${d.leaveAdvanceAmount}`]);
  }
  if (d.branchHeadComments) {
    rows.push(["Comments", d.branchHeadComments]);
  }
  const html = shell(`
    <p>Dear ${d.applicantName},</p>
    <p>Your leave request has been <strong style="color:#16a34a;">approved</strong>.</p>
    ${detailsTable(rows)}
    <p>You can print your approved leave form from the link below.</p>
    ${ctaButton(`${d.appUrl}/my-requests`, "View My Requests")}
  `);
  return { subject, html };
}

// ─── Email 4: Rejected by either approver → staff notified ───────────────────

export interface RejectedTemplateData {
  applicantName: string;
  daysRequired: number;
  dateDeparture: string;
  dateReturn: string;
  rejectedBy: "supervisor" | "branch_head";
  comments: string | null;
  appUrl: string;
}

export function rejectedEmail(d: RejectedTemplateData): { subject: string; html: string } {
  const subject = `Your Leave Request Has Not Been Approved`;
  const byWhom = d.rejectedBy === "supervisor" ? "your supervisor" : "the approving authority";
  const rows: Array<[string, string]> = [
    ["Days Requested", `${d.daysRequired} day${d.daysRequired === 1 ? "" : "s"}`],
    ["Date of Departure", fmtDate(d.dateDeparture)],
    ["Date of Return", fmtDate(d.dateReturn)],
  ];
  if (d.comments) rows.push(["Reason / Comments", d.comments]);
  const html = shell(`
    <p>Dear ${d.applicantName},</p>
    <p>Your leave request has been <strong style="color:#dc2626;">not approved</strong> by ${byWhom}.</p>
    ${detailsTable(rows)}
    <p>Please speak to your supervisor if you have questions about this decision.</p>
    ${ctaButton(`${d.appUrl}/my-requests`, "View My Requests")}
  `);
  return { subject, html };
}
