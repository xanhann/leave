"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { getSupabaseBrowser } from "@/lib/supabase/browser-client";
import { linkStaffRecord } from "@/app/actions/auth";
import { inputClasses } from "@/components/form-field";
import { Logo } from "@/components/logo";

type Mode = "signin" | "register";

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    setInfo(null);

    const supabase = getSupabaseBrowser();

    if (mode === "signin") {
      const { error: signInError } = await supabase.auth.signInWithPassword({ email, password });
      if (signInError) {
        setError(signInError.message);
        setLoading(false);
        return;
      }
      router.push("/");
      router.refresh();
      return;
    }

    const { data, error: signUpError } = await supabase.auth.signUp({ email, password });
    if (signUpError) {
      setError(signUpError.message);
      setLoading(false);
      return;
    }

    if (!data.session) {
      setInfo("Account created. Check your email to confirm your address, then sign in.");
      setLoading(false);
      return;
    }

    const result = await linkStaffRecord(data.user!.id, email);
    if (!result.success) {
      setError(result.error);
      setLoading(false);
      return;
    }

    router.push("/");
    router.refresh();
  }

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-brand-light px-4 py-12">
      {/* Brand hero */}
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
          <p className="mt-3 text-sm text-slate-600">Leave Application System</p>
        </div>
      </div>

      {/* Form card */}
      <div className="w-full max-w-sm">
        <div className="rounded-xl border border-slate-200 bg-white p-8 shadow-md">
          <div className="mb-6 flex rounded-lg border border-slate-200 bg-brand-light p-0.5">
            {(["signin", "register"] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => { setMode(m); setError(null); setInfo(null); }}
                className={`flex-1 rounded-md py-1.5 text-sm font-medium transition-all ${
                  mode === m
                    ? "bg-brand-dark text-white shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {m === "signin" ? "Sign In" : "Register"}
              </button>
            ))}
          </div>

          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="email" className="text-sm font-medium text-slate-700">
                Email address
              </label>
              <input
                id="email"
                type="email"
                autoComplete="email"
                required
                className={inputClasses}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="password" className="text-sm font-medium text-slate-700">
                Password
              </label>
              <input
                id="password"
                type="password"
                autoComplete={mode === "signin" ? "current-password" : "new-password"}
                required
                minLength={6}
                className={inputClasses}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>

            {mode === "register" && (
              <p className="text-xs text-slate-500">
                Your email must match a staff record created by your administrator.
              </p>
            )}

            {error && (
              <p className="rounded-md border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-700">
                {error}
              </p>
            )}

            {info && (
              <p className="rounded-md border border-blue-300 bg-blue-50 px-3 py-2 text-sm text-blue-700">
                {info}
              </p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="mt-1 rounded-md bg-brand-dark px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-mid disabled:cursor-not-allowed disabled:opacity-60 transition-colors"
            >
              {loading ? "Please wait…" : mode === "signin" ? "Sign In" : "Create Account"}
            </button>
          </form>
        </div>
      </div>
    </main>
  );
}
