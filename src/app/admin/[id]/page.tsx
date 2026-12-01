import { redirect, notFound } from "next/navigation";
import { createAuthServerClient } from "@/lib/supabase/auth-server-client";
import { getStaffForUser, getAllStaffBasic } from "@/lib/data/staff";
import { getEntitlementMap } from "@/lib/data/entitlements";
import { updateStaff, resetStaffPassword } from "@/app/actions/admin";
import { StaffForm } from "@/app/admin/staff-form";
import { ResetPasswordSection } from "@/app/admin/reset-password-section";
import { createServerClient } from "@/lib/supabase/server-client";

export const dynamic = "force-dynamic";

export default async function EditStaffPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  const authClient = await createAuthServerClient();
  const { data: { user } } = await authClient.auth.getUser();
  if (!user) redirect("/login");

  const me = await getStaffForUser(user.id);
  if (!me || me.role !== "admin") redirect("/");

  const db = createServerClient();
  const { data: staffMember } = await db
    .from("staff")
    .select("id, name, rank, posting_branch, role, email, supervisor_id, approving_authority_id, annual_entitlement, basic_annual_pay, salary_range")
    .eq("id", id)
    .single();

  if (!staffMember) notFound();

  const [allStaff, entitlementByRank] = await Promise.all([
    getAllStaffBasic(),
    getEntitlementMap(),
  ]);

  return (
    <main className="flex-1 bg-brand-light py-10">
      <div className="mx-auto w-full max-w-3xl px-4">
        <header className="mb-8">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Edit Staff Member</h1>
          <p className="mt-1 text-sm text-slate-600">{staffMember.name}</p>
        </header>

        <div className="rounded-xl border border-slate-200/80 bg-white p-6 shadow-sm sm:p-8">
          <StaffForm
            allStaff={allStaff}
            entitlementByRank={entitlementByRank}
            initial={staffMember}
            action={updateStaff.bind(null, id)}
            submitLabel="Save Changes"
          />
          <ResetPasswordSection staffId={id} action={resetStaffPassword} />
        </div>
      </div>
    </main>
  );
}
