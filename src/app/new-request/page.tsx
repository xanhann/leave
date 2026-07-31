import { redirect } from "next/navigation";
import { LeaveRequestForm } from "@/components/leave-request-form";
import { createAuthServerClient } from "@/lib/supabase/auth-server-client";
import { getStaffForUser, getSupervisors } from "@/lib/data/staff";
import { getActiveLeavePeriods } from "@/lib/data/leave-requests";

export const dynamic = "force-dynamic";

export default async function NewRequestPage() {
  const authClient = await createAuthServerClient();
  const {
    data: { user },
  } = await authClient.auth.getUser();
  if (!user) redirect("/login");

  const staff = await getStaffForUser(user.id);
  if (staff?.role === "admin") redirect("/admin");
  if (staff?.role === "supervisor") redirect("/supervisor");
  if (staff?.role === "branch_head") redirect("/branch-head");

  const [supervisors, activePeriods] = await Promise.all([
    getSupervisors(),
    staff ? getActiveLeavePeriods(staff.id) : Promise.resolve([]),
  ]);

  return (
    <main className="flex-1 bg-brand-light py-10">
      <div className="mx-auto w-full max-w-3xl px-4">
        <header className="mb-8">
          <h1 className="text-2xl font-bold text-slate-900">New Leave Request</h1>
          <p className="mt-2 text-sm text-slate-600">
            Complete the form below. Fields marked with an asterisk (*) are required.
          </p>
        </header>
        <div className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          {!staff ? (
            <div className="rounded-md border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-800">
              Your account hasn&apos;t been linked to a staff record yet. Please contact your
              administrator.
            </div>
          ) : (
            <LeaveRequestForm
              staff={staff}
              supervisors={supervisors}
              activePeriods={activePeriods}
            />
          )}
        </div>
      </div>
    </main>
  );
}
