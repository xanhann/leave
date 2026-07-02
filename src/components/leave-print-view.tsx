import { LeaveRequestFormData } from "@/types/leave";

export interface OfficialSectionData {
  supervisorName?: string | null;
  supervisorRank?: string | null;
  supervisorRecommendation?: string | null;
  supervisorDate?: string | null;
  branchHeadName?: string | null;
  branchHeadRank?: string | null;
  branchHeadDecision?: "Approved" | "Not Approved";
  branchHeadComments?: string | null;
  branchHeadDate?: string | null;
  daysApproved?: number | null;
  leaveAdvanceAmount?: number | null;
}

interface LeavePrintViewProps {
  data: LeaveRequestFormData;
  totalLeaveDue: number;
  balanceOfLeave: number;
  official?: OfficialSectionData;
}

function formatDate(value: string | null | undefined): string {
  if (!value) return "";
  const datePart = value.includes("T") ? value.split("T")[0] : value;
  const [year, month, day] = datePart.split("-").map(Number);
  if (!year || !month || !day) return value;
  return new Date(year, month - 1, day).toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  });
}

function withUnit(value: string, unit: string): string {
  return value === "" ? "" : `${value} ${unit}`;
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-end gap-1.5 py-0.5">
      <span className="shrink-0 whitespace-nowrap">{label}:</span>
      <span className="min-w-0 flex-1 border-b border-dotted border-black px-0.5">
        {value || " "}
      </span>
    </div>
  );
}

function DualField({
  left,
  right,
  leftFlex = 2,
  rightFlex = 1,
}: {
  left: { label: string; value: string };
  right: { label: string; value: string };
  leftFlex?: number;
  rightFlex?: number;
}) {
  return (
    <div className="flex items-end gap-4 py-0.5">
      <div className="flex items-end gap-1.5" style={{ flex: leftFlex }}>
        <span className="shrink-0 whitespace-nowrap">{left.label}:</span>
        <span className="min-w-0 flex-1 border-b border-dotted border-black px-0.5">
          {left.value || " "}
        </span>
      </div>
      <div className="flex items-end gap-1.5" style={{ flex: rightFlex }}>
        <span className="shrink-0 whitespace-nowrap">{right.label}:</span>
        <span className="min-w-0 flex-1 border-b border-dotted border-black px-0.5">
          {right.value || " "}
        </span>
      </div>
    </div>
  );
}

function SubField({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-end gap-1.5 py-0.5 pl-6">
      <span className="shrink-0 whitespace-nowrap">{label}:</span>
      <span className="min-w-0 flex-1 border-b border-dotted border-black px-0.5">
        {value || " "}
      </span>
    </div>
  );
}

export function LeavePrintView({ data, totalLeaveDue, balanceOfLeave, official }: LeavePrintViewProps) {
  return (
    <div
      id="leave-print-view"
      className="mx-auto w-full max-w-[210mm] bg-white px-10 py-8 font-serif text-[11px] leading-snug text-black print:max-w-none print:p-0"
    >
      {/* ── Header ── */}
      <div className="mb-3 text-center">
        <h1 className="text-sm font-bold uppercase tracking-widest">Audit Service</h1>
        <h2 className="text-xs font-bold uppercase tracking-widest">Leave Application Form</h2>
      </div>

      {/* ── 1. Name + Rank ── */}
      <DualField
        left={{ label: "1.  NAME", value: data.name }}
        right={{ label: "RANK", value: data.rank }}
        leftFlex={3}
        rightFlex={2}
      />

      {/* ── 2. Posting/Branch ── */}
      <Field label="2.  POSTING / BRANCH" value={data.postingBranch} />

      {/* ── 3. Basic Annual Pay + Salary Range ── */}
      <DualField
        left={{ label: "3.  BASIC ANNUAL PAY", value: data.basicAnnualPay }}
        right={{ label: "SALARY RANGE", value: data.salaryRange }}
        leftFlex={1}
        rightFlex={1}
      />

      {/* ── 4. Details of Leave Entitlement ── */}
      <div className="mt-2 py-0.5">
        <span className="font-semibold">4.  DETAILS OF LEAVE ENTITLEMENT:</span>
      </div>
      <SubField label="a)  Previous Year (if any approved)" value={withUnit(data.previousYearLeave, "day(s)")} />
      <SubField label="b)  Current Year" value={withUnit(data.currentYearLeave, "day(s)")} />
      <SubField label="c)  Total Leave Due" value={`${totalLeaveDue} day(s)`} />
      <SubField label="d)  No. of Days Already Taken" value={withUnit(data.daysAlreadyTaken, "day(s)")} />
      <SubField label="e)  Balance of Leave" value={`${balanceOfLeave} day(s)`} />

      {/* ── 5. Number of Days Required ── */}
      <div className="mt-2">
        <Field label="5.  NUMBER OF DAYS REQUIRED" value={withUnit(data.daysRequired, "day(s)")} />
        <SubField label="a)  Date of Departure" value={formatDate(data.dateOfDeparture)} />
        <SubField label="b)  Date of Return" value={formatDate(data.dateOfReturn)} />
      </div>

      {/* ── 6. Leave Address ── */}
      <div className="mt-2">
        <Field label="6.  LEAVE ADDRESS" value={data.leaveAddress} />
      </div>

      {/* ── 7. Phone No + Cell Phone ── */}
      <DualField
        left={{ label: "7.  Phone No", value: data.phoneNo }}
        right={{ label: "Cell Phone", value: data.cellPhone }}
        leftFlex={3}
        rightFlex={2}
      />

      {/* ── 8. Date + Signature ── */}
      <DualField
        left={{ label: "8.  Date", value: formatDate(data.date) }}
        right={{ label: "Signature of Applicant", value: data.signature }}
        leftFlex={3}
        rightFlex={2}
      />

      {/* ── 9. Immediate Supervisor ── */}
      <div className="mt-3 py-0.5">
        <p className="font-bold uppercase">
          9.  Immediate Supervisor / Branch Head / Sectional Head / Team Leader
        </p>
      </div>
      <DualField
        left={{ label: "Name", value: official?.supervisorName ?? "" }}
        right={{ label: "Rank", value: official?.supervisorRank ?? "" }}
        leftFlex={3}
        rightFlex={2}
      />
      <Field label="Recommendation" value={official?.supervisorRecommendation ?? ""} />
      <DualField
        left={{ label: "Signature", value: "" }}
        right={{ label: "Date", value: formatDate(official?.supervisorDate) }}
        leftFlex={3}
        rightFlex={2}
      />

      {/* ── Double separator ── */}
      <div className="mt-3 border-t-4 border-double border-black" />

      {/* ── 10. For Official Use Only (Approving Authority) ── */}
      <div className="mt-2 py-0.5">
        <p className="font-bold uppercase">10.  For Official Use Only (Approving Authority)</p>
      </div>
      <SubField
        label="a)  No. of Days Leave Approved"
        value={official?.daysApproved != null ? `${official.daysApproved} day(s)` : ""}
      />
      <SubField
        label="b)  Amount of Leave Advance"
        value={official?.leaveAdvanceAmount != null ? `GH₵ ${official.leaveAdvanceAmount}` : ""}
      />
      <DualField
        left={{ label: "Name", value: official?.branchHeadName ?? "" }}
        right={{ label: "Rank", value: official?.branchHeadRank ?? "" }}
        leftFlex={3}
        rightFlex={2}
      />
      <DualField
        left={{ label: "Date", value: formatDate(official?.branchHeadDate) }}
        right={{ label: "Signature", value: "" }}
        leftFlex={3}
        rightFlex={2}
      />
    </div>
  );
}
