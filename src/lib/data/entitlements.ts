import "server-only";
import { createServerClient } from "@/lib/supabase/server-client";
import { DEFAULT_ANNUAL_ENTITLEMENT } from "@/lib/leave-calculations";
import { RANKS } from "@/lib/ranks";

export type RankEntitlement = {
  rank: string;
  days: number;
  /** How many staff currently hold this rank. */
  staffCount: number;
  /** How many of those are not already on `days` — i.e. what "Apply" would change. */
  outOfStepCount: number;
  /** True when the rank is not on the current ladder, e.g. a legacy imported value. */
  isLegacy: boolean;
  updatedAt: string | null;
  updatedBy: string | null;
};

/**
 * Every rank the admin screen should offer: the current ladder plus any rank
 * already present on a staff record. Ranks with no stored figure yet fall back
 * to the code default so the screen is never empty on a fresh database.
 */
export async function getRankEntitlements(): Promise<RankEntitlement[]> {
  const supabase = createServerClient();

  const [stored, staff] = await Promise.all([
    supabase.from("rank_entitlements").select("*"),
    supabase.from("staff").select("rank, annual_entitlement"),
  ]);

  const storedByRank = new Map((stored.data ?? []).map((r) => [r.rank, r]));

  const counts = new Map<string, { total: number; outOfStep: number }>();
  for (const s of staff.data ?? []) {
    if (!s.rank) continue;
    const entry = counts.get(s.rank) ?? { total: 0, outOfStep: 0 };
    entry.total++;
    counts.set(s.rank, entry);
  }

  // Union of the ladder, stored rows, and ranks actually in use.
  const allRanks = [
    ...RANKS,
    ...[...storedByRank.keys()].filter((r) => !(RANKS as readonly string[]).includes(r)),
    ...[...counts.keys()].filter(
      (r) => !(RANKS as readonly string[]).includes(r) && !storedByRank.has(r)
    ),
  ];

  const result = allRanks.map((rank) => {
    const row = storedByRank.get(rank);
    const days = row?.days ?? DEFAULT_ANNUAL_ENTITLEMENT;
    const outOfStep = (staff.data ?? []).filter(
      (s) => s.rank === rank && s.annual_entitlement !== days
    ).length;

    return {
      rank,
      days,
      staffCount: counts.get(rank)?.total ?? 0,
      outOfStepCount: outOfStep,
      isLegacy: !(RANKS as readonly string[]).includes(rank),
      updatedAt: row?.updated_at ?? null,
      updatedBy: row?.updated_by ?? null,
    };
  });

  // Ladder order first, then any legacy ranks alphabetically.
  return result.sort((a, b) => {
    if (a.isLegacy !== b.isLegacy) return a.isLegacy ? 1 : -1;
    if (a.isLegacy) return a.rank.localeCompare(b.rank);
    return (
      (RANKS as readonly string[]).indexOf(a.rank) -
      (RANKS as readonly string[]).indexOf(b.rank)
    );
  });
}

/** Entitlement figure for a rank, falling back to the code default. */
export async function getEntitlementForRank(rank: string): Promise<number> {
  const supabase = createServerClient();
  const { data } = await supabase
    .from("rank_entitlements")
    .select("days")
    .eq("rank", rank)
    .maybeSingle();
  return data?.days ?? DEFAULT_ANNUAL_ENTITLEMENT;
}

/** rank -> days, for pre-filling the staff form without a round-trip per change. */
export async function getEntitlementMap(): Promise<Record<string, number>> {
  const supabase = createServerClient();
  const { data } = await supabase.from("rank_entitlements").select("rank, days");
  return Object.fromEntries((data ?? []).map((r) => [r.rank, r.days]));
}
