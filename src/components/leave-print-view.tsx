"use client";

import { useState, useEffect, useRef } from "react";
import { LeaveRequestFormData } from "@/types/leave";
import { SignatureText } from "./signature-text";

// ── A4 printable dimensions ──────────────────────────────────────────────────
// Paper: 297 × 210 mm; @page margins: 10 mm top/bottom, 12 mm left/right
// Printable height = 277 mm; printable width = 186 mm
const MM_TO_PX = 96 / 25.4; // CSS px per mm at 96 dpi
const PRINT_H = Math.round(277 * MM_TO_PX); // ≈ 1047 px
const PRINT_W = Math.round(186 * MM_TO_PX); // ≈ 703 px

const BASE = 10.5; // base font size in px that every em ratio is relative to
const LH = 1.35;   // line-height (unitless, same in measurement and print)

// All size ratios are expressed relative to BASE so they scale uniformly.
// Convert a pixel value designed at BASE to its em ratio.
const em = (px: number) => `${(px / BASE).toFixed(4)}em`;

// ── Types ────────────────────────────────────────────────────────────────────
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

// ── Helpers ──────────────────────────────────────────────────────────────────
function formatDate(value: string | null | undefined): string {
  if (!value) return "";
  const datePart = value.includes("T") ? value.split("T")[0] : value;
  const [year, month, day] = datePart.split("-").map(Number);
  if (!year || !month || !day) return value;
  return new Date(year, month - 1, day).toLocaleDateString("en-GB", {
    day: "2-digit", month: "long", year: "numeric",
  });
}

function withUnit(value: string, unit: string): string {
  return value === "" ? "" : `${value} ${unit}`;
}

// ── Primitive form-row components (all sizes in em so they scale with root) ──

function Row({ label, value, sig }: { label: string; value: string; sig?: boolean }) {
  return (
    <div className="flex items-end" style={{ gap: em(6), paddingTop: em(2), paddingBottom: em(2) }}>
      <span className="shrink-0 whitespace-nowrap">{label}:</span>
      <span
        className="min-w-0 flex-1 border-b border-dotted border-black leading-tight"
        style={{ paddingLeft: em(2), paddingRight: em(2), fontSize: sig ? em(18) : undefined }}
      >
        {sig ? <SignatureText name={value} /> : (value || " ")}
      </span>
    </div>
  );
}

function DualRow({
  left, right, leftFlex = 2, rightFlex = 1, leftSig, rightSig,
}: {
  left: { label: string; value: string };
  right: { label: string; value: string };
  leftFlex?: number;
  rightFlex?: number;
  leftSig?: boolean;
  rightSig?: boolean;
}) {
  return (
    <div className="flex items-end" style={{ gap: em(16), paddingTop: em(2), paddingBottom: em(2) }}>
      <div className="flex items-end" style={{ flex: leftFlex, gap: em(6) }}>
        <span className="shrink-0 whitespace-nowrap">{left.label}:</span>
        <span
          className="min-w-0 flex-1 border-b border-dotted border-black leading-tight"
          style={{ paddingLeft: em(2), paddingRight: em(2), fontSize: leftSig ? em(18) : undefined }}
        >
          {leftSig ? <SignatureText name={left.value} /> : (left.value || " ")}
        </span>
      </div>
      <div className="flex items-end" style={{ flex: rightFlex, gap: em(6) }}>
        <span className="shrink-0 whitespace-nowrap">{right.label}:</span>
        <span
          className="min-w-0 flex-1 border-b border-dotted border-black leading-tight"
          style={{ paddingLeft: em(2), paddingRight: em(2), fontSize: rightSig ? em(18) : undefined }}
        >
          {rightSig ? <SignatureText name={right.value} /> : (right.value || " ")}
        </span>
      </div>
    </div>
  );
}

