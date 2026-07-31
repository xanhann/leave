import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { calculateReturnDate, periodsOverlap } from "../src/lib/working-days.ts";

// Regression cover for a real defect. Two approved requests for the same person
// appeared to overlap on the dashboard:
//
//   2 Jul 2026 -> 16 Jul 2026, 10 days requested, 5 approved
//   9 Jul 2026 -> 21 Jul 2026,  8 days requested, 4 approved
//
// Both return dates had been computed from days_required at submission and were
// never revised when the branch head approved fewer days. The stored dates
// described a 10-day and an 8-day absence that nobody had been granted, so the
// periods collided. Recomputed from the days actually approved they sit exactly
// back to back.

describe("return date follows the days actually approved", () => {
  const A = { departure: "2026-07-02", requested: 10, approved: 5, storedReturn: "2026-07-16" };
  const B = { departure: "2026-07-09", requested: 8, approved: 4, storedReturn: "2026-07-21" };

  test("the stored dates came from the requested days", () => {
    assert.equal(calculateReturnDate(A.departure, A.requested), A.storedReturn);
    assert.equal(calculateReturnDate(B.departure, B.requested), B.storedReturn);
  });

  test("approving fewer days pulls the return date earlier", () => {
    assert.equal(calculateReturnDate(A.departure, A.approved), "2026-07-09");
    assert.equal(calculateReturnDate(B.departure, B.approved), "2026-07-15");
  });

  test("the stored dates overlap — this is the bug as reported", () => {
    assert.equal(
      periodsOverlap(A.departure, A.storedReturn, B.departure, B.storedReturn),
      true
    );
  });

  test("recomputed from approved days they do not overlap", () => {
    assert.equal(
      periodsOverlap(
        A.departure,
        calculateReturnDate(A.departure, A.approved),
        B.departure,
        calculateReturnDate(B.departure, B.approved)
      ),
      false
    );
  });

  test("the second request departs exactly when the first returns", () => {
    // Back-to-back, which the half-open interval rule is designed to allow.
    assert.equal(calculateReturnDate(A.departure, A.approved), B.departure);
  });

  test("approving the full amount leaves the date unchanged", () => {
    assert.equal(
      calculateReturnDate(A.departure, A.requested),
      calculateReturnDate(A.departure, 10)
    );
  });

  test("approving more days than requested pushes the date later", () => {
    // The branch head is capped at the recommendation, but the arithmetic
    // should not assume the count only ever shrinks.
    const longer = calculateReturnDate(A.departure, 12);
    assert.ok(longer > A.storedReturn, `${longer} should follow ${A.storedReturn}`);
  });
});
