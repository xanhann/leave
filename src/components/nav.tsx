import Link from "next/link";
import type { User } from "@supabase/supabase-js";
import type { StaffRole } from "@/types/database";
import { SignOutButton } from "@/components/sign-out-button";
import { Logo } from "@/components/logo";

interface NavProps {
  user: User;
  role: StaffRole | null;
}

export function Nav({ user, role }: NavProps) {
  return (
    <header className="no-print bg-brand-dark shadow-md">
      <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-4 px-4 py-3">
        <Link href="/">
          <Logo variant="compact" iconSize={36} />
        </Link>

        <nav className="flex items-center gap-5 text-sm">
          {role === "admin" ? (
            <>
              <Link href="/admin" className="text-green-200 hover:text-white transition-colors">
                Dashboard
              </Link>
              <Link href="/admin/staff" className="text-green-200 hover:text-white transition-colors">
                Staff Directory
              </Link>
              <Link href="/admin/entitlements" className="text-green-200 hover:text-white transition-colors">
                Entitlements
              </Link>
            </>
          ) : role === "supervisor" ? (
            <>
              <Link href="/supervisor" className="text-green-200 hover:text-white transition-colors">
                Approval Queue
              </Link>
              <Link href="/new-request" className="text-green-200 hover:text-white transition-colors">
                New Request
              </Link>
            </>
          ) : role === "branch_head" ? (
            <>
              <Link href="/branch-head" className="text-green-200 hover:text-white transition-colors">
                Approval Queue
              </Link>
              <Link href="/new-request" className="text-green-200 hover:text-white transition-colors">
                New Request
              </Link>
            </>
          ) : role === "scribe" ? (
            <>
              <Link href="/scribe" className="text-green-200 hover:text-white transition-colors">
                My Requests
              </Link>
              <Link href="/scribe?tab=manual" className="text-green-200 hover:text-white transition-colors">
                Manual Entry
              </Link>
              <Link href="/new-request" className="text-green-200 hover:text-white transition-colors">
                New Request
              </Link>
            </>
          ) : (
            <>
              <Link href="/" className="text-green-200 hover:text-white transition-colors">
                Dashboard
              </Link>
              <Link href="/new-request" className="text-green-200 hover:text-white transition-colors">
                New Request
              </Link>
              <Link href="/my-requests" className="text-green-200 hover:text-white transition-colors">
                My Requests
              </Link>
            </>
          )}
          <span className="text-green-800">|</span>
          <span className="text-green-300/80 text-xs">{user.email}</span>
          <SignOutButton />
        </nav>
      </div>
    </header>
  );
}
