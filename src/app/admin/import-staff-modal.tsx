"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { CellValue, Row } from "exceljs";
import { createStaff, checkExistingEmails } from "@/app/actions/admin";
import { rankToRole } from "@/lib/rank-to-role";
import { isKnownRank } from "@/lib/ranks";
import { inputClasses } from "@/components/form-field";

// Headers that must be present for the file to be parseable at all. The
// optional columns degrade to their defaults when absent.
const REQUIRED_HEADERS = ["Full Name", "Rank", "Email Address"];

const TEMP_PASSWORD = "P@ssw0rd123";
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Flattens any ExcelJS cell value to a trimmed string. Cells pasted from other
// workbooks arrive as rich text, formula, or hyperlink objects rather than
// primitives, and stringifying those directly yields "[object Object]".
function cellText(value: CellValue): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "string") return value.trim();
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (typeof value === "object") {
    if ("richText" in value && Array.isArray(value.richText)) {
      return value.richText.map((part) => part.text ?? "").join("").trim();
    }
    if ("text" in value && typeof value.text === "string") return value.text.trim();
    if ("result" in value) return cellText(value.result as CellValue);
    // Unevaluated formula or error cell — no usable value.
    return "";
  }
  return "";
}

type ParsedRow = {
  index: number;
  name: string;
  rank: string;
  postingBranch: string;
  email: string;
  basicAnnualPay: string;
  salaryRange: string;
  annualEntitlement: string;
  /** True when the figure came from the rank policy rather than the file. */
  inheritedEntitlement: boolean;
  errors: string[];
};

type ImportResult = {
  rowIndex: number;
  name: string;
  email: string;
  success: boolean;
  error?: string;
};

type Phase =
  | { type: "idle" }
  | { type: "checking" }
  | { type: "preview"; rows: ParsedRow[] }
  | { type: "importing"; rows: ParsedRow[]; done: number; results: ImportResult[] }
  | { type: "done"; results: ImportResult[] };

interface Props {
  /** rank -> annual leave days, from Admin → Leave Entitlements. */
  entitlementByRank: Record<string, number>;
  onClose: () => void;
}

