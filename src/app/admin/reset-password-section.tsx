"use client";

import { useState } from "react";
import { inputClasses } from "@/components/form-field";

const DEFAULT_TEMP_PASSWORD = "P@ssw0rd123";

interface Props {
  staffId: string;
  // Passed as a prop from the server component so the client bundle never
  // directly imports from the "use server" file (avoids bundler boundary issues).
  action: (staffId: string, password: string) => Promise<{ success: boolean; error?: string }>;
}

export function ResetPasswordSection({ staffId, action }: Props) {
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState(DEFAULT_TEMP_PASSWORD);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  async function handleReset() {
    setLoading(true);
    setError(null);
    setSuccess(false);

    const result = await action(staffId, password);
    setLoading(false);

    if (!result.success) {
      setError(result.error ?? "Something went wrong.");
    } else {
      setSuccess(true);
      setOpen(false);
      setPassword(DEFAULT_TEMP_PASSWORD);
    }
  }

  return (
    <div className="mt-6 rounded-lg border border-slate-200 p-5">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h3 className="text-sm font-semibold text-slate-800">Reset Password</h3>
          <p className="mt-0.5 text-xs text-slate-500">
            Set a new temporary password. The staff member will be required to change it on next login.
          </p>
        </div>
        {!open && (
          <button
            type="button"
            onClick={() => { setOpen(true); setSuccess(false); setError(null); }}
            className="shrink-0 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-semibold text-slate-700 hover:bg-brand-tint/60"
          >
            Reset
          </button>
        )}
      </div>

      {success && (
        <p className="mt-3 rounded-md border border-emerald-300 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
          Password reset. The staff member will be prompted to set a new password on next login.
        </p>
      )}

      {open && (
        <div className="mt-4 flex flex-col gap-3">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="new-temp-password" className="text-sm font-medium text-slate-700">
              New temporary password
            </label>
            <input
              id="new-temp-password"
              type="text"
              autoComplete="off"
              className={inputClasses}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>

          {error && (
            <p className="text-sm text-red-600">{error}</p>
          )}

          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={() => { setOpen(false); setError(null); setPassword(DEFAULT_TEMP_PASSWORD); }}
              disabled={loading}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleReset}
              disabled={loading || password.trim().length < 6}
              className="rounded-lg bg-brand-primary shadow-sm shadow-indigo-500/25 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-primary-hover disabled:opacity-60"
            >
              {loading ? "Resetting…" : "Set Password"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
