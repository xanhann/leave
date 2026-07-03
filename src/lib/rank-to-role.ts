import type { StaffRole } from "@/types/database";

export function rankToRole(rank: string): StaffRole {
  if (rank === "Director") return "supervisor";
  if (rank === "AAG" || rank === "DAG") return "branch_head";
  return "staff";
}
