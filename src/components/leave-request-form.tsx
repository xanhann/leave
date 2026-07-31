"use client";

import { FormEvent, useMemo, useState } from "react";
import { LeaveRequestFormData } from "@/types/leave";
import type { StaffWithBalance } from "@/types/database";
import type { StaffOption } from "@/lib/data/staff";
import { calculateBalanceOfLeave, calculateTotalLeaveDue, toNumber } from "@/lib/leave-calculations";
import { isWorkingDay, calculateReturnDate, todayISO, periodsOverlap } from "@/lib/working-days";
import type { LeavePeriod } from "@/lib/data/leave-requests";
import { formatDate } from "@/lib/format";
import { FormField, inputClasses, readOnlyClasses } from "@/components/form-field";
import { FormSection } from "@/components/form-section";
import { SignatureText } from "@/components/signature-text";
import { submitLeaveRequest } from "@/app/actions/leave-requests";

interface LeaveRequestFormProps {
  staff: StaffWithBalance;
  supervisors: StaffOption[];
  /** Live requests this person already has, used to warn about a clash early. */
  activePeriods: LeavePeriod[];
}

function initialFormData(staff: StaffWithBalance): LeaveRequestFormData {
  return {
    staffId: staff.id,
    name: staff.name,
    postingBranch: staff.posting_branch,
    rank: staff.rank,
    basicAnnualPay: staff.basic_annual_pay != null ? String(staff.basic_annual_pay) : "",
    salaryRange: staff.salary_range,
    previousYearLeave: "0",
    currentYearLeave: String(staff.annual_entitlement),
    daysAlreadyTaken: String(staff.daysAlreadyTaken),
    daysRequired: "",
    dateOfDeparture: "",
    dateOfReturn: "",
    leaveAddress: "",
    phoneNo: "",
    cellPhone: "",
    date: todayISO(),
    signature: "",
  };
}

