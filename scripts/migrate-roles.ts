/**
 * One-time migration: set each staff member's role based on their rank.
 *
 * Mapping:
 *   Director                                          → supervisor
 *   AAG | DAG                                         → branch_head
 *   Assistant Auditor | Auditor | Senior Auditor |
 *   Principal Auditor | Assistant Director            → staff
 *   (admin rows are never touched)
 *
 * Run:
 *   npx tsx --env-file=.env.local scripts/migrate-roles.ts
 */

import { createClient } from "@supabase/supabase-js";

// ─── env ─────────────────────────────────────────────────────────────────────

const SUPABASE_URL =
  process.env.NEXT_PUBLIC_SUPABASE_URL ?? process.env.SUPABASE_URL ?? "";
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";

if (!SUPABASE_URL || !SERVICE_ROLE_KEY) {
  console.error(
    "\n❌  Missing environment variables.\n" +
      "    Make sure NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are set.\n" +
      "    Run with: npx tsx --env-file=.env.local scripts/migrate-roles.ts\n"
  );
  process.exit(1);
}

// ─── types ───────────────────────────────────────────────────────────────────

type StaffRole = "staff" | "supervisor" | "branch_head" | "admin";

interface StaffRecord {
  id: string;
  name: string;
  rank: string;
  role: StaffRole;
}

// ─── mapping ─────────────────────────────────────────────────────────────────

function rankToRole(rank: string): StaffRole {
  if (rank === "Director") return "supervisor";
  if (rank === "AAG" || rank === "DAG") return "branch_head";
  return "staff";
}

// ─── helpers ─────────────────────────────────────────────────────────────────

const pad = (s: string, n: number) => s.padEnd(n).slice(0, n);

// ─── main ────────────────────────────────────────────────────────────────────

async function main() {
  const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
    auth: { persistSession: false },
  });

  console.log("\n📋  Fetching staff records…\n");

  const { data: staff, error } = await supabase
    .from("staff")
    .select("id, name, rank, role")
    .order("name");

  if (error) {
    console.error("❌  Failed to fetch staff:", error.message);
    process.exit(1);
  }

  if (!staff || staff.length === 0) {
    console.log("No staff records found. Nothing to do.\n");
    return;
  }

  // ── plan ───────────────────────────────────────────────────────────────────

  console.log(
    `${pad("Name", 30)} ${pad("Rank", 22)} ${pad("Current Role", 16)} Action`
  );
  console.log("─".repeat(90));

  type PendingUpdate = {
    id: string;
    name: string;
    rank: string;
    currentRole: string;
    newRole: StaffRole;
  };

  const toUpdate: PendingUpdate[] = [];
  let alreadyCorrect = 0;
  let skippedAdmin = 0;

  for (const member of staff as StaffRecord[]) {
    if (member.role === "admin") {
      console.log(
        `${pad(member.name, 30)} ${pad(member.rank, 22)} ${pad("admin", 16)} ← skip (admin)`
      );
      skippedAdmin++;
      continue;
    }

    const expectedRole = rankToRole(member.rank);

    if (member.role === expectedRole) {
      console.log(
        `${pad(member.name, 30)} ${pad(member.rank, 22)} ${pad(member.role, 16)} ✓ already correct`
      );
      alreadyCorrect++;
    } else {
      console.log(
        `${pad(member.name, 30)} ${pad(member.rank, 22)} ${pad(member.role, 16)} → ${expectedRole}`
      );
      toUpdate.push({
        id: member.id,
        name: member.name,
        rank: member.rank,
        currentRole: member.role,
        newRole: expectedRole,
      });
    }
  }

  // ── pre-flight summary ─────────────────────────────────────────────────────

  console.log("\n" + "─".repeat(90));
  console.log(`  Total staff rows : ${staff.length}`);
  console.log(`  Skipped (admin)  : ${skippedAdmin}`);
  console.log(`  Already correct  : ${alreadyCorrect}`);
  console.log(`  Will be updated  : ${toUpdate.length}`);
  console.log("─".repeat(90));

  if (toUpdate.length === 0) {
    console.log("\n✅  All roles are already correct. Nothing to update.\n");
    return;
  }

  // ── apply updates ──────────────────────────────────────────────────────────

  console.log("\n🔄  Applying updates…\n");

  let updated = 0;
  let failed = 0;

  for (const member of toUpdate) {
    const { error: updateError } = await supabase
      .from("staff")
      .update({ role: member.newRole })
      .eq("id", member.id);

    if (updateError) {
      console.error(`  ❌  ${member.name}: ${updateError.message}`);
      failed++;
    } else {
      console.log(
        `  ✅  ${member.name}: ${member.currentRole} → ${member.newRole}`
      );
      updated++;
    }
  }

  // ── final summary ──────────────────────────────────────────────────────────

  console.log("\n" + "─".repeat(90));
  console.log(`  Updated : ${updated}`);
  if (failed > 0) {
    console.log(`  Failed  : ${failed}`);
    console.log("\n⚠️   Some updates failed. Re-run the script to retry them.");
  } else {
    console.log("\n✅  Migration complete.\n");
  }
}

main().catch((err) => {
  console.error("\nUnexpected error:", err);
  process.exit(1);
});