function Sub({ label, value, sig }: { label: string; value: string; sig?: boolean }) {
  return (
    <div className="flex items-end" style={{ gap: em(6), paddingTop: em(2), paddingBottom: em(2), paddingLeft: em(20) }}>
      <span className="shrink-0 whitespace-nowrap">{label}:</span>
      <span
        className="min-w-0 flex-1 border-b border-dotted border-black leading-tight"
        style={{ paddingLeft: em(2), paddingRight: em(2), fontSize: sig ? em(18) : undefined }}
      >
        {sig ? <SignatureText name={value} /> : (value || " ")}
      </span>
    </div>
  );
}

// ── 7 section blocks shared by both measurement div and visible form ──────────
// gapClass is "" in the measurement div (print layout, no margins between blocks)
// and "mt-3 print:mt-0" in the visible form (screen spacing only)
interface FormBlocksProps {
  data: LeaveRequestFormData;
  totalLeaveDue: number;
  balanceOfLeave: number;
  official?: OfficialSectionData;
  recText: string;
  gapClass: string;
}

function FormBlocks({ data, totalLeaveDue, balanceOfLeave, official, recText, gapClass }: FormBlocksProps) {
  return (
    <>
      {/* Block 1 — Header + Sections 1–3 */}
      <div>
        <div className="text-center" style={{ marginBottom: em(8) }}>
          <h1 className="font-bold uppercase tracking-widest" style={{ fontSize: em(13) }}>Audit Service</h1>
          <h2 className="font-bold uppercase tracking-widest" style={{ fontSize: em(11) }}>Leave Application Form</h2>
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
      <div className={gapClass}>
        <div style={{ paddingTop: em(2), paddingBottom: em(2) }}>
          <span className="font-semibold">4.  DETAILS OF LEAVE ENTITLEMENT:</span>
        </div>
        <Sub label="a)  Previous Year (if any approved)" value={withUnit(data.previousYearLeave, "day(s)")} />
        <Sub label="b)  Current Year" value={withUnit(data.currentYearLeave, "day(s)")} />
        <Sub label="c)  Total Leave Due" value={`${totalLeaveDue} day(s)`} />
        <Sub label="d)  No. of Days Already Taken" value={withUnit(data.daysAlreadyTaken, "day(s)")} />
        <Sub label="e)  Balance of Leave" value={`${balanceOfLeave} day(s)`} />
      </div>

      {/* Block 3 — Section 5: Leave Period */}
      <div className={gapClass}>
        <Row label="5.  NUMBER OF DAYS REQUIRED" value={withUnit(data.daysRequired, "day(s)")} />
        <Sub label="a)  Date of Departure" value={formatDate(data.dateOfDeparture)} />
        <Sub label="b)  Date of Return" value={formatDate(data.dateOfReturn)} />
      </div>

      {/* Block 4 — Sections 6–7: Leave Address + Phone */}
      <div className={gapClass}>
        <Row label="6.  LEAVE ADDRESS" value={data.leaveAddress} />
        <DualRow
          left={{ label: "7.  Phone No", value: data.phoneNo }}
          right={{ label: "Cell Phone", value: data.cellPhone ?? "" }}
          leftFlex={3} rightFlex={2}
        />
      </div>

      {/* Block 5 — Section 8: Date + Applicant Signature */}
      <div className={gapClass}>
        <DualRow
          left={{ label: "8.  Date", value: formatDate(data.date) }}
          right={{ label: "Signature of Applicant", value: data.name.split(" ")[0] }}
          leftFlex={3} rightFlex={2}
          rightSig
        />
      </div>

      {/* Block 6 — Section 9: Immediate Supervisor */}
      <div className={gapClass}>
        <div style={{ paddingTop: em(2), paddingBottom: em(2) }}>
          <p className="font-bold uppercase" style={{ fontSize: em(10) }}>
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
      <div className={gapClass}>
        {/* Double-rule separator — borderTopWidth in em so it scales too */}
        <div
          className="border-double border-black"
          style={{ borderTopWidth: em(4), marginBottom: em(8) }}
        />
        <div style={{ paddingTop: em(2), paddingBottom: em(2) }}>
          <p className="font-bold uppercase" style={{ fontSize: em(10) }}>
            10.  For Official Use Only (Approving Authority)
          </p>
        </div>
        <Sub
          label="a)  No. of Days Leave Approved"
          value={official?.daysApproved != null ? `${official.daysApproved} day(s)` : ""}
        />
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
    </>
  );
}

