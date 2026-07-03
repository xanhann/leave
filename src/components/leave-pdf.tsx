// Server-only: imported exclusively by the PDF API route.
// @react-pdf/renderer components — no browser APIs used here.
import { Document, Page, View, Text, StyleSheet } from "@react-pdf/renderer";
import type { ComponentProps, ComponentType } from "react";

// @react-pdf/renderer types lag behind the runtime — augment Text with fit-to-box props.
type FitTextProps = ComponentProps<typeof Text> & {
  adjustsFontSizeToFit?: boolean;
  minimumFontScale?: number;
  numberOfLines?: number;
};
const FitText = Text as ComponentType<FitTextProps>;
import type { LeaveRequestFormData } from "@/types/leave";
import type { OfficialSectionData } from "./leave-print-view";

// ── A4 fixed-grid constants (72 pt per inch) ─────────────────────────────────
// Page: 595 × 842 pt  |  Margins: 36pt V, 40pt H  |  Content: 515 × 770 pt
//
// 7 blocks distributed with justifyContent: space-between.
// Block heights sum to ~660 pt; the remaining ~110 pt fills as 6 equal gaps
// (~18 pt each) — identical on every render regardless of field content.
//
// Row heights (fixed):
//   ROW_H  = 28 pt  — standard labelled field row
//   SUB_H  = 24 pt  — indented sub-row (section 4 / 5 items)
//   HEAD_H = 20 pt  — section heading line
//   TITLE_H = 19 pt — each title text line (×2 = 38 pt title block)
//
// Font sizes (pt):
//   F_TITLE1 = 13   F_TITLE2 = 11   F_HEADING = 8.5
//   F_LABEL  = 7.5  F_VALUE  = 8    F_SIG     = 16
// ─────────────────────────────────────────────────────────────────────────────

const ROW_H  = 28;
const SUB_H  = 24;
const HEAD_H = 20;
const TITLE_H = 19;

const F_TITLE1  = 13;
const F_TITLE2  = 11;
const F_HEADING = 8.5;
const F_LABEL   = 7.5;
const F_VALUE   = 8;
const F_SIG     = 16;

// Font shrink floors expressed as a fraction of the declared fontSize.
// adjustsFontSizeToFit scales the font down until the text fits within the
// fixed bounding box; minimumFontScale sets the hard floor.
const SCALE_VALUE = 0.65; // regular fields: can shrink to ~5.2 pt minimum
const SCALE_SIG   = 0.35; // signatures: can shrink to ~5.6 pt minimum

const S = StyleSheet.create({
  page: {
    fontFamily: "Times-Roman",
    flexDirection: "column",
    justifyContent: "space-between",
    paddingHorizontal: 40,
    paddingVertical: 36,
  },
  // ── Rows ──────────────────────────────────────────────────────────────────
  row: {
    flexDirection: "row",
    alignItems: "flex-end",
    height: ROW_H,
  },
  sub: {
    flexDirection: "row",
    alignItems: "flex-end",
    height: SUB_H,
    paddingLeft: 20,
  },
  headRow: {
    height: HEAD_H,
    justifyContent: "flex-end",
  },
  // ── Cells ─────────────────────────────────────────────────────────────────
  lbl: {
    fontSize: F_LABEL,
    flexShrink: 0,
    paddingRight: 3,
  },
  vbox: {
    flex: 1,
    borderBottomWidth: 0.75,
    borderBottomColor: "#000",
  },
  val: {
    fontSize: F_VALUE,
  },
  sig: {
    fontSize: F_SIG,
    fontFamily: "DancingScript",
  },
  // ── Typography ────────────────────────────────────────────────────────────
  title1: {
    fontFamily: "Times-Bold",
    fontSize: F_TITLE1,
    textAlign: "center",
    height: TITLE_H,
  },
  title2: {
    fontFamily: "Times-Bold",
    fontSize: F_TITLE2,
    textAlign: "center",
    height: TITLE_H,
    marginTop: 2,
  },
  headText: {
    fontFamily: "Times-Bold",
    fontSize: F_HEADING,
    textTransform: "uppercase",
  },
  dividerOuter: {
    borderTopWidth: 2,
    borderTopColor: "#000",
    marginBottom: 2,
  },
  dividerInner: {
    borderTopWidth: 0.75,
    borderTopColor: "#000",
    marginBottom: 6,
  },
});

