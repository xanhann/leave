import { redirect } from "next/navigation";
import { createAuthServerClient } from "@/lib/supabase/auth-server-client";
import { getStaffForUser, getAllStaffBasic, getSupervisors, getApprovingAuthorities } from "@/lib/data/staff";
import { getLeaveRequestsForStaff } from "@/lib/data/leave-requests";
import { ScribeDashboard } from "./scribe-dashboard";

export const dynamic = "force-dynamic";

export default async function ScribePage() {
  const authClient = await createAuthServerClient();
  const { data: { user } } = await authClient.auth.getUser();
  if (!user) redirect("/login");

  const me = await getStaffForUser(user.id);
  if (!me || me.role !== "scribe") redirect("/");

  const [myRequests, allStaff, supervisors, approvingAuthorities] = await Promise.all([
    getLeaveRequestsForStaff(me.id),
    getAllStaffBasic(),
    getSupervisors(),
    getApprovingAuthorities(),
  ]);

  return (
    <main className="flex-1 bg-brand-light py-10">
      <div className="mx-auto w-full max-w-5xl px-4">
        <header className="mb-8">
          <h1 className="text-2xl font-bold text-slate-900">Scribe Dashboard</h1>
          <p className="mt-1 text-sm text-slate-600">{me.name} · {me.rank}</p>
        </header>
        <ScribeDashboard
          myRequests={myRequests}
          allStaff={allStaff}
          supervisors={supervisors}
          approvingAuthorities={approvingAuthorities}
          myStaffId={me.id}
        />
      </div>
    </main>
  );
}
