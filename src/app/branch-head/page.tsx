import { redirect } from "next/navigation";
import { createAuthServerClient } from "@/lib/supabase/auth-server-client";
import { getStaffForUser } from "@/lib/data/staff";
import { getPendingForBranchHead } from "@/lib/data/leave-requests";
import { getBranchHeadStats, getOrgStaffBalances, getBranchHeadAllRequests } from "@/lib/data/branch-head";
import { BranchHeadDashboard } from "./branch-head-dashboard";

export const dynamic = "force-dynamic";

export default async function BranchHeadPage() {
  const authClient = await createAuthServerClient();
  const { data: { user } } = await authClient.auth.getUser();
  if (!user) redirect("/login");

  const staff = await getStaffForUser(user.id);
  if (!staff || staff.role !== "branch_head") redirect("/");

  const [requests, stats, orgStaff, allRequests] = await Promise.all([
    getPendingForBranchHead(staff.id),
    getBranchHeadStats(staff.id),
    getOrgStaffBalances(),
    getBranchHeadAllRequests(staff.id),
  ]);

  return (
    <main className="flex-1 bg-brand-light py-10">
      <div className="mx-auto w-full max-w-5xl px-4">
        <header className="mb-8">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Branch Head Dashboard</h1>
          <p className="mt-1 text-sm text-slate-600">
            {staff.name} · {staff.posting_branch}
          </p>
        </header>
        <BranchHeadDashboard
          requests={requests}
          allRequests={allRequests}
          stats={stats}
          orgStaff={orgStaff}
          branchHeadName={staff.name}
          branchHeadId={staff.id}
        />
      </div>
    </main>
  );
}
