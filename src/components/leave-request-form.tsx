"use client";

import { FormEvent, useMemo, useState } from "react";
import { LeaveRequestFormData } from "@/types/leave";
import type { StaffWithBalance } from "@/types/database";
import { calculateBalanceOfLeave, calculateTotalLeaveDue, toNumber } from "@/lib/leave-calculations";
import { isWorkingDay, addWorkingDays } from "@/lib/working-days";
import { FormField, inputClasses, readOnlyClasses } from "@/components/form-field";
import { FormSection } from "@/components/form-section";
import { LeavePrintView } from "@/components/leave-print-view";
import { submitLeaveRequest } from "@/app/actions/leave-requests";

interface LeaveRequestFormProps {
  staff: StaffWithBalance;
}

const today = () => new Date().toISOString().slice(0, 10);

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
    date: today(),
    signature: "",
  };
}

export function LeaveRequestForm({ staff }: LeaveRequestFormProps) {
  const [formData, setFormData] = useState<LeaveRequestFormData>(() => initialFormData(staff));
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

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

  // Warn if the chosen departure date is not a working day.
  const departureDayWarning = useMemo(() => {
    if (!formData.dateOfDeparture) return null;
    if (!isWorkingDay(formData.dateOfDeparture)) {
      return "This date falls on a weekend or public holiday. Please select a working day as your departure date.";
    }
    return null;
  }, [formData.dateOfDeparture]);

  // Auto-calculate Date of Return from departure date + working days required.
  const computedDateOfReturn = useMemo(() => {
    const days = Number(formData.daysRequired);
    if (!formData.dateOfDeparture || !days || days <= 0) return "";
    if (!isWorkingDay(formData.dateOfDeparture)) return "";
    return addWorkingDays(formData.dateOfDeparture, days);
  }, [formData.dateOfDeparture, formData.daysRequired]);

  function updateField<K extends keyof LeaveRequestFormData>(field: K, value: LeaveRequestFormData[K]) {
    setSubmitError(null);
    setSubmitted(false);
    setFormData((prev) => ({ ...prev, [field]: value }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (departureDayWarning) {
      setSubmitError("Please select a valid working day as your departure date.");
      return;
    }
    if (!computedDateOfReturn) {
      setSubmitError("Please enter a departure date and number of days required.");
      return;
    }

    setSubmitting(true);
    setSubmitError(null);

    const result = await submitLeaveRequest({
      staffId: formData.staffId,
      previousYearApproved: toNumber(formData.previousYearLeave),
      currentYearEntitlement: toNumber(formData.currentYearLeave),
      daysAlreadyTaken: toNumber(formData.daysAlreadyTaken),
      daysRequired: toNumber(formData.daysRequired),
      dateDeparture: formData.dateOfDeparture,
      dateReturn: computedDateOfReturn,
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

  // Merge computed return date into formData for the print view.
  const printData = useMemo(
    () => ({ ...formData, dateOfReturn: computedDateOfReturn }),
    [formData, computedDateOfReturn]
  );

  if (submitted) {
    return (
      <div className="flex flex-col gap-6">
        <div className="rounded-md border border-green-300 bg-green-50 px-4 py-3 text-sm text-green-800">
          Leave request recorded and saved to the leave register. Review the form below, then print it or
          save it as a PDF for your records.
        </div>

        <div className="no-print flex flex-wrap justify-end gap-3">
          <button
            type="button"
            onClick={() => setSubmitted(false)}
            className="rounded-md border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-brand-green focus:ring-offset-2"
          >
            Back to Form
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="rounded-md bg-brand-dark px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-brand-mid focus:outline-none focus:ring-2 focus:ring-brand-green focus:ring-offset-2"
          >
            Print / Save as PDF
          </button>
        </div>

        <div className="rounded-lg border border-slate-200 shadow-sm print:border-none print:shadow-none">
          <LeavePrintView data={printData} totalLeaveDue={totalLeaveDue} balanceOfLeave={balanceOfLeave} />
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
          <input id="postingBranch" className={inputClasses} value={formData.postingBranch} readOnly required />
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

      <FormSection
        title="Leave Entitlement"
        description="Total leave due and balance are calculated automatically. Days already taken are summed from your approved leave history."
      >
        <FormField label="Previous Year (if any approved)" htmlFor="previousYearLeave">
          <input
            id="previousYearLeave"
            type="number"
            min={0}
            className={inputClasses}
            value={formData.previousYearLeave}
            onChange={(e) => updateField("previousYearLeave", e.target.value)}
          />
        </FormField>

        <FormField label="Current Year" htmlFor="currentYearLeave">
          <input
            id="currentYearLeave"
            type="number"
            min={0}
            className={inputClasses}
            value={formData.currentYearLeave}
            onChange={(e) => updateField("currentYearLeave", e.target.value)}
          />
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

        <FormField label="Balance of Leave" htmlFor="balanceOfLeave" hint="Total leave due − days already taken">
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
              This exceeds your balance of leave ({balanceOfLeave} day{balanceOfLeave === 1 ? "" : "s"} available).
            </p>
          )}
        </FormField>

        <div />

        <FormField label="Date of Departure" htmlFor="dateOfDeparture" required>
          <input
            id="dateOfDeparture"
            type="date"
            className={inputClasses}
            value={formData.dateOfDeparture}
            onChange={(e) => updateField("dateOfDeparture", e.target.value)}
            required
            aria-invalid={!!departureDayWarning}
          />
          {departureDayWarning && (
            <p className="mt-1.5 text-sm font-medium text-red-600">{departureDayWarning}</p>
          )}
        </FormField>

        <FormField
          label="Date of Return"
          htmlFor="dateOfReturn"
          hint="Auto-calculated from departure date and working days"
        >
          <div
            id="dateOfReturn"
            className={readOnlyClasses}
          >
            {computedDateOfReturn
              ? new Date(computedDateOfReturn + "T00:00:00").toLocaleDateString("en-GB", {
                  day: "2-digit",
                  month: "short",
                  year: "numeric",
                })
              : <span className="text-slate-400 italic">Awaiting departure date &amp; days required</span>
            }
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

        <FormField label="Phone No." htmlFor="phoneNo">
          <input
            id="phoneNo"
            type="tel"
            className={inputClasses}
            value={formData.phoneNo}
            onChange={(e) => updateField("phoneNo", e.target.value)}
          />
        </FormField>

        <FormField label="Cell Phone" htmlFor="cellPhone" required>
          <input
            id="cellPhone"
            type="tel"
            className={inputClasses}
            value={formData.cellPhone}
            onChange={(e) => updateField("cellPhone", e.target.value)}
            required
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
          hint="Type your full name to sign this form."
          required
        >
          <input
            id="signature"
            className={inputClasses}
            value={formData.signature}
            onChange={(e) => updateField("signature", e.target.value)}
            required
          />
        </FormField>
      </FormSection>

      {exceedsBalance && (
        <div className="rounded-md border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          The number of days requested exceeds your available leave balance. You may still submit, but it
          will need to be reviewed before approval.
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
          disabled={submitting}
          className="rounded-md bg-brand-dark px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-brand-mid focus:outline-none focus:ring-2 focus:ring-brand-green focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {submitting ? "Submitting…" : "Submit Leave Request"}
        </button>
      </div>
    </form>
  );
}
