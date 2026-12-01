import { redirect } from "next/navigation";
import { createAuthServerClient } from "@/lib/supabase/auth-server-client";
import { getStaffForUser, getApprovingAuthorities } from "@/lib/data/staff";
import { getPendingForSupervisor } from "@/lib/data/leave-requests";
import { getSupervisorStats, getTeamStaffBalances, getSupervisorAllRequests } from "@/lib/data/supervisor";
import { SupervisorDashboard } from "./supervisor-dashboard";

export const dynamic = "force-dynamic";

export default async function SupervisorPage() {
  const authClient = await createAuthServerClient();
  const { data: { user } } = await authClient.auth.getUser();
  if (!user) redirect("/login");

  const staff = await getStaffForUser(user.id);
  if (!staff || staff.role !== "supervisor") redirect("/");

  const [requests, approvingAuthorities, stats, teamStaff, allRequests] = await Promise.all([
    getPendingForSupervisor(staff.id),
    getApprovingAuthorities(),
    getSupervisorStats(staff.id),
    getTeamStaffBalances(staff.id),
    getSupervisorAllRequests(staff.id),
  ]);

  return (
    <main className="flex-1 bg-brand-light py-10">
      <div className="mx-auto w-full max-w-5xl px-4">
        <header className="mb-8">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Supervisor Dashboard</h1>
          <p className="mt-1 text-sm text-slate-600">
            {staff.name} · {staff.posting_branch}
          </p>
        </header>
        <SupervisorDashboard
          requests={requests}
          allRequests={allRequests}
          approvingAuthorities={approvingAuthorities}
          currentSupervisorId={staff.id}
          supervisorName={staff.name}
          stats={stats}
          teamStaff={teamStaff}
        />
      </div>
    </main>
  );
}
