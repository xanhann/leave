"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useState } from "react";
import type { StaffRole } from "@/types/database";
import { SignOutButton } from "@/components/sign-out-button";
import { Logo } from "@/components/logo";

interface NavProps {
  email: string | null;
  role: StaffRole | null;
}

type NavLink = { href: string; label: string };

const LINKS: Record<StaffRole | "default", NavLink[]> = {
  admin: [
    { href: "/admin", label: "Dashboard" },
    { href: "/admin/staff", label: "Staff Directory" },
    { href: "/admin/entitlements", label: "Entitlements" },
  ],
  supervisor: [
    { href: "/supervisor", label: "Approval Queue" },
    { href: "/new-request", label: "New Request" },
  ],
  branch_head: [
    { href: "/branch-head", label: "Approval Queue" },
    { href: "/new-request", label: "New Request" },
  ],
  scribe: [
    { href: "/scribe", label: "My Requests" },
    { href: "/scribe?tab=manual", label: "Manual Entry" },
    { href: "/new-request", label: "New Request" },
  ],
  staff: [
    { href: "/", label: "Dashboard" },
    { href: "/new-request", label: "New Request" },
    { href: "/my-requests", label: "My Requests" },
  ],
  default: [
    { href: "/", label: "Dashboard" },
    { href: "/new-request", label: "New Request" },
    { href: "/my-requests", label: "My Requests" },
  ],
};

const ROLE_LABEL: Record<StaffRole, string> = {
  admin: "Administrator",
  supervisor: "Supervisor",
  branch_head: "Branch Head",
  scribe: "Scribe",
  staff: "Staff",
};

function initials(email: string | null): string {
  if (!email) return "?";
  const name = email.split("@")[0].replace(/[^a-zA-Z]+/g, " ").trim();
  const parts = name.split(" ").filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts[1]?.[0] ?? "")).toUpperCase() || email[0].toUpperCase();
}

export function Nav({ email, role }: NavProps) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [open, setOpen] = useState(false);
  const links = LINKS[role ?? "default"] ?? LINKS.default;

  // The active link is the most specific one matching the current page: the
  // longest matching path wins (/admin/staff over /admin), and a link whose
  // query string also matches wins over the bare path (the scribe's
  // Manual Entry tab over /scribe).
  const activeHref = (() => {
    let best: string | null = null;
    let bestScore = -1;
    for (const { href } of links) {
      const [path, query] = href.split("?");
      let score = -1;
      if (query) {
        const [key, value] = query.split("=");
        if (pathname === path && searchParams.get(key) === value) score = 1000 + path.length;
      } else if (pathname === path || (path !== "/" && pathname.startsWith(`${path}/`))) {
        score = path.length;
      }
      if (score > bestScore) {
        best = href;
        bestScore = score;
      }
    }
    return best;
  })();
  const isActive = (href: string) => href === activeHref;

  return (
    <header className="no-print sticky top-0 z-40 border-b border-white/10 bg-gradient-to-r from-brand-ink via-brand-ink to-brand-ink-2 shadow-lg shadow-indigo-950/20">
      <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-4 py-3">
        <Link href="/" className="shrink-0 rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300">
          <Logo variant="compact" iconSize={34} />
        </Link>

        {/* Desktop links */}
        <nav className="hidden items-center gap-1 md:flex" aria-label="Main">
          {links.map((l) => {
            const active = isActive(l.href);
            return (
              <Link
                key={l.href}
                href={l.href}
                aria-current={active ? "page" : undefined}
                className={`relative rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                  active ? "bg-white/10 text-white" : "text-indigo-200 hover:bg-white/5 hover:text-white"
                }`}
              >
                {l.label}
                {active && (
                  <span className="absolute inset-x-3 -bottom-[13px] h-0.5 rounded-full bg-cyan-400" />
                )}
              </Link>
            );
          })}
        </nav>

        {/* Desktop user chip */}
        <div className="hidden items-center gap-3 md:flex">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-cyan-400 to-indigo-500 text-xs font-semibold text-white ring-2 ring-white/20">
              {initials(email)}
            </span>
            <div className="hidden flex-col leading-tight lg:flex">
              <span className="max-w-[180px] truncate text-xs font-medium text-white">{email}</span>
              {role && <span className="text-[11px] text-indigo-300">{ROLE_LABEL[role]}</span>}
            </div>
          </div>
          <SignOutButton />
        </div>

        {/* Mobile menu button */}
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          aria-label={open ? "Close menu" : "Open menu"}
          className="rounded-lg p-2 text-indigo-100 hover:bg-white/10 md:hidden"
        >
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            {open ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
          </svg>
        </button>
      </div>

      {/* Mobile panel */}
      {open && (
        <div className="border-t border-white/10 px-4 pb-4 pt-2 md:hidden">
          <nav className="flex flex-col gap-1" aria-label="Main">
            {links.map((l) => {
              const active = isActive(l.href);
              return (
                <Link
                  key={l.href}
                  href={l.href}
                  onClick={() => setOpen(false)}
                  aria-current={active ? "page" : undefined}
                  className={`rounded-lg px-3 py-2.5 text-sm font-medium ${
                    active ? "bg-white/10 text-white" : "text-indigo-200 hover:bg-white/5 hover:text-white"
                  }`}
                >
                  {l.label}
                </Link>
              );
            })}
          </nav>
          <div className="mt-3 flex items-center justify-between border-t border-white/10 pt-3">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-cyan-400 to-indigo-500 text-xs font-semibold text-white">
                {initials(email)}
              </span>
              <div className="flex flex-col leading-tight">
                <span className="text-xs font-medium text-white">{email}</span>
                {role && <span className="text-[11px] text-indigo-300">{ROLE_LABEL[role]}</span>}
              </div>
            </div>
            <SignOutButton />
          </div>
        </div>
      )}
    </header>
  );
}