// ── Helpers ───────────────────────────────────────────────────────────────────

function fmtDate(v?: string | null): string {
  if (!v) return "";
  const s = v.includes("T") ? v.split("T")[0] : v;
  const [y, m, d] = s.split("-").map(Number);
  if (!y || !m || !d) return v;
  return new Date(y, m - 1, d).toLocaleDateString("en-GB", {
    day: "2-digit", month: "long", year: "numeric",
  });
}

function unit(v: string, u: string): string {
  return v ? `${v} ${u}` : "";
}

// ── Primitive row components ──────────────────────────────────────────────────

function Val({ v, isSig }: { v: string; isSig?: boolean }) {
  return isSig ? (
    <FitText
      adjustsFontSizeToFit
      minimumFontScale={SCALE_SIG}
      numberOfLines={1}
      style={S.sig}
    >
      {v || " "}
    </FitText>
  ) : (
    <FitText
      adjustsFontSizeToFit
      minimumFontScale={SCALE_VALUE}
      numberOfLines={1}
      style={S.val}
    >
      {v || " "}
    </FitText>
  );
}

// Single full-width field row (optionally indented as sub-row).
function FRow({
  label, value, sub, sig,
}: {
  label: string; value: string; sub?: boolean; sig?: boolean;
}) {
  return (
    <View style={sub ? S.sub : S.row}>
      <Text style={S.lbl}>{label}:</Text>
      <View style={S.vbox}>
        <Val v={value} isSig={sig} />
      </View>
    </View>
  );
}

// Dual-column field row with independent left/right flex ratios.
function DRow({
  ll, lv, rl, rv,
  lf = 1, rf = 1,
  lSig, rSig, sub,
}: {
  ll: string; lv: string;
  rl: string; rv: string;
  lf?: number; rf?: number;
  lSig?: boolean; rSig?: boolean;
  sub?: boolean;
}) {
  return (
    <View style={sub ? S.sub : S.row}>
      <View style={{ flex: lf, flexDirection: "row", alignItems: "flex-end", paddingRight: 14 }}>
        <Text style={S.lbl}>{ll}:</Text>
        <View style={S.vbox}>
          <Val v={lv} isSig={lSig} />
        </View>
      </View>
      <View style={{ flex: rf, flexDirection: "row", alignItems: "flex-end" }}>
        <Text style={S.lbl}>{rl}:</Text>
        <View style={S.vbox}>
          <Val v={rv} isSig={rSig} />
        </View>
      </View>
    </View>
  );
}

// Section heading line.
function SHead({ children }: { children: string }) {
  return (
    <View style={S.headRow}>
      <Text style={S.headText}>{children}</Text>
    </View>
  );
}

// ── Main PDF document ─────────────────────────────────────────────────────────

export interface LeavePDFProps {
  data: LeaveRequestFormData;
  totalLeaveDue: number;
  balanceOfLeave: number;
  official?: OfficialSectionData;
}

