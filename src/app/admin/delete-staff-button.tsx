"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { getSupabaseBrowser } from "@/lib/supabase/browser-client";
import { deleteStaff } from "@/app/actions/admin";
import { inputClasses } from "@/components/form-field";

interface Props {
  staffId: string;
  staffName: string;
  adminEmail: string;
}

export function DeleteStaffButton({ staffId, staffName, adminEmail }: Props) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function closeModal() {
    setOpen(false);
    setPassword("");
    setError(null);
  }

  async function handleDelete() {
    if (!password) {
      setError("Enter your password to confirm.");
      return;
    }
    setLoading(true);
    setError(null);

    const supabase = getSupabaseBrowser();
    const { error: authError } = await supabase.auth.signInWithPassword({
      email: adminEmail,
      password,
    });

    if (authError) {
      setLoading(false);
      setError("Incorrect password. Please try again.");
      return;
    }

    const result = await deleteStaff(staffId);
    setLoading(false);

    if (!result.success) {
      setError(result.error ?? "Something went wrong.");
      return;
    }

    closeModal();
    router.refresh();
  }

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="ml-3 text-sm font-medium text-red-600 hover:text-red-800"
      >
        Delete
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4"
          onClick={(e) => { if (e.target === e.currentTarget) closeModal(); }}
        >
          <div className="w-full max-w-sm whitespace-normal rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <h2 className="text-base font-semibold text-slate-900">Delete staff member?</h2>
            <p className="mt-1.5 text-sm text-slate-600">
              This will permanently delete <span className="font-medium">{staffName}</span>&apos;s
              record and their login access. This cannot be undone.
            </p>

            <div className="mt-5 flex flex-col gap-1.5">
              <label htmlFor="confirm-password" className="text-sm font-medium text-slate-700">
                Enter your password to confirm
              </label>
              <input
                id="confirm-password"
                type="password"
                autoComplete="current-password"
                className={inputClasses}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") handleDelete(); }}
                autoFocus
              />
            </div>

            {error && (
              <p className="mt-2 text-sm text-red-600">{error}</p>
            )}

            <div className="mt-5 flex justify-end gap-3">
              <button
                type="button"
                onClick={closeModal}
                disabled={loading}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDelete}
                disabled={loading}
                className="rounded-md bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-60"
              >
                {loading ? "Deleting…" : "Delete"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
