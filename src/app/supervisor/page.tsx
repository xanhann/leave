import { redirect } from "next/navigation";
import { createAuthServerClient } from "@/lib/supabase/auth-server-client";
import { getStaffForUser, getApprovingAuthorities } from "@/lib/data/staff";
import { getPendingForSupervisor } from "@/lib/data/leave-requests";
import { SupervisorDashboard } from "./supervisor-dashboard";

export const dynamic = "force-dynamic";

export default async function SupervisorPage() {
  const authClient = await createAuthServerClient();
  const {
    data: { user },
  } = await authClient.auth.getUser();
  if (!user) redirect("/login");

  const staff = await getStaffForUser(user.id);
  if (!staff || staff.role !== "supervisor") redirect("/");

  const [requests, approvingAuthorities] = await Promise.all([
    getPendingForSupervisor(staff.id),
    getApprovingAuthorities(),
  ]);

  return (
    <main className="flex-1 bg-brand-light py-10">
      <div className="mx-auto w-full max-w-3xl px-4">
        <header className="mb-8">
          <h1 className="text-2xl font-bold text-slate-900">Supervisor Approval Queue</h1>
          <p className="mt-1 text-sm text-slate-600">
            {staff.name} · {staff.posting_branch}
          </p>
        </header>
        <SupervisorDashboard
          requests={requests}
          approvingAuthorities={approvingAuthorities}
          currentSupervisorId={staff.id}
        />
      </div>
    </main>
  );
}