// ── Main component ────────────────────────────────────────────────────────────
export function LeavePrintView({ data, totalLeaveDue, balanceOfLeave, official }: LeavePrintViewProps) {
  const measureRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);

  const recText = official?.supervisorRecommendation
    ? official.recommendationDays != null
      ? `${official.supervisorRecommendation} — ${official.recommendationDays} day(s)`
      : official.supervisorRecommendation
    : "";

  useEffect(() => {
    const doMeasure = () => {
      const el = measureRef.current;
      if (!el) return;
      const h = el.scrollHeight;
      if (h > 0) {
        // 0.88 safety factor — content fills ~88% of printable height so that
        // space-between produces visible section gaps (~14 px each) and
        // the 40 px bottom padding in print CSS keeps Block 7 well clear of
        // the page edge (print font metrics can differ from screen measurement).
        setScale((PRINT_H / h) * 0.88);
      }
    };
    // Wait for web fonts so the measurement reflects real glyph widths/heights.
    document.fonts.ready.then(doMeasure);
  // Re-measure whenever the data changes (different requests have different content lengths).
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data.staffId, totalLeaveDue, balanceOfLeave, official?.daysApproved]);

  // Re-apply the scale directly to the DOM just before the browser takes its
  // print snapshot, bypassing React's asynchronous state update cycle.
  useEffect(() => {
    const handleBeforePrint = () => {
      const el = measureRef.current;
      const form = document.getElementById("leave-print-view");
      if (!el || !form) return;
      const h = el.scrollHeight;
      if (h > 0) {
        form.style.fontSize = `${BASE * ((PRINT_H / h) * 0.88)}px`;
      }
    };
    window.addEventListener("beforeprint", handleBeforePrint);
    return () => window.removeEventListener("beforeprint", handleBeforePrint);
  }, []);

  const sharedProps = { data, totalLeaveDue, balanceOfLeave, official, recText };
  const scaledFont = `${BASE * scale}px`;

  return (
    <>
      {/*
       * Hidden off-screen div that measures the content at BASE font size.
       * Uses print-like layout: fixed width, flex column, no padding, no gaps.
       * visibility:hidden keeps it rendered (so scrollHeight is accurate) but invisible.
       */}
      <div
        ref={measureRef}
        aria-hidden="true"
        style={{
          position: "fixed",
          top: -99999,
          left: 0,
          width: `${PRINT_W}px`,
          display: "flex",
          flexDirection: "column",
          fontSize: `${BASE}px`,
          lineHeight: LH,
          fontFamily: "Georgia, 'Times New Roman', serif",
          visibility: "hidden",
          pointerEvents: "none",
        }}
      >
        <FormBlocks {...sharedProps} gapClass="" />
      </div>

      {/*
       * Visible form — font-size is scaled dynamically.
       * In screen mode: px-8 py-5 padding, max-w-[210mm] centred, blocks spaced by mt-3.
       * In print mode: position:fixed full-page, padding stripped, justify-between
       *   distributes the 7 blocks top-to-bottom with no blank space at the bottom.
       */}
      <div
        id="leave-print-view"
        className="mx-auto w-full max-w-[210mm] bg-white px-8 py-5 text-black print:max-w-none print:px-0 print:py-0"
        style={{
          fontFamily: "Georgia, 'Times New Roman', serif",
          fontSize: scaledFont,
          lineHeight: LH,
        }}
      >
        <FormBlocks {...sharedProps} gapClass="mt-3 print:mt-0" />
      </div>
    </>
  );
}
