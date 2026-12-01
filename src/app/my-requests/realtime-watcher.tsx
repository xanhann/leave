"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { getSupabaseBrowser } from "@/lib/supabase/browser-client";

export function MyRequestsRealtimeWatcher({ staffId }: { staffId: string }) {
  const router = useRouter();
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    const supabase = getSupabaseBrowser();
    const channel = supabase
      .channel("my-requests")
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "leave_requests", filter: `staff_id=eq.${staffId}` },
        () => {
          router.refresh();
          setToast("Your request status was updated.");
          setTimeout(() => setToast(null), 4500);
        }
      )
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [staffId, router]);

  if (!toast) return null;
  return (
    <div className="fixed bottom-6 right-6 z-50 rounded-lg border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800 shadow-lg">
      {toast}
    </div>
  );
}
