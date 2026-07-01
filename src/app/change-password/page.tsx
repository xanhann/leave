"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { getSupabaseBrowser } from "@/lib/supabase/browser-client";
import { markPasswordChanged } from "@/app/actions/auth";
import { Logo } from "@/components/logo";
import { inputClasses } from "@/components/form-field";

export default function ChangePasswordPage() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (password !== confirm) {
      setError("Passwords do not match.");
      return;
    }
    setLoading(true);
    setError(null);

    const supabase = getSupabaseBrowser();

    // Update the password and clear the force_password_change flag in user metadata.
    const { error: updateError } = await supabase.auth.updateUser({
      password,
      data: { force_password_change: false },
    });

    if (updateError) {
      setLoading(false);
      setError(updateError.message);
      return;
    }

    // Also clear the flag in the staff table (source of truth).
    await markPasswordChanged();

    router.push("/");
    router.refresh();
  }

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-brand-light px-4 py-12">
      <div className="mb-8 flex flex-col items-center gap-4">
        <div className="flex h-20 w-20 items-center justify-center rounded-2xl bg-brand-dark shadow-lg">
          <Logo variant="icon" iconSize={52} />
        </div>
        <div className="text-center">
          <h1 className="text-2xl font-bold text-brand-dark">
            IS<span className="text-brand-green">Audit</span>
          </h1>
          <p className="mt-0.5 text-xs font-medium uppercase tracking-[0.15em] text-slate-500">
            Information Systems Audit
          </p>
        </div>
      </div>

      <div className="w-full max-w-sm">
        <div className="rounded-xl border border-slate-200 bg-white p-8 shadow-md">
          <h2 className="text-lg font-semibold text-slate-900">Set your password</h2>
          <p className="mt-1 text-sm text-slate-600">
            You are using a temporary password. Please choose a permanent one to continue.
          </p>

          <form onSubmit={handleSubmit} className="mt-6 flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="password" className="text-sm font-medium text-slate-700">
                New password
              </label>
              <input
                id="password"
                type="password"
                autoComplete="new-password"
                required
                minLength={8}
                className={inputClasses}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              <p className="text-xs text-slate-500">Minimum 8 characters</p>
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="confirm" className="text-sm font-medium text-slate-700">
                Confirm password
              </label>
              <input
                id="confirm"
                type="password"
                autoComplete="new-password"
                required
                minLength={8}
                className={inputClasses}
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
              />
            </div>

            {error && (
              <p className="rounded-md border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-700">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="mt-1 rounded-md bg-brand-dark px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-mid disabled:cursor-not-allowed disabled:opacity-60 transition-colors"
            >
              {loading ? "Saving…" : "Set Password & Continue"}
            </button>
          </form>
        </div>
      </div>
    </main>
  );
}
