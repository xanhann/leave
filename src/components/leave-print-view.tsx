import { LeaveRequestFormData } from "@/types/leave";

export interface OfficialSectionData {
  supervisorName?: string | null;
  supervisorRank?: string | null;
  supervisorRecommendation?: string | null;
  recommendationDays?: number | null;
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

function Row({ label, value, sig }: { label: string; value: string; sig?: boolean }) {
  return (
    <div className="flex items-end gap-1.5 py-[2px]">
      <span className="shrink-0 whitespace-nowrap">{label}:</span>
      <span
        className={`min-w-0 flex-1 border-b border-dotted border-black px-0.5 leading-tight ${
          sig ? "font-cursive text-lg" : ""
        }`}
      >
        {value || " "}
      </span>
    </div>
  );
}

function DualRow({
  left,
  right,
  leftFlex = 2,
  rightFlex = 1,
  leftSig,
  rightSig,
}: {
  left: { label: string; value: string };
  right: { label: string; value: string };
  leftFlex?: number;
  rightFlex?: number;
  leftSig?: boolean;
  rightSig?: boolean;
}) {
  return (
    <div className="flex items-end gap-4 py-[2px]">
      <div className="flex items-end gap-1.5" style={{ flex: leftFlex }}>
        <span className="shrink-0 whitespace-nowrap">{left.label}:</span>
        <span
          className={`min-w-0 flex-1 border-b border-dotted border-black px-0.5 leading-tight ${
            leftSig ? "font-cursive text-lg" : ""
          }`}
        >
          {left.value || " "}
        </span>
      </div>
      <div className="flex items-end gap-1.5" style={{ flex: rightFlex }}>
        <span className="shrink-0 whitespace-nowrap">{right.label}:</span>
        <span
          className={`min-w-0 flex-1 border-b border-dotted border-black px-0.5 leading-tight ${
            rightSig ? "font-cursive text-lg" : ""
          }`}
        >
          {right.value || " "}
        </span>
      </div>
    </div>
  );
}

function Sub({ label, value, sig }: { label: string; value: string; sig?: boolean }) {
  return (
    <div className="flex items-end gap-1.5 py-[2px] pl-5">
      <span className="shrink-0 whitespace-nowrap">{label}:</span>
      <span
        className={`min-w-0 flex-1 border-b border-dotted border-black px-0.5 leading-tight ${
          sig ? "font-cursive text-lg" : ""
        }`}
      >
        {value || " "}
      </span>
    </div>
  );
}

export function LeavePrintView({ data, totalLeaveDue, balanceOfLeave, official }: LeavePrintViewProps) {
  const recText = official?.supervisorRecommendation
    ? official.recommendationDays != null
      ? `${official.supervisorRecommendation} — ${official.recommendationDays} day(s)`
      : official.supervisorRecommendation
    : "";

  return (
    /*
     * In screen mode: 7 section blocks flow naturally with mt-3 spacing.
     * In print mode: CSS makes this a full-page flex column with justify-between,
     * distributing the 7 blocks evenly across the A4 page.
     */
    <div
      id="leave-print-view"
      className="mx-auto w-full max-w-[210mm] bg-white px-8 py-5 font-serif text-[10.5px] leading-[1.35] text-black print:max-w-none print:px-0 print:py-0"
    >

      {/* Block 1 — Header + Sections 1–3 */}
      <div>
        <div className="mb-2 text-center">
          <h1 className="text-[13px] font-bold uppercase tracking-widest">IS Audit</h1>
          <h2 className="text-[11px] font-bold uppercase tracking-widest">Leave Application Form</h2>
        </div>
        <DualRow
          left={{ label: "1.  NAME", value: data.name }}
          right={{ label: "RANK", value: data.rank }}
          leftFlex={3} rightFlex={2}
        />
        <Row label="2.  POSTING / BRANCH" value={data.postingBranch} />
        <DualRow
          left={{ label: "3.  BASIC ANNUAL PAY", value: data.basicAnnualPay }}
          right={{ label: "SALARY RANGE", value: data.salaryRange }}
          leftFlex={1} rightFlex={1}
        />
      </div>

      {/* Block 2 — Section 4: Leave Entitlement */}
      <div className="mt-3 print:mt-0">
        <div className="py-[2px]">
          <span className="font-semibold">4.  DETAILS OF LEAVE ENTITLEMENT:</span>
        </div>
        <Sub label="a)  Previous Year (if any approved)" value={withUnit(data.previousYearLeave, "day(s)")} />
        <Sub label="b)  Current Year" value={withUnit(data.currentYearLeave, "day(s)")} />
        <Sub label="c)  Total Leave Due" value={`${totalLeaveDue} day(s)`} />
        <Sub label="d)  No. of Days Already Taken" value={withUnit(data.daysAlreadyTaken, "day(s)")} />
        <Sub label="e)  Balance of Leave" value={`${balanceOfLeave} day(s)`} />
      </div>

      {/* Block 3 — Section 5: Leave Period */}
      <div className="mt-3 print:mt-0">
        <Row label="5.  NUMBER OF DAYS REQUIRED" value={withUnit(data.daysRequired, "day(s)")} />
        <Sub label="a)  Date of Departure" value={formatDate(data.dateOfDeparture)} />
        <Sub label="b)  Date of Return" value={formatDate(data.dateOfReturn)} />
      </div>

      {/* Block 4 — Sections 6–7: Address + Phone */}
      <div className="mt-3 print:mt-0">
        <Row label="6.  LEAVE ADDRESS" value={data.leaveAddress} />
        <DualRow
          left={{ label: "7.  Phone No", value: data.phoneNo }}
          right={{ label: "Cell Phone", value: data.cellPhone ?? "" }}
          leftFlex={3} rightFlex={2}
        />
      </div>

      {/* Block 5 — Section 8: Date + Applicant Signature */}
      <div className="mt-3 print:mt-0">
        <DualRow
          left={{ label: "8.  Date", value: formatDate(data.date) }}
          right={{ label: "Signature of Applicant", value: data.name }}
          leftFlex={3} rightFlex={2}
          rightSig
        />
      </div>

      {/* Block 6 — Section 9: Immediate Supervisor */}
      <div className="mt-3 print:mt-0">
        <div className="py-[2px]">
          <p className="font-bold uppercase text-[10px]">
            9.  Immediate Supervisor / Branch Head / Sectional Head / Team Leader
          </p>
        </div>
        <DualRow
          left={{ label: "Name", value: official?.supervisorName ?? "" }}
          right={{ label: "Rank", value: official?.supervisorRank ?? "" }}
          leftFlex={3} rightFlex={2}
        />
        <Row label="Recommendation" value={recText} />
        <DualRow
          left={{ label: "Signature", value: official?.supervisorName ?? "" }}
          right={{ label: "Date", value: formatDate(official?.supervisorDate) }}
          leftFlex={3} rightFlex={2}
          leftSig={!!official?.supervisorName}
        />
      </div>

      {/* Block 7 — Section 10: Approving Authority */}
      <div className="mt-3 print:mt-0">
        <div className="border-t-4 border-double border-black mb-2" />
        <div className="py-[2px]">
          <p className="font-bold uppercase text-[10px]">10.  For Official Use Only (Approving Authority)</p>
        </div>
        <Sub
          label="a)  No. of Days Leave Approved"
          value={official?.daysApproved != null ? `${official.daysApproved} day(s)` : ""}
        />
        {/* Feature 4: advance in days, not GH₵ */}
        <Sub
          label="b)  Amount of Leave Advance"
          value={official?.leaveAdvanceAmount != null ? `${official.leaveAdvanceAmount} day(s)` : ""}
        />
        <DualRow
          left={{ label: "Name", value: official?.branchHeadName ?? "" }}
          right={{ label: "Rank", value: official?.branchHeadRank ?? "" }}
          leftFlex={3} rightFlex={2}
        />
        <DualRow
          left={{ label: "Date", value: formatDate(official?.branchHeadDate) }}
          right={{ label: "Signature", value: official?.branchHeadName ?? "" }}
          leftFlex={3} rightFlex={2}
          rightSig={!!official?.branchHeadName}
        />
      </div>

    </div>
  );
}
