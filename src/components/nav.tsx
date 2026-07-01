import Link from "next/link";
import type { User } from "@supabase/supabase-js";
import type { StaffRole } from "@/types/database";
import { SignOutButton } from "@/components/sign-out-button";

interface NavProps {
  user: User;
  role: StaffRole | null;
}

export function Nav({ user, role }: NavProps) {
  return (
    <header className="no-print border-b border-slate-200 bg-white">
      <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-4 px-4 py-3">
        <span className="text-sm font-semibold text-slate-900">Audit Service</span>

        <nav className="flex items-center gap-5 text-sm">
          {role === "admin" ? (
            <Link href="/admin" className="text-slate-600 hover:text-slate-900">Staff Directory</Link>
          ) : role === "supervisor" ? (
            <Link href="/supervisor" className="text-slate-600 hover:text-slate-900">Approval Queue</Link>
          ) : role === "branch_head" ? (
            <Link href="/branch-head" className="text-slate-600 hover:text-slate-900">Approval Queue</Link>
          ) : (
            <>
              <Link href="/" className="text-slate-600 hover:text-slate-900">New Request</Link>
              <Link href="/my-requests" className="text-slate-600 hover:text-slate-900">My Requests</Link>
            </>
          )}
          <span className="text-slate-300">|</span>
          <span className="text-slate-700">{user.email}</span>
          <SignOutButton />
        </nav>
      </div>
    </header>
  );
}
