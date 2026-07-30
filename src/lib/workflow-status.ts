import type { ApprovalStatus, WorkflowStatus } from "@/types/database";

/**
 * Collapses the two per-stage approval statuses into the request's overall
 * workflow status. Used when a scribe transcribes a paper form that may already
 * carry one or both signatures.
 *
 * A rejection at either stage is terminal. Otherwise the request sits at the
 * earliest stage that has not yet decided.
 */
export function deriveWorkflowStatus(
  supervisor: ApprovalStatus,
  branchHead: ApprovalStatus
): WorkflowStatus {
  if (supervisor === "rejected") return "rejected";
  if (supervisor === "pending") return "pending_supervisor";
  // Supervisor has recommended — the outcome now rests with the branch head.
  if (branchHead === "approved") return "approved";
  if (branchHead === "rejected") return "rejected";
  return "pending_branch_head";
}
