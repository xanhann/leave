"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import type { StaffBasic } from "@/lib/data/staff";
import type { StaffRole } from "@/types/database";
import type { StaffFormInput } from "@/app/actions/admin";
import { FormField, inputClasses } from "@/components/form-field";

const ROLES: { value: StaffRole; label: string }[] = [
  { value: "staff", label: "Staff" },
  { value: "supervisor", label: "Supervisor" },
  { value: "branch_head", label: "Branch Head" },
  { value: "admin", label: "Admin" },
];

interface StaffFormProps {
  allStaff: StaffBasic[];
  initial?: Partial<StaffBasic>;
  action: (input: StaffFormInput) => Promise<{ success: boolean; error?: string }>;
  submitLabel: string;
  showPasswordField?: boolean;
}

export function StaffForm({ allStaff, initial, action, submitLabel, showPasswordField }: StaffFormProps) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    const fd = new FormData(e.currentTarget);
    const result = await action({
      name: fd.get("name") as string,
      rank: fd.get("rank") as string,
      postingBranch: fd.get("postingBranch") as string,
      email: fd.get("email") as string,
      role: fd.get("role") as StaffRole,
      annualEntitlement: Number(fd.get("annualEntitlement")),
      basicAnnualPay: fd.get("basicAnnualPay") as string,
      salaryRange: fd.get("salaryRange") as string,
      supervisorId: fd.get("supervisorId") as string,
      approvingAuthorityId: fd.get("approvingAuthorityId") as string,
      tempPassword: showPasswordField ? (fd.get("tempPassword") as string) : undefined,
    });
    setLoading(false);
    if (!result.success) {
      setError(result.error ?? "Something went wrong.");
    } else {
      router.push("/admin");
      router.refresh();
    }
  }

  const staffOptions = allStaff.filter((s) => s.role !== "admin");

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-5">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <FormField label="Full Name" htmlFor="name" required>
          <input id="name" name="name" className={inputClasses} defaultValue={initial?.name ?? ""} required />
        </FormField>

        <FormField label="Rank" htmlFor="rank" required>
          <input id="rank" name="rank" className={inputClasses} defaultValue={initial?.rank ?? ""} required />
        </FormField>

        <FormField label="Posting / Branch" htmlFor="postingBranch" required>
          <input id="postingBranch" name="postingBranch" className={inputClasses} defaultValue={initial?.posting_branch ?? ""} required />
        </FormField>

        <FormField label="Email Address" htmlFor="email" required>
          <input id="email" name="email" type="email" className={inputClasses} defaultValue={initial?.email ?? ""} required />
        </FormField>

        <FormField label="Role" htmlFor="role" required>
          <select id="role" name="role" className={inputClasses} defaultValue={initial?.role ?? "staff"} required>
            {ROLES.map((r) => (
              <option key={r.value} value={r.value}>{r.label}</option>
            ))}
          </select>
        </FormField>

        <FormField label="Annual Leave Entitlement (days)" htmlFor="annualEntitlement" required>
          <input id="annualEntitlement" name="annualEntitlement" type="number" min={0} max={366} className={inputClasses} defaultValue={initial?.annual_entitlement ?? 30} required />
        </FormField>

        <FormField label="Basic Annual Pay" htmlFor="basicAnnualPay" hint="Optional">
          <input id="basicAnnualPay" name="basicAnnualPay" type="number" min={0} className={inputClasses} defaultValue={initial?.basic_annual_pay ?? ""} />
        </FormField>

        <FormField label="Salary Range" htmlFor="salaryRange" hint="Optional">
          <input id="salaryRange" name="salaryRange" className={inputClasses} defaultValue={initial?.salary_range ?? ""} />
        </FormField>

        <FormField label="Supervisor" htmlFor="supervisorId" hint="Leave blank if none">
          <select id="supervisorId" name="supervisorId" className={inputClasses} defaultValue={initial?.supervisor_id ?? ""}>
            <option value="">— None —</option>
            {staffOptions.map((s) => (
              <option key={s.id} value={s.id}>{s.name} ({s.rank})</option>
            ))}
          </select>
        </FormField>

        <FormField label="Approving Authority" htmlFor="approvingAuthorityId" hint="Leave blank if none">
          <select id="approvingAuthorityId" name="approvingAuthorityId" className={inputClasses} defaultValue={initial?.approving_authority_id ?? ""}>
            <option value="">— None —</option>
            {staffOptions.map((s) => (
              <option key={s.id} value={s.id}>{s.name} ({s.rank})</option>
            ))}
          </select>
        </FormField>
      </div>

      {showPasswordField && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-4">
          <p className="mb-3 text-sm font-medium text-amber-800">
            Login credentials — share this with the staff member so they can sign in for the first time.
            They will be prompted to set their own password immediately after.
          </p>
          <FormField label="Temporary Password" htmlFor="tempPassword" required>
            <input
              id="tempPassword"
              name="tempPassword"
              type="text"
              autoComplete="off"
              minLength={6}
              className={inputClasses}
              placeholder="Min. 6 characters"
              required
            />
          </FormField>
        </div>
      )}

      {error && (
        <p className="rounded-md border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>
      )}

      <div className="flex justify-end gap-3">
        <button type="button" onClick={() => router.push("/admin")}
          className="rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-brand-light">
          Cancel
        </button>
        <button type="submit" disabled={loading}
          className="rounded-md bg-brand-dark px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-mid disabled:opacity-60">
          {loading ? "Saving…" : submitLabel}
        </button>
      </div>
    </form>
  );
}
