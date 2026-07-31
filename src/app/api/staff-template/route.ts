import { NextResponse } from "next/server";
import ExcelJS from "exceljs";
import { RANKS } from "@/lib/ranks";

export async function GET() {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "IS Audit Leave System";
  workbook.created = new Date();

  // ── Main import sheet ──────────────────────────────────────────────────────
  const sheet = workbook.addWorksheet("Staff Import");

  sheet.columns = [
    { header: "Full Name", key: "name", width: 28 },
    { header: "Rank", key: "rank", width: 22 },
    { header: "Posting/Branch", key: "posting", width: 20 },
    { header: "Email Address", key: "email", width: 32 },
    { header: "Basic Annual Pay", key: "pay", width: 18 },
    { header: "Salary Range", key: "range", width: 15 },
    { header: "Annual Leave Entitlement (days)", key: "entitlement", width: 32 },
  ];

  // Style the header row
  const headerRow = sheet.getRow(1);
  headerRow.eachCell((cell) => {
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF163328" } };
    cell.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 11 };
    cell.alignment = { vertical: "middle", horizontal: "left", wrapText: true };
    cell.border = { bottom: { style: "thin", color: { argb: "FF3db86c" } } };
  });
  headerRow.height = 22;

  // Pre-fill the default posting on a few rows. Entitlement is deliberately
  // left blank so imported staff inherit the figure set for their rank.
  for (let i = 2; i <= 6; i++) {
    sheet.getRow(i).getCell("posting").value = "IS Audit";
  }

  // Rank dropdown validation for the whole column (rows 2–500).
  // exceljs exposes a sheet-level dataValidations collection at runtime but
  // omits it from its published types, so narrow to just the method used.
  const withValidations = sheet as unknown as {
    dataValidations: { add(range: string, rule: ExcelJS.DataValidation): void };
  };
  withValidations.dataValidations.add("B2:B500", {
    type: "list",
    allowBlank: true,
    formulae: [`"${RANKS.join(",")}"`],
    showInputMessage: true,
    promptTitle: "Select Rank",
    prompt: "Choose a rank from the dropdown.",
    showErrorMessage: true,
    errorStyle: "warning",
    errorTitle: "Invalid Rank",
    error: `Must be one of: ${RANKS.join(", ")}`,
  });

  // Freeze the header row so it stays visible while scrolling
  sheet.views = [{ state: "frozen", xSplit: 0, ySplit: 1, activeCell: "A2" }];

  // ── Instructions sheet ─────────────────────────────────────────────────────
  const instrSheet = workbook.addWorksheet("Instructions");
  instrSheet.getColumn("A").width = 70;

  const lines: [string, boolean, boolean][] = [
    ["IS Audit — Staff Bulk Import Instructions", true, true],
    ["", false, false],
    ["HOW TO USE THIS TEMPLATE", true, false],
    ["1. Fill in the 'Staff Import' sheet starting from row 2 (below the header).", false, false],
    ["2. Do not modify or delete the column headers in row 1.", false, false],
    ["3. Save the file, then upload it using the Import button in the admin area.", false, false],
    ["", false, false],
    ["REQUIRED FIELDS", true, false],
    ["  Full Name           – Full name of the staff member. Cannot be blank.", false, false],
    ["  Rank                – Select from the dropdown in Column B (see valid values below).", false, false],
    ["  Email Address       – Valid email. Must be unique within the file and the system.", false, false],
    ["", false, false],
    ["OPTIONAL FIELDS", true, false],
    [`  Annual Leave Entitlement (days) – Leave blank to use the figure set for the`, false, false],
    ["                        rank under Admin → Leave Entitlements. Enter a number", false, false],
    ["                        only to override it for that person.", false, false],
    ["  Posting/Branch      – Defaults to 'IS Audit' if left blank.", false, false],
    ["  Basic Annual Pay    – Numeric value in GHS. Leave blank if not applicable.", false, false],
    ["  Salary Range        – E.g. GH-11. Leave blank if not applicable.", false, false],
    ["", false, false],
    ["VALID RANKS (select from dropdown in Column B)", true, false],
    ...RANKS.map((r): [string, boolean, boolean] => [`  • ${r}`, false, false]),
    ["", false, false],
    ["ROLE ASSIGNMENT (automatic, based on rank)", true, false],
    ["  Director                →  Supervisor", false, false],
    ["  AAG / DAG               →  Branch Head (Approving Authority)", false, false],
    ["  All other ranks         →  Staff", false, false],
    ["", false, false],
    ["PASSWORDS", true, false],
    [`  All imported accounts are created with the temporary password: P@ssw0rd123`, false, false],
    ["  Each staff member will be prompted to change their password on first login.", false, false],
    ["", false, false],
    ["AFTER IMPORT", true, false],
    ["  Supervisor and Approving Authority are not set during bulk import.", false, false],
    ["  Assign these individually via the Edit function, or staff can select their", false, false],
    ["  Director when submitting a leave request.", false, false],
  ];

  lines.forEach(([text, bold, large], i) => {
    const cell = instrSheet.getCell(`A${i + 1}`);
    cell.value = text;
    cell.font = { bold, size: large ? 13 : 11 };
  });

  // ── Serialize ──────────────────────────────────────────────────────────────
  const buffer = await workbook.xlsx.writeBuffer();

  return new NextResponse(Buffer.from(buffer as ArrayBuffer), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": 'attachment; filename="staff_import_template.xlsx"',
      "Cache-Control": "no-store",
    },
  });
}
