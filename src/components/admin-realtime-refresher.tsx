"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { getSupabaseBrowser } from "@/lib/supabase/browser-client";

export function AdminRealtimeRefresher() {
  const router = useRouter();
  useEffect(() => {
    const supabase = getSupabaseBrowser();
    const channel = supabase
      .channel("admin-dashboard")
      .on("postgres_changes", { event: "*", schema: "public", table: "leave_requests" }, () => {
        router.refresh();
      })
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [router]);
  return null;
}
