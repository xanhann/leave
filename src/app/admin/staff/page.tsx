import { redirect } from "next/navigation";
import Link from "next/link";
import { createAuthServerClient } from "@/lib/supabase/auth-server-client";
import { getStaffForUser, getStaffWithOfficials } from "@/lib/data/staff";
import { getEntitlementMap } from "@/lib/data/entitlements";
import type { StaffRole } from "@/types/database";
import { DeleteStaffButton } from "../delete-staff-button";
import { StaffImportActions } from "../staff-import-actions";

export const dynamic = "force-dynamic";

const roleLabel: Record<StaffRole, string> = {
  staff: "Staff",
  supervisor: "Supervisor",
  branch_head: "Branch Head",
  admin: "Admin",
  scribe: "Scribe",
};

const roleBadge: Record<StaffRole, string> = {
  staff: "bg-slate-100 text-slate-700",
  supervisor: "bg-blue-100 text-blue-800",
  branch_head: "bg-purple-100 text-purple-800",
  admin: "bg-amber-100 text-amber-800",
  scribe: "bg-purple-100 text-purple-700",
};

export default async function StaffDirectoryPage() {
  const authClient = await createAuthServerClient();
  const { data: { user } } = await authClient.auth.getUser();
  if (!user) redirect("/login");

  const me = await getStaffForUser(user.id);
  if (!me || me.role !== "admin") redirect("/");

  const [staff, entitlementByRank] = await Promise.all([
    getStaffWithOfficials(),
    getEntitlementMap(),
  ]);

  return (
    <main className="flex-1 bg-brand-light py-10">
      <div className="mx-auto w-full max-w-5xl px-4">
        <header className="mb-8 flex items-center justify-between gap-4 flex-wrap">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Staff Directory</h1>
            <p className="mt-1 text-sm text-slate-600">
              {staff.length} staff record{staff.length === 1 ? "" : "s"}
            </p>
          </div>
          <div className="flex items-center gap-3 flex-wrap">
            <StaffImportActions entitlementByRank={entitlementByRank} />
            <Link
              href="/admin/new"
              className="rounded-lg bg-brand-primary shadow-sm shadow-indigo-500/25 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-primary-hover"
            >
              + Add Staff Member
            </Link>
          </div>
        </header>

        <div className="overflow-x-auto rounded-xl border border-slate-200/80 bg-white shadow-sm">
          <table className="w-full min-w-[860px] text-sm">
            <thead className="border-b border-slate-200 bg-brand-light">
              <tr>
                {["Name", "Role", "Rank", "Posting/Branch", "Email", "Supervisor", "Entitlement", ""].map((h) => (
                  <th
                    key={h}
                    className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500"
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {staff.map((s) => (
                <tr key={s.id} className="transition-colors hover:bg-brand-tint/60">
                  <td className="px-4 py-3 font-medium text-slate-900">{s.name}</td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${roleBadge[s.role]}`}
                    >
                      {roleLabel[s.role]}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-slate-600">{s.rank}</td>
                  <td className="px-4 py-3 text-slate-600">{s.posting_branch}</td>
                  <td className="px-4 py-3 text-slate-500">{s.email ?? "—"}</td>
                  <td className="px-4 py-3 text-slate-500">{s.supervisorName ?? "—"}</td>
                  <td className="px-4 py-3 text-center text-slate-500">{s.annual_entitlement}</td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    <Link
                      href={`/admin/${s.id}`}
                      className="text-sm font-medium text-slate-600 hover:text-slate-900 underline"
                    >
                      Edit
                    </Link>
                    {s.role !== "admin" && (
                      <DeleteStaffButton
                        staffId={s.id}
                        staffName={s.name}
                        adminEmail={user.email!}
                      />
                    )}
                  </td>
                </tr>
              ))}
              {staff.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-sm text-slate-500">
                    No staff records yet.{" "}
                    <Link href="/admin/new" className="font-medium underline">
                      Add the first one.
                    </Link>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </main>
  );
}