export function ImportStaffModal({ entitlementByRank, onClose }: Props) {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [phase, setPhase] = useState<Phase>({ type: "idle" });
  const [fileError, setFileError] = useState<string | null>(null);

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileError(null);
    setPhase({ type: "checking" });

    try {
      const ExcelJS = await import("exceljs");
      const wb = new ExcelJS.Workbook();
      await wb.xlsx.load(await file.arrayBuffer());

      const ws = wb.worksheets[0];
      if (!ws) {
        setFileError("That file contains no worksheets. Use the downloaded template.");
        setPhase({ type: "idle" });
        return;
      }

      // Row 1 holds the headers. ExcelJS row values are 1-indexed with a leading
      // hole at position 0, so the array index doubles as the column number.
      const columnByHeader = new Map<string, number>();
      ((ws.getRow(1).values as CellValue[] | undefined) ?? []).forEach((h, col) => {
        const key = cellText(h);
        if (key) columnByHeader.set(key, col);
      });

      const missing = REQUIRED_HEADERS.filter((h) => !columnByHeader.has(h));
      if (missing.length > 0) {
        setFileError(
          `The file is missing ${missing.length === 1 ? "this column" : "these columns"}: ` +
            `${missing.join(", ")}. Use the downloaded template and do not rename the headers.`
        );
        setPhase({ type: "idle" });
        return;
      }

      const readRow = (row: Row): Record<string, string> =>
        Object.fromEntries(
          [...columnByHeader.entries()].map(([header, col]) => [
            header,
            cellText(row.getCell(col).value),
          ])
        );

      // Keep the real spreadsheet row number so validation errors point at the
      // line the admin actually needs to edit.
      const sheetRows: { rowNumber: number; values: Record<string, string> }[] = [];
      ws.eachRow({ includeEmpty: false }, (row, rowNumber) => {
        if (rowNumber === 1) return;
        const values = readRow(row);
        // A row counts as real only if it identifies a person. The template
        // pre-fills Posting/Branch and Entitlement on several otherwise-blank
        // rows, which would otherwise show up as spurious errors.
        if (!values["Full Name"] && !values["Email Address"]) return;
        sheetRows.push({ rowNumber, values });
      });

      if (sheetRows.length === 0) {
        setFileError("No data rows found. Fill in the template and try again.");
        setPhase({ type: "idle" });
        return;
      }

      // Map raw rows to typed ParsedRow objects
      const parsed: ParsedRow[] = sheetRows.map(({ rowNumber, values: row }) => {
        const name = row["Full Name"] ?? "";
        const rank = row["Rank"] ?? "";
        const postingBranch = row["Posting/Branch"] || "IS Audit";
        const email = (row["Email Address"] ?? "").toLowerCase();
        const basicAnnualPay = row["Basic Annual Pay"] ?? "";
        const salaryRange = row["Salary Range"] ?? "";
        // The column is optional — a blank cell inherits the figure set for the
        // rank under Admin → Leave Entitlements.
        const rawEntitlement = row["Annual Leave Entitlement (days)"] ?? "";
        const policyDays = entitlementByRank[rank];
        const usedPolicy = rawEntitlement === "" && policyDays != null;
        const annualEntitlement = usedPolicy ? String(policyDays) : rawEntitlement;

        const errors: string[] = [];
        if (!name) errors.push("Full Name is required.");
        if (!email) {
          errors.push("Email Address is required.");
        } else if (!EMAIL_RE.test(email)) {
          errors.push("Email Address is not valid.");
        }
        if (!rank) {
          errors.push("Rank is required.");
        } else if (!isKnownRank(rank)) {
          errors.push(`"${rank}" is not a valid rank.`);
        }
        if (!annualEntitlement) {
          errors.push(
            "Annual Leave Entitlement is blank and no figure is set for this rank."
          );
        } else if (isNaN(Number(annualEntitlement)) || Number(annualEntitlement) <= 0) {
          errors.push("Annual Leave Entitlement must be a positive number.");
        }

        return {
          index: rowNumber,
          name,
          rank,
          postingBranch,
          email,
          basicAnnualPay,
          salaryRange,
          annualEntitlement,
          inheritedEntitlement: usedPolicy,
          errors,
        };
      });

      // Flag duplicate emails within the file
      const emailCount = new Map<string, number>();
      for (const r of parsed) {
        if (r.email && EMAIL_RE.test(r.email)) {
          emailCount.set(r.email, (emailCount.get(r.email) ?? 0) + 1);
        }
      }
      for (const r of parsed) {
        if ((emailCount.get(r.email) ?? 0) > 1 && !r.errors.some((e) => e.includes("duplicate"))) {
          r.errors.push("Duplicate email in this file.");
        }
      }

      // Check which emails already exist in the system
      const validEmails = [...new Set(
        parsed.filter((r) => r.email && EMAIL_RE.test(r.email)).map((r) => r.email)
      )];
      let existingEmails: string[] = [];
      if (validEmails.length > 0) {
        existingEmails = await checkExistingEmails(validEmails);
      }
      for (const r of parsed) {
        if (existingEmails.includes(r.email)) {
          r.errors.push("Email already exists in the system.");
        }
      }

      setPhase({ type: "preview", rows: parsed });
    } catch (err) {
      console.error("[import] parse error:", err);
      setFileError(
        "Failed to read the file. It must be a modern Excel .xlsx workbook — " +
          "older .xls files are not supported, so re-save as .xlsx and try again."
      );
      setPhase({ type: "idle" });
    }
  }

  async function handleImport() {
    if (phase.type !== "preview") return;
    const validRows = phase.rows.filter((r) => r.errors.length === 0);
    setPhase({ type: "importing", rows: validRows, done: 0, results: [] });

    const results: ImportResult[] = [];
    for (let i = 0; i < validRows.length; i++) {
      const row = validRows[i];
      try {
        const result = await createStaff({
          name: row.name,
          rank: row.rank,
          postingBranch: row.postingBranch,
          email: row.email,
          role: rankToRole(row.rank),
          annualEntitlement: Number(row.annualEntitlement),
          basicAnnualPay: row.basicAnnualPay,
          salaryRange: row.salaryRange,
          supervisorId: "",
          approvingAuthorityId: "",
          tempPassword: TEMP_PASSWORD,
        });
        results.push({
          rowIndex: row.index,
          name: row.name,
          email: row.email,
          success: result.success,
          error: result.success ? undefined : result.error,
        });
      } catch (err) {
        results.push({
          rowIndex: row.index,
          name: row.name,
          email: row.email,
          success: false,
          error: err instanceof Error ? err.message : "Unexpected error.",
        });
      }
      setPhase({ type: "importing", rows: validRows, done: i + 1, results: [...results] });
    }

    setPhase({ type: "done", results });
  }

  function handleClose() {
    if (phase.type === "done") router.refresh();
    onClose();
  }

  function handleReset() {
    setPhase({ type: "idle" });
    setFileError(null);
    if (fileRef.current) fileRef.current.value = "";
  }

  const isImporting = phase.type === "importing";

  return (
    /* Backdrop */
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      onClick={(e) => { if (e.target === e.currentTarget && !isImporting) handleClose(); }}
    >
      <div className="relative w-full max-w-3xl rounded-xl border border-slate-200 bg-white shadow-2xl flex flex-col max-h-[90vh]">

        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 shrink-0">
          <h2 className="text-lg font-semibold text-slate-900">Import Staff from Excel</h2>
          {!isImporting && (
            <button
              onClick={handleClose}
              className="rounded p-1 text-slate-400 hover:text-slate-700 hover:bg-slate-100"
            >
              <svg className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                <path fillRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clipRule="evenodd" />
              </svg>
            </button>
          )}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5">

          {/* ── IDLE ─────────────────────────────────────────────────────── */}
          {(phase.type === "idle" || phase.type === "checking") && (
            <div className="flex flex-col gap-5">
              <div className="rounded-lg border border-slate-200 bg-brand-light p-4 text-sm text-slate-600">
                <p className="font-medium text-slate-800 mb-1">Before you start</p>
                <ol className="list-decimal pl-4 space-y-1">
                  <li>
                    Download the template, fill in your staff details, then come back here to upload it.
                  </li>
                  <li>Column B (Rank) has a dropdown — only the listed ranks are accepted.</li>
                  <li>All new accounts will receive the temporary password <code className="font-mono text-xs bg-white px-1 rounded">{TEMP_PASSWORD}</code>.</li>
                </ol>
              </div>

              <a
                href="/api/staff-template"
                download
                className="inline-flex w-fit items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-brand-tint/60 shadow-sm"
              >
                <svg className="h-4 w-4 text-slate-500" viewBox="0 0 20 20" fill="currentColor">
                  <path fillRule="evenodd" d="M3 17a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zm3.293-7.707a1 1 0 011.414 0L9 10.586V3a1 1 0 112 0v7.586l1.293-1.293a1 1 0 111.414 1.414l-3 3a1 1 0 01-1.414 0l-3-3a1 1 0 010-1.414z" clipRule="evenodd" />
                </svg>
                Download Template
              </a>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">
                  Upload filled Excel file{" "}
                  <span className="font-normal text-slate-400">(.xlsx)</span>
                </label>
                <input
                  ref={fileRef}
                  type="file"
                  accept=".xlsx"
                  className={`${inputClasses} cursor-pointer file:mr-3 file:cursor-pointer file:rounded file:border-0 file:bg-brand-primary file:px-3 file:py-1 file:text-xs file:font-semibold file:text-white`}
                  onChange={handleFileChange}
                  disabled={phase.type === "checking"}
                />
                {fileError && (
                  <p className="mt-2 text-sm text-red-600">{fileError}</p>
                )}
                {phase.type === "checking" && (
                  <p className="mt-2 text-sm text-slate-500">Checking file…</p>
                )}
              </div>
            </div>
          )}

          {/* ── PREVIEW ──────────────────────────────────────────────────── */}
          {phase.type === "preview" && (() => {
            const rows = phase.rows;
            const errorCount = rows.filter((r) => r.errors.length > 0).length;
            const validCount = rows.length - errorCount;
            const allValid = errorCount === 0;

            return (
              <div className="flex flex-col gap-4">
                {/* Summary banner */}
                <div className={`rounded-md border px-4 py-3 text-sm ${allValid
                    ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                    : "border-amber-300 bg-amber-50 text-amber-800"
                  }`}>
                  <span className="font-semibold">
                    {rows.length} {rows.length === 1 ? "row" : "rows"} found
                  </span>
                  {" — "}
                  <span className="font-semibold text-emerald-700">{validCount} valid</span>
                  {errorCount > 0 && (
                    <>, <span className="font-semibold text-red-700">{errorCount} {errorCount === 1 ? "error" : "errors"}</span>. Fix errors in the file and re-upload.</>
                  )}
                </div>

                {/* Preview table */}
                <div className="overflow-x-auto rounded-lg border border-slate-200">
                  <table className="w-full min-w-[600px] text-sm">
                    <thead className="bg-brand-light border-b border-slate-200">
                      <tr>
                        {["#", "Name", "Rank", "Email", "Days", "Status"].map((h) => (
                          <th key={h} className="px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {rows.map((row) => {
                        const ok = row.errors.length === 0;
                        return (
                          <tr key={row.index} className={ok ? "hover:bg-brand-tint/60" : "bg-red-50 hover:bg-red-100"}>
                            <td className="px-3 py-2 text-slate-400 text-xs">{row.index}</td>
                            <td className="px-3 py-2 font-medium text-slate-900">
                              {row.name || <span className="text-slate-400 italic">blank</span>}
                            </td>
                            <td className="px-3 py-2 text-slate-600">
                              {row.rank || <span className="text-slate-400 italic">blank</span>}
                            </td>
                            <td className="px-3 py-2 text-slate-600 text-xs break-all">
                              {row.email || <span className="text-slate-400 italic">blank</span>}
                            </td>
                            <td className="px-3 py-2 text-center text-slate-600">
                              {row.annualEntitlement || "—"}
                              {row.inheritedEntitlement && (
                                <span className="ml-1 text-[10px] text-slate-400">by rank</span>
                              )}
                            </td>
                            <td className="px-3 py-2">
                              {ok ? (
                                <span className="text-emerald-700 font-medium text-xs">Valid</span>
                              ) : (
                                <ul className="list-disc list-inside text-xs text-red-700 space-y-0.5">
                                  {row.errors.map((err, i) => (
                                    <li key={i}>{err}</li>
                                  ))}
                                </ul>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })()}

          {/* ── IMPORTING ────────────────────────────────────────────────── */}
          {phase.type === "importing" && (() => {
            const { rows, done, results } = phase;
            const pct = rows.length > 0 ? Math.round((done / rows.length) * 100) : 0;
            const current = rows[done] ?? rows[done - 1];
            return (
              <div className="flex flex-col gap-5 py-2">
                <p className="text-sm text-slate-700">
                  {done < rows.length
                    ? `Creating account ${done + 1} of ${rows.length}… (${current?.name ?? ""})`
                    : "Finishing up…"}
                </p>
                <div className="h-3 w-full overflow-hidden rounded-full bg-slate-200">
                  <div
                    className="h-full rounded-full bg-brand-primary transition-all duration-300"
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <p className="text-xs text-slate-500">{done} of {rows.length} accounts created</p>
                {results.some((r) => !r.success) && (
                  <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2">
                    <p className="text-xs font-medium text-red-700 mb-1">Errors so far:</p>
                    <ul className="text-xs text-red-600 space-y-0.5">
                      {results.filter((r) => !r.success).map((r) => (
                        <li key={r.rowIndex}>Row {r.rowIndex} — {r.name}: {r.error}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            );
          })()}

          {/* ── DONE ─────────────────────────────────────────────────────── */}
          {phase.type === "done" && (() => {
            const { results } = phase;
            const successes = results.filter((r) => r.success);
            const failures = results.filter((r) => !r.success);
            return (
              <div className="flex flex-col gap-4 py-2">
                <div className={`rounded-md border px-4 py-3 text-sm ${failures.length === 0
                    ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                    : "border-amber-300 bg-amber-50 text-amber-800"
                  }`}>
                  <p className="font-semibold">
                    {failures.length === 0
                      ? `All ${successes.length} accounts created successfully.`
                      : `${successes.length} of ${results.length} accounts created.`}
                  </p>
                </div>

                {failures.length > 0 && (
                  <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3">
                    <p className="text-sm font-semibold text-red-800 mb-2">
                      {failures.length} {failures.length === 1 ? "account" : "accounts"} could not be created:
                    </p>
                    <ul className="text-xs text-red-700 space-y-1">
                      {failures.map((r) => (
                        <li key={r.rowIndex}>
                          Row {r.rowIndex} — <span className="font-medium">{r.name}</span> ({r.email}): {r.error}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {successes.length > 0 && (
                  <div className="rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
                    <p className="font-semibold mb-1">Temporary password reminder</p>
                    <p>
                      All imported accounts use the temporary password{" "}
                      <code className="font-mono bg-white rounded px-1 text-xs">{TEMP_PASSWORD}</code>.
                      Share this with each staff member — they will be prompted to set their own password on first login.
                    </p>
                  </div>
                )}
              </div>
            );
          })()}

        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-slate-200 px-6 py-4 shrink-0">
          <div>
            {phase.type === "preview" && (
              <button
                onClick={handleReset}
                className="text-sm font-medium text-slate-500 hover:text-slate-800"
              >
                Choose a different file
              </button>
            )}
          </div>
          <div className="flex gap-3">
            {!isImporting && phase.type !== "done" && (
              <button
                onClick={handleClose}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-brand-tint/60"
              >
                Cancel
              </button>
            )}
            {phase.type === "preview" && (() => {
              const rows = phase.rows;
              const hasErrors = rows.some((r) => r.errors.length > 0);
              const validCount = rows.filter((r) => r.errors.length === 0).length;
              return (
                <button
                  onClick={handleImport}
                  disabled={hasErrors || validCount === 0}
                  className="rounded-lg bg-brand-primary shadow-sm shadow-indigo-500/25 px-5 py-2 text-sm font-semibold text-white hover:bg-brand-primary-hover disabled:opacity-50"
                >
                  Import {validCount} Staff {validCount === 1 ? "Member" : "Members"}
                </button>
              );
            })()}
            {phase.type === "done" && (
              <button
                onClick={handleClose}
                className="rounded-lg bg-brand-primary shadow-sm shadow-indigo-500/25 px-5 py-2 text-sm font-semibold text-white hover:bg-brand-primary-hover"
              >
                Close and Refresh
              </button>
            )}
          </div>
        </div>

      </div>
    </div>
  );
}
