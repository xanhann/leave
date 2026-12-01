import { redirect } from "next/navigation";
import Link from "next/link";
import { createAuthServerClient } from "@/lib/supabase/auth-server-client";
import { getStaffForUser } from "@/lib/data/staff";
import { getRankEntitlements } from "@/lib/data/entitlements";
import { EntitlementsEditor } from "./entitlements-editor";

export const dynamic = "force-dynamic";

export default async function EntitlementsPage() {
  const authClient = await createAuthServerClient();
  const {
    data: { user },
  } = await authClient.auth.getUser();
  if (!user) redirect("/login");

  const me = await getStaffForUser(user.id);
  if (!me || me.role !== "admin") redirect("/");

  const entitlements = await getRankEntitlements();

  return (
    <main className="flex-1 bg-brand-light py-10">
      <div className="mx-auto w-full max-w-4xl px-4">
        <header className="mb-6">
          <Link
            href="/admin"
            className="text-sm text-slate-500 hover:text-slate-800"
          >
            ← Back to Dashboard
          </Link>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">Leave Entitlements</h1>
          <p className="mt-1 text-sm text-slate-600">
            Annual leave days by rank. Change a figure here rather than asking for a code change.
          </p>
        </header>

        <div className="mb-6 rounded-lg border border-indigo-200 bg-brand-tint px-4 py-3 text-sm text-indigo-900">
          <p className="font-semibold">How this works</p>
          <p className="mt-1">
            Saving sets what a <span className="font-medium">newly added</span> staff member gets and
            what the staff form pre-fills when you pick a rank. It does not change anyone who already
            exists — use <span className="font-medium">Apply to existing</span> on a row to move those
            staff, after confirming how many are affected.
          </p>
          <p className="mt-1.5 text-xs text-indigo-800">
            An individual can still be given a different figure on their own staff record; applying a
            rank will overwrite it.
          </p>
        </div>

        <EntitlementsEditor entitlements={entitlements} />
      </div>
    </main>
  );
}
