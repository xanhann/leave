import { redirect } from "next/navigation";
import { createAuthServerClient } from "@/lib/supabase/auth-server-client";
import { getStaffForUser, getAllStaffBasic } from "@/lib/data/staff";
import { getEntitlementMap } from "@/lib/data/entitlements";
import { createStaff } from "@/app/actions/admin";
import { StaffForm } from "@/app/admin/staff-form";

export const dynamic = "force-dynamic";

export default async function NewStaffPage() {
  const authClient = await createAuthServerClient();
  const { data: { user } } = await authClient.auth.getUser();
  if (!user) redirect("/login");

  const me = await getStaffForUser(user.id);
  if (!me || me.role !== "admin") redirect("/");

  const [allStaff, entitlementByRank] = await Promise.all([
    getAllStaffBasic(),
    getEntitlementMap(),
  ]);

  return (
    <main className="flex-1 bg-brand-light py-10">
      <div className="mx-auto w-full max-w-3xl px-4">
        <header className="mb-8">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Add Staff Member</h1>
          <p className="mt-1 text-sm text-slate-600">
            Creates a staff record and a login account. Share the temporary password with the staff member — they will be prompted to set a permanent one on first sign-in.
          </p>
        </header>

        <div className="rounded-xl border border-slate-200/80 bg-white p-6 shadow-sm sm:p-8">
          <StaffForm allStaff={allStaff} entitlementByRank={entitlementByRank} action={createStaff} submitLabel="Add Staff Member" showPasswordField />
        </div>
      </div>
    </main>
  );
}