export function LeavePDF({
  data, totalLeaveDue, balanceOfLeave, official,
}: LeavePDFProps) {
  const recText = official?.supervisorRecommendation
    ? official.recommendationDays != null
      ? `${official.supervisorRecommendation} — ${official.recommendationDays} day(s)`
      : official.supervisorRecommendation
    : "";

  const supName = official?.supervisorName ?? "";
  const bhName  = official?.branchHeadName ?? "";

  return (
    <Document>
      <Page size="A4" style={S.page}>

        {/* Block 0 — Title (≈ 38 pt) */}
        <View>
          <Text style={S.title1}>IS Audit</Text>
          <Text style={S.title2}>Leave Application Form</Text>
        </View>

        {/* Block 1 — Sections 1–3 (3 × 28 = 84 pt) */}
        <View>
          <DRow ll="1.  Name" lv={data.name} rl="Rank" rv={data.rank} lf={3} rf={2} />
          <FRow label="2.  Posting / Branch" value={data.postingBranch} />
          <DRow ll="3.  Basic Annual Pay" lv={data.basicAnnualPay} rl="Salary Range" rv={data.salaryRange} lf={1} rf={1} />
        </View>

        {/* Block 2 — Section 4: Leave Entitlement (20 + 5×24 = 140 pt) */}
        <View>
          <SHead>4.  Details of Leave Entitlement</SHead>
          <FRow sub label="a)  Previous Year (if any approved)" value={unit(data.previousYearLeave, "day(s)")} />
          <FRow sub label="b)  Current Year" value={unit(data.currentYearLeave, "day(s)")} />
          <FRow sub label="c)  Total Leave Due" value={`${totalLeaveDue} day(s)`} />
          <FRow sub label="d)  No. of Days Already Taken" value={unit(data.daysAlreadyTaken, "day(s)")} />
          <FRow sub label="e)  Balance of Leave" value={`${balanceOfLeave} day(s)`} />
        </View>

        {/* Block 3 — Section 5: Leave Period (28 + 2×24 = 76 pt) */}
        <View>
          <FRow label="5.  Number of Days Required" value={unit(data.daysRequired, "day(s)")} />
          <FRow sub label="a)  Date of Departure" value={fmtDate(data.dateOfDeparture)} />
          <FRow sub label="b)  Date of Return" value={fmtDate(data.dateOfReturn)} />
        </View>

        {/* Block 4 — Sections 6–8 (3 × 28 = 84 pt) */}
        <View>
          <FRow label="6.  Leave Address" value={data.leaveAddress} />
          <DRow
            ll="7.  Phone No" lv={data.phoneNo}
            rl="Cell Phone"   rv={data.cellPhone ?? ""}
            lf={3} rf={2}
          />
          <DRow
            ll="8.  Date"                lv={fmtDate(data.date)}
            rl="Signature of Applicant" rv={data.name}
            lf={3} rf={2} rSig
          />
        </View>

        {/* Block 5 — Section 9: Supervisor (20 + 3×28 = 104 pt) */}
        <View>
          <SHead>9.  Immediate Supervisor / Branch Head / Sectional Head / Team Leader</SHead>
          <DRow ll="Name" lv={supName} rl="Rank" rv={official?.supervisorRank ?? ""} lf={3} rf={2} />
          <FRow label="Recommendation" value={recText} />
          <DRow
            ll="Signature" lv={supName}
            rl="Date"      rv={fmtDate(official?.supervisorDate)}
            lf={3} rf={2} lSig={!!supName}
          />
        </View>

        {/* Block 6 — Divider + Section 10 (10 + 20 + 2×24 + 2×28 = 134 pt) */}
        <View>
          <View style={S.dividerOuter} />
          <View style={S.dividerInner} />
          <SHead>10.  For Official Use Only (Approving Authority)</SHead>
          <FRow sub label="a)  No. of Days Leave Approved"    value={official?.daysApproved != null     ? `${official.daysApproved} day(s)`       : ""} />
          <FRow sub label="b)  Amount of Leave Advance (days)" value={official?.leaveAdvanceAmount != null ? `${official.leaveAdvanceAmount} day(s)` : ""} />
          <DRow ll="Name" lv={bhName} rl="Rank" rv={official?.branchHeadRank ?? ""} lf={3} rf={2} />
          <DRow
            ll="Date"      lv={fmtDate(official?.branchHeadDate)}
            rl="Signature" rv={bhName}
            lf={3} rf={2} rSig={!!bhName}
          />
        </View>

      </Page>
    </Document>
  );
}