export function LeaveRequestForm({ staff, supervisors, activePeriods }: LeaveRequestFormProps) {
  const [formData, setFormData] = useState<LeaveRequestFormData>(() => initialFormData(staff));
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  // Auto-assign the single supervisor; otherwise require selection.
  const [selectedSupervisorId, setSelectedSupervisorId] = useState<string>(
    () => (supervisors.length === 1 ? supervisors[0].id : "")
  );

  const totalLeaveDue = useMemo(
    () => calculateTotalLeaveDue(formData.previousYearLeave, formData.currentYearLeave),
    [formData.previousYearLeave, formData.currentYearLeave]
  );

  const balanceOfLeave = useMemo(
    () => calculateBalanceOfLeave(totalLeaveDue, formData.daysAlreadyTaken),
    [totalLeaveDue, formData.daysAlreadyTaken]
  );

  const daysRequiredNumber = Number(formData.daysRequired) || 0;
  const exceedsBalance = formData.daysRequired !== "" && daysRequiredNumber > balanceOfLeave;

  // Recomputed per render so a form left open past midnight still validates
  // against the correct day.
  const minDeparture = todayISO();

  const departureDayWarning = useMemo(() => {
    if (!formData.dateOfDeparture) return null;
    if (formData.dateOfDeparture < minDeparture) {
      return "Leave cannot be applied for after it has started. Choose today or a later date.";
    }
    if (!isWorkingDay(formData.dateOfDeparture)) {
      return "This date falls on a weekend or public holiday. Please select a working day as your departure date.";
    }
    return null;
  }, [formData.dateOfDeparture, minDeparture]);

  const computedDateOfReturn = useMemo(() => {
    const days = Number(formData.daysRequired);
    if (!formData.dateOfDeparture || !days || days <= 0) return "";
    if (!isWorkingDay(formData.dateOfDeparture)) return "";
    return calculateReturnDate(formData.dateOfDeparture, days);
  }, [formData.dateOfDeparture, formData.daysRequired]);

  // Mirrors the server's rule so the applicant hears about a clash while
  // choosing dates, not after filling the form in. The server re-checks.
  const clashWarning = useMemo(() => {
    if (!formData.dateOfDeparture || !computedDateOfReturn) return null;
    const clash = activePeriods.find((p) =>
      periodsOverlap(formData.dateOfDeparture, computedDateOfReturn, p.dateDeparture, p.dateReturn)
    );
    if (!clash) return null;
    const stage = clash.status === "approved" ? "approved leave" : "a request already in progress";
    return `This overlaps ${stage}: ${formatDate(clash.dateDeparture)} until you return on ${formatDate(clash.dateReturn)}.`;
  }, [formData.dateOfDeparture, computedDateOfReturn, activePeriods]);

  function updateField<K extends keyof LeaveRequestFormData>(
    field: K,
    value: LeaveRequestFormData[K]
  ) {
    setSubmitError(null);
    setSubmitted(false);
    setFormData((prev) => ({ ...prev, [field]: value }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (supervisors.length === 0) {
      setSubmitError(
        "No supervisor is available in the system. Please ask your administrator to add a Director before submitting a leave request."
      );
      return;
    }

    if (!selectedSupervisorId) {
      setSubmitError("Please select your Immediate Supervisor before submitting.");
      return;
    }

    if (departureDayWarning) {
      setSubmitError(departureDayWarning);
      return;
    }
    if (!computedDateOfReturn) {
      setSubmitError("Please enter a departure date and number of days required.");
      return;
    }
    if (clashWarning) {
      setSubmitError(clashWarning);
      return;
    }

    setSubmitting(true);
    setSubmitError(null);

    const result = await submitLeaveRequest({
      selectedSupervisorId,
      previousYearApproved: toNumber(formData.previousYearLeave),
      daysRequired: toNumber(formData.daysRequired),
      dateDeparture: formData.dateOfDeparture,
      leaveAddress: formData.leaveAddress,
      phoneNo: formData.phoneNo,
      cellPhone: formData.cellPhone,
    });

    setSubmitting(false);

    if (!result.success) {
      setSubmitError(result.error);
      return;
    }

    setSubmitted(true);
  }

  if (submitted) {
    return (
      <div className="flex flex-col gap-6">
        <div className="rounded-md border border-green-300 bg-green-50 px-4 py-3 text-sm text-green-800">
          Your leave request has been submitted and is pending supervisor approval. You can download
          the approved form once it has been fully approved.
        </div>
        <div className="flex justify-end gap-3">
          <button
            type="button"
            onClick={() => setSubmitted(false)}
            className="rounded-md border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50"
          >
            Submit Another
          </button>
          <a
            href="/my-requests"
            className="rounded-md bg-brand-dark px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-brand-mid"
          >
            View My Requests
          </a>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-8">
      <FormSection
        title="Staff Details"
        description="Your details are pulled from your staff record. Contact your administrator if anything is incorrect."
      >
        <FormField label="Name" htmlFor="name" required>
          <input id="name" className={inputClasses} value={formData.name} readOnly required />
        </FormField>

        <FormField label="Posting/Branch" htmlFor="postingBranch" required>
          <input
            id="postingBranch"
            className={inputClasses}
            value={formData.postingBranch}
            readOnly
            required
          />
        </FormField>

        <FormField label="Rank" htmlFor="rank" required>
          <input id="rank" className={inputClasses} value={formData.rank} readOnly required />
        </FormField>

        <FormField label="Basic Annual Pay" htmlFor="basicAnnualPay" hint="Leave blank if not on file.">
          <input
            id="basicAnnualPay"
            className={inputClasses}
            value={formData.basicAnnualPay}
            placeholder="Not on file"
            readOnly
          />
        </FormField>

        <FormField label="Salary Range" htmlFor="salaryRange">
          <input id="salaryRange" className={inputClasses} value={formData.salaryRange} readOnly />
        </FormField>
      </FormSection>

      {/* ── Supervisor selection ── */}
      <FormSection
        title="Immediate Supervisor"
        description="Select the Director who will review and forward your request."
      >
        {supervisors.length === 0 ? (
          <div className="col-span-2 rounded-md border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-800">
            No Director is currently available in the system. Contact your administrator before
            submitting a leave request.
          </div>
        ) : supervisors.length === 1 ? (
          <div className="col-span-2 rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700">
            <span className="font-medium">{supervisors[0].name}</span>
            <span className="ml-2 text-slate-500">({supervisors[0].rank})</span>
            <span className="ml-2 text-xs text-slate-400">Auto-assigned — only one Director in the system</span>
          </div>
        ) : (
          <FormField label="Immediate Supervisor" htmlFor="supervisorSelect" required>
            <select
              id="supervisorSelect"
              className={inputClasses}
              value={selectedSupervisorId}
              onChange={(e) => setSelectedSupervisorId(e.target.value)}
              required
            >
              <option value="" disabled>— Select a Director —</option>
              {supervisors.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.rank})
                </option>
              ))}
            </select>
          </FormField>
        )}
      </FormSection>

      <FormSection
        title="Leave Entitlement"
        description="Total leave due and balance are calculated automatically. Days already taken are summed from your approved leave history."
      >
        <FormField
          label="Previous Year (if any approved)"
          htmlFor="previousYearLeave"
          hint={`Carried-over days, if any. Cannot exceed ${staff.annual_entitlement}.`}
        >
          <input
            id="previousYearLeave"
            type="number"
            min={0}
            max={staff.annual_entitlement}
            className={inputClasses}
            value={formData.previousYearLeave}
            onChange={(e) => updateField("previousYearLeave", e.target.value)}
          />
        </FormField>

        <FormField
          label="Current Year"
          htmlFor="currentYearLeave"
          hint="From your staff record."
        >
          <div id="currentYearLeave" className={readOnlyClasses}>
            {staff.annual_entitlement} day{staff.annual_entitlement === 1 ? "" : "s"}
          </div>
        </FormField>

        <FormField label="Total Leave Due" htmlFor="totalLeaveDue" hint="Previous year + current year">
          <div id="totalLeaveDue" className={readOnlyClasses}>
            {totalLeaveDue} day{totalLeaveDue === 1 ? "" : "s"}
          </div>
        </FormField>

        <FormField
          label="No. of Days Already Taken"
          htmlFor="daysAlreadyTaken"
          hint="Sum of your approved leave requests."
        >
          <div id="daysAlreadyTaken" className={readOnlyClasses}>
            {formData.daysAlreadyTaken || 0} day{formData.daysAlreadyTaken === "1" ? "" : "s"}
          </div>
        </FormField>

        <FormField
          label="Balance of Leave"
          htmlFor="balanceOfLeave"
          hint="Total leave due − days already taken"
        >
          <div id="balanceOfLeave" className={readOnlyClasses}>
            {balanceOfLeave} day{balanceOfLeave === 1 ? "" : "s"}
          </div>
        </FormField>
      </FormSection>

      <FormSection title="Leave Period">
        <FormField label="Number of Days Required" htmlFor="daysRequired" required>
          <input
            id="daysRequired"
            type="number"
            min={1}
            className={inputClasses}
            value={formData.daysRequired}
            onChange={(e) => updateField("daysRequired", e.target.value)}
            required
            aria-invalid={exceedsBalance}
          />
          {exceedsBalance && (
            <p className="mt-1.5 text-sm font-medium text-red-600">
              This exceeds your balance of leave ({balanceOfLeave} day
              {balanceOfLeave === 1 ? "" : "s"} available).
            </p>
          )}
        </FormField>

        <div />

        <FormField label="Date of Departure" htmlFor="dateOfDeparture" required>
          <input
            id="dateOfDeparture"
            type="date"
            min={minDeparture}
            className={inputClasses}
            value={formData.dateOfDeparture}
            onChange={(e) => updateField("dateOfDeparture", e.target.value)}
            required
            aria-invalid={!!departureDayWarning}
          />
          {departureDayWarning && (
            <p className="mt-1.5 text-sm font-medium text-red-600">{departureDayWarning}</p>
          )}
          {!departureDayWarning && clashWarning && (
            <p className="mt-1.5 text-sm font-medium text-red-600">{clashWarning}</p>
          )}
        </FormField>

        <FormField
          label="Date of Return"
          htmlFor="dateOfReturn"
          hint="First working day back on duty — calculated from your departure date and days required."
        >
          <div id="dateOfReturn" className={readOnlyClasses}>
            {computedDateOfReturn ? (
              new Date(computedDateOfReturn + "T00:00:00").toLocaleDateString("en-GB", {
                day: "2-digit",
                month: "short",
                year: "numeric",
              })
            ) : (
              <span className="text-slate-400 italic">
                Awaiting departure date &amp; days required
              </span>
            )}
          </div>
        </FormField>
      </FormSection>

      <FormSection title="Contact While on Leave">
        <FormField label="Leave Address" htmlFor="leaveAddress" required>
          <textarea
            id="leaveAddress"
            rows={2}
            className={inputClasses}
            value={formData.leaveAddress}
            onChange={(e) => updateField("leaveAddress", e.target.value)}
            required
          />
        </FormField>

        <div />

        <FormField label="Phone No." htmlFor="phoneNo" required>
          <input
            id="phoneNo"
            type="tel"
            className={inputClasses}
            value={formData.phoneNo}
            onChange={(e) => updateField("phoneNo", e.target.value)}
            required
          />
        </FormField>

        <FormField label="Cell Phone" htmlFor="cellPhone" hint="Optional">
          <input
            id="cellPhone"
            type="tel"
            className={inputClasses}
            value={formData.cellPhone}
            onChange={(e) => updateField("cellPhone", e.target.value)}
          />
        </FormField>
      </FormSection>

      <FormSection title="Declaration">
        <FormField label="Date" htmlFor="date" required>
          <input
            id="date"
            type="date"
            className={inputClasses}
            value={formData.date}
            onChange={(e) => updateField("date", e.target.value)}
            required
          />
        </FormField>

        <FormField
          label="Signature of Applicant"
          htmlFor="signature"
          hint="Type your full name — only your first name will appear on the signed form."
          required
        >
          <input
            id="signature"
            className={inputClasses}
            value={formData.signature}
            onChange={(e) => updateField("signature", e.target.value)}
            required
          />
          {formData.signature && (
            <div className="rounded border border-slate-100 bg-slate-50 px-3 py-2">
              <p className="mb-1 text-[10px] font-medium uppercase tracking-wide text-slate-400">Signature preview</p>
              <div style={{ fontSize: "22px" }} className="text-slate-800">
                <SignatureText name={formData.signature.split(" ")[0]} />
              </div>
            </div>
          )}
        </FormField>
      </FormSection>

      {exceedsBalance && (
        <div className="rounded-md border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          The number of days requested exceeds your available leave balance. You may still submit,
          but it will need to be reviewed before approval.
        </div>
      )}

      {submitError && (
        <div className="rounded-md border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800">
          {submitError}
        </div>
      )}

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={submitting || supervisors.length === 0}
          className="rounded-md bg-brand-dark px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-brand-mid focus:outline-none focus:ring-2 focus:ring-brand-green focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {submitting ? "Submitting…" : "Submit Leave Request"}
        </button>
      </div>
    </form>
  );
}
