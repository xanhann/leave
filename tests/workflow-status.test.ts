import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { deriveWorkflowStatus } from "../src/lib/workflow-status.ts";

describe("deriveWorkflowStatus", () => {
  test("waits on the supervisor before anything else", () => {
    assert.equal(deriveWorkflowStatus("pending", "pending"), "pending_supervisor");
  });

  test("a supervisor rejection is terminal", () => {
    assert.equal(deriveWorkflowStatus("rejected", "pending"), "rejected");
  });

  test("a supervisor rejection outranks a branch-head approval", () => {
    // Shouldn't occur on a real form, but a transcribed paper form could say it.
    assert.equal(deriveWorkflowStatus("rejected", "approved"), "rejected");
  });

  test("moves to the branch head once recommended", () => {
    assert.equal(deriveWorkflowStatus("approved", "pending"), "pending_branch_head");
  });

  test("is approved only when both stages approve", () => {
    assert.equal(deriveWorkflowStatus("approved", "approved"), "approved");
  });

  test("a branch-head rejection is terminal", () => {
    assert.equal(deriveWorkflowStatus("approved", "rejected"), "rejected");
  });

  test("the branch head is ignored while the supervisor is still pending", () => {
    assert.equal(deriveWorkflowStatus("pending", "approved"), "pending_supervisor");
    assert.equal(deriveWorkflowStatus("pending", "rejected"), "pending_supervisor");
  });
});
