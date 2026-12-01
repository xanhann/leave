"use client";

import { useRouter } from "next/navigation";
import { getSupabaseBrowser } from "@/lib/supabase/browser-client";

export function SignOutButton({ className }: { className?: string }) {
  const router = useRouter();

  async function handleSignOut() {
    const supabase = getSupabaseBrowser();
    await supabase.auth.signOut();
    router.push("/login");
    router.refresh();
  }

  return (
    <button
      type="button"
      onClick={handleSignOut}
      className={
        className ??
        "rounded-lg border border-white/15 px-3 py-1.5 text-sm font-medium text-indigo-100 transition-colors hover:border-white/30 hover:bg-white/10 hover:text-white"
      }
    >
      Sign out
    </button>
  );
}
