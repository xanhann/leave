import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { periodsOverlap, calculateReturnDate } from "../src/lib/working-days.ts";

// Periods are half-open: [departure, return). The return date is the day the
// applicant is back at work, not a day of leave, so two requests may meet at a
// shared boundary without clashing.

describe("periodsOverlap", () => {
  test("identical periods clash", () => {
    assert.equal(periodsOverlap("2026-10-05", "2026-10-12", "2026-10-05", "2026-10-12"), true);
  });

  test("a period fully inside another clashes", () => {
    assert.equal(periodsOverlap("2026-10-06", "2026-10-08", "2026-10-05", "2026-10-12"), true);
  });

  test("a period fully containing another clashes", () => {
    assert.equal(periodsOverlap("2026-10-01", "2026-10-20", "2026-10-05", "2026-10-12"), true);
  });

  test("partial overlap at the front clashes", () => {
    assert.equal(periodsOverlap("2026-10-01", "2026-10-07", "2026-10-05", "2026-10-12"), true);
  });

  test("partial overlap at the back clashes", () => {
    assert.equal(periodsOverlap("2026-10-09", "2026-10-20", "2026-10-05", "2026-10-12"), true);
  });

  test("back-to-back does NOT clash — the day you return is a working day", () => {
    // First request ends by returning on the 12th; a second starting that same
    // day is legitimate, and rejecting it would be the classic off-by-one.
    assert.equal(periodsOverlap("2026-10-12", "2026-10-16", "2026-10-05", "2026-10-12"), false);
  });

  test("back-to-back in the other direction does not clash either", () => {
    assert.equal(periodsOverlap("2026-10-05", "2026-10-12", "2026-10-12", "2026-10-16"), false);
  });

  test("clearly separate periods do not clash", () => {
    assert.equal(periodsOverlap("2026-11-02", "2026-11-06", "2026-10-05", "2026-10-12"), false);
  });

  test("is symmetric — argument order cannot change the answer", () => {
    const pairs: [string, string, string, string][] = [
      ["2026-10-05", "2026-10-12", "2026-10-09", "2026-10-20"],
      ["2026-10-05", "2026-10-12", "2026-10-12", "2026-10-16"],
      ["2026-10-05", "2026-10-12", "2026-11-02", "2026-11-06"],
      ["2026-10-01", "2026-10-30", "2026-10-10", "2026-10-11"],
    ];
    for (const [aS, aE, bS, bE] of pairs) {
      assert.equal(
        periodsOverlap(aS, aE, bS, bE),
        periodsOverlap(bS, bE, aS, aE),
        `asymmetric for ${aS}..${aE} vs ${bS}..${bE}`
      );
    }
  });
});

describe("overlap against real calculated periods", () => {
  // Two consecutive weeks of leave, built the way the app builds them.
  const firstDeparture = "2026-10-05";
  const firstReturn = calculateReturnDate(firstDeparture, 5); // back on Mon 12th

  test("a second request starting on the return date is allowed", () => {
    const secondReturn = calculateReturnDate(firstReturn, 5);
    assert.equal(periodsOverlap(firstReturn, secondReturn, firstDeparture, firstReturn), false);
  });

  test("a second request starting one day earlier clashes", () => {
    // The 9th is the last day of the first period's leave.
    const overlapping = "2026-10-09";
    const overlappingReturn = calculateReturnDate(overlapping, 3);
    assert.equal(
      periodsOverlap(overlapping, overlappingReturn, firstDeparture, firstReturn),
      true
    );
  });

  test("a single day inside an existing period clashes", () => {
    const oneDay = "2026-10-07";
    assert.equal(
      periodsOverlap(oneDay, calculateReturnDate(oneDay, 1), firstDeparture, firstReturn),
      true
    );
  });
});
