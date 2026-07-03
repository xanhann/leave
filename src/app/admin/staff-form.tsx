"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { StaffBasic } from "@/lib/data/staff";
import type { StaffRole } from "@/types/database";
import type { StaffFormInput } from "@/app/actions/admin";
import { FormField, inputClasses } from "@/components/form-field";

function rankToRole(rank: string): StaffRole {
  if (rank === "Director") return "supervisor";
  if (rank === "AAG" || rank === "DAG") return "branch_head";
  return "staff";
}

const RANKS = [
  "Assistant Auditor",
  "Auditor",
  "Senior Auditor",
  "Principal Auditor",
  "Assistant Director",
  "Director",
  "AAG",
  "DAG",
];

const ROLES: { value: StaffRole; label: string }[] = [
  { value: "staff", label: "Staff" },
  { value: "supervisor", label: "Supervisor" },
  { value: "branch_head", label: "Branch Head" },
  { value: "admin", label: "Admin" },
];

const DEFAULT_POSTING_BRANCH = "IS Audit";
const DEFAULT_TEMP_PASSWORD = "P@ssw0rd123";

interface StaffFormProps {
  allStaff: StaffBasic[];
  initial?: Partial<StaffBasic>;
  action: (input: StaffFormInput) => Promise<{ success: boolean; error?: string }>;
  submitLabel: string;
  showPasswordField?: boolean;
}

export function StaffForm({ allStaff, initial, action, submitLabel, showPasswordField }: StaffFormProps) {
  const router = useRouter();
  const [formKey, setFormKey] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successName, setSuccessName] = useState<string | null>(null);

  // Controlled rank + role so we can auto-suggest role from rank.
  const [rankValue, setRankValue] = useState(initial?.rank ?? "");
  const [roleValue, setRoleValue] = useState<StaffRole>(initial?.role ?? "staff");

  // When the Add form resets (formKey bumps), reset controlled fields too.
  useEffect(() => {
    if (formKey > 0) {
      setRankValue("");
      setRoleValue("staff");
    }
  }, [formKey]);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setSuccessName(null);
    const fd = new FormData(e.currentTarget);
    const name = fd.get("name") as string;
    const result = await action({
      name,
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
    } else if (showPasswordField) {
      // Add form: show success, reset all fields so the admin can add another.
      setSuccessName(name);
      setFormKey((k) => k + 1);
    } else {
      router.push("/admin/staff");
      router.refresh();
    }
  }

  const staffOptions = allStaff.filter((s) => s.role !== "admin");

  // For the rank dropdown, preserve a legacy value that isn't in our list
  // so editing existing staff doesn't silently clear their rank.
  const legacyRank = initial?.rank && !RANKS.includes(initial.rank) ? initial.rank : null;

  return (
    <form key={formKey} onSubmit={handleSubmit} className="flex flex-col gap-5">
      {successName && (
        <p className="rounded-md border border-green-300 bg-green-50 px-3 py-2 text-sm text-green-700">
          {successName} added successfully. Form is ready for the next staff member.
        </p>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <FormField label="Full Name" htmlFor="name" required>
          <input
            id="name"
            name="name"
            className={inputClasses}
            defaultValue={initial?.name ?? ""}
            required
          />
        </FormField>

        <FormField label="Rank" htmlFor="rank" required>
          <select
            id="rank"
            name="rank"
            className={inputClasses}
            value={rankValue}
            onChange={(e) => {
              setRankValue(e.target.value);
              // Auto-suggest role, but only for non-admin accounts.
              if (roleValue !== "admin") {
                setRoleValue(rankToRole(e.target.value));
              }
            }}
            required
          >
            <option value="" disabled>Select rank</option>
            {legacyRank && <option value={legacyRank}>{legacyRank}</option>}
            {RANKS.map((r) => (
              <option key={r} value={r}>{r}</option>
            ))}
          </select>
        </FormField>

        <FormField label="Posting / Branch" htmlFor="postingBranch" required>
          <input
            id="postingBranch"
            name="postingBranch"
            className={inputClasses}
            defaultValue={initial?.posting_branch ?? DEFAULT_POSTING_BRANCH}
            required
          />
        </FormField>

        <FormField label="Email Address" htmlFor="email" required>
          <input
            id="email"
            name="email"
            type="email"
            className={inputClasses}
            defaultValue={initial?.email ?? ""}
            required
          />
        </FormField>

        <FormField label="Role" htmlFor="role" required hint="Auto-set from rank — override if needed">
          <select
            id="role"
            name="role"
            className={inputClasses}
            value={roleValue}
            onChange={(e) => setRoleValue(e.target.value as StaffRole)}
            required
          >
            {ROLES.map((r) => (
              <option key={r.value} value={r.value}>{r.label}</option>
            ))}
          </select>
        </FormField>

        <FormField label="Annual Leave Entitlement (days)" htmlFor="annualEntitlement" required>
          <input
            id="annualEntitlement"
            name="annualEntitlement"
            type="number"
            min={0}
            max={366}
            className={inputClasses}
            defaultValue={initial?.annual_entitlement ?? 30}
            required
          />
        </FormField>

        <FormField label="Basic Annual Pay" htmlFor="basicAnnualPay" hint="Optional">
          <input
            id="basicAnnualPay"
            name="basicAnnualPay"
            type="number"
            min={0}
            className={inputClasses}
            defaultValue={initial?.basic_annual_pay ?? ""}
          />
        </FormField>

        <FormField label="Salary Range" htmlFor="salaryRange" hint="Optional">
          <input
            id="salaryRange"
            name="salaryRange"
            className={inputClasses}
            defaultValue={initial?.salary_range ?? ""}
          />
        </FormField>

        <FormField label="Supervisor" htmlFor="supervisorId" hint="Leave blank if none">
          <select
            id="supervisorId"
            name="supervisorId"
            className={inputClasses}
            defaultValue={initial?.supervisor_id ?? ""}
          >
            <option value="">— None —</option>
            {staffOptions.map((s) => (
              <option key={s.id} value={s.id}>{s.name} ({s.rank})</option>
            ))}
          </select>
        </FormField>

        <FormField label="Approving Authority" htmlFor="approvingAuthorityId" hint="Leave blank if none">
          <select
            id="approvingAuthorityId"
            name="approvingAuthorityId"
            className={inputClasses}
            defaultValue={initial?.approving_authority_id ?? ""}
          >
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
              defaultValue={DEFAULT_TEMP_PASSWORD}
              required
            />
          </FormField>
        </div>
      )}

      {error && (
        <p className="rounded-md border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>
      )}

      <div className="flex justify-end gap-3">
        <button
          type="button"
          onClick={() => router.push("/admin/staff")}
          className="rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-brand-light"
        >
          {showPasswordField ? "Done" : "Cancel"}
        </button>
        <button
          type="submit"
          disabled={loading}
          className="rounded-md bg-brand-dark px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-mid disabled:opacity-60"
        >
          {loading ? "Saving…" : submitLabel}
        </button>
      </div>
    </form>
  );
}
