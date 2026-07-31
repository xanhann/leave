"use server";

import { createServerClient } from "@/lib/supabase/server-client";
import { createAuthServerClient } from "@/lib/supabase/auth-server-client";

export type EntitlementResult =
  | { success: true; affected: number }
  | { success: false; error: string };

const MAX_DAYS = 366;

async function requireAdmin() {
  const authClient = await createAuthServerClient();
  const {
    data: { user },
  } = await authClient.auth.getUser();
  if (!user) return null;
  const db = createServerClient();
  const { data } = await db
    .from("staff")
    .select("id, name, role")
    .eq("auth_user_id", user.id)
    .single();
  return data?.role === "admin" ? data : null;
}

function validDays(value: unknown): number | null {
  const n = Math.trunc(Number(value));
  if (!Number.isFinite(n) || n < 0 || n > MAX_DAYS) return null;
  return n;
}

/**
 * Saves the entitlement figure for each rank. This is a template only — it
 * governs newly created staff and the staff form's pre-fill, and deliberately
 * leaves existing staff untouched. Use applyRankEntitlement to move people.
 */
export async function saveRankEntitlements(
  entries: { rank: string; days: number }[]
): Promise<EntitlementResult> {
  const admin = await requireAdmin();
  if (!admin) return { success: false, error: "Not authorised." };

  if (entries.length === 0) return { success: true, affected: 0 };

  const rows = [];
  for (const entry of entries) {
    const rank = entry.rank.trim();
    if (!rank) return { success: false, error: "A rank name cannot be blank." };
    const days = validDays(entry.days);
    if (days === null) {
      return {
        success: false,
        error: `"${rank}" must be a whole number of days between 0 and ${MAX_DAYS}.`,
      };
    }
    rows.push({ rank, days, updated_at: new Date().toISOString(), updated_by: admin.name });
  }

  const db = createServerClient();
  const { error } = await db.from("rank_entitlements").upsert(rows, { onConflict: "rank" });
  if (error) return { success: false, error: error.message };

  return { success: true, affected: rows.length };
}

/**
 * Sets annual_entitlement on every staff member holding `rank`. Overwrites any
 * bespoke figure, which is why the UI confirms the count first. Returns how many
 * rows actually changed.
 */
export async function applyRankEntitlement(rank: string): Promise<EntitlementResult> {
  const admin = await requireAdmin();
  if (!admin) return { success: false, error: "Not authorised." };

  const db = createServerClient();

  const { data: policy } = await db
    .from("rank_entitlements")
    .select("days")
    .eq("rank", rank)
    .maybeSingle();
  if (!policy) {
    return { success: false, error: "Save the figure for this rank before applying it." };
  }

  // Restricting to rows that differ keeps the returned count honest and avoids
  // rewriting rows that are already correct.
  const { data, error } = await db
    .from("staff")
    .update({ annual_entitlement: policy.days })
    .eq("rank", rank)
    .neq("annual_entitlement", policy.days)
    .select("id");

  if (error) return { success: false, error: error.message };
  return { success: true, affected: data?.length ?? 0 };
}
