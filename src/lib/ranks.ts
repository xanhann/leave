// The Audit Service rank ladder, ordered from most junior to most senior.
//
// Single source of truth: the admin staff form, the Excel import validator, the
// import template's dropdown, and the rank_entitlements table all read from
// here. Adding a rank here is enough — the entitlements screen creates a row for
// any rank it does not yet know about.
export const RANKS = [
  "Assistant Auditor",
  "Auditor",
  "Senior Auditor",
  "Principal Auditor",
  "Assistant Director",
  "Director",
  "AAG",
  "DAG",
] as const;

export type Rank = (typeof RANKS)[number];

export function isKnownRank(value: string): value is Rank {
  return (RANKS as readonly string[]).includes(value);
}
