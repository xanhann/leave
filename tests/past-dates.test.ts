import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { todayISO, isWorkingDay } from "../src/lib/working-days.ts";

// The staff-facing form rejects a departure date earlier than today. The rule is
// a plain string comparison, which is only safe because ISO dates sort
// lexicographically — these tests pin that down along with the boundary, since
// "today" must remain acceptable for someone applying on the morning they leave.
const isPast = (date: string) => date < todayISO();

describe("todayISO", () => {
  test("is a zero-padded ISO date", () => {
    assert.match(todayISO(), /^\d{4}-\d{2}-\d{2}$/);
  });

  test("agrees with the local calendar date", () => {
    const now = new Date();
    const expected = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(
      now.getDate()
    ).padStart(2, "0")}`;
    assert.equal(todayISO(), expected);
  });
});

describe("past-departure rule", () => {
  test("today is not in the past — applying on the day you leave is allowed", () => {
    assert.equal(isPast(todayISO()), false);
  });

  test("yesterday is rejected", () => {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    const yesterday = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
      d.getDate()
    ).padStart(2, "0")}`;
    assert.equal(isPast(yesterday), true);
  });

  test("tomorrow is accepted", () => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    const tomorrow = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
      d.getDate()
    ).padStart(2, "0")}`;
    assert.equal(isPast(tomorrow), false);
  });

  test("string comparison orders ISO dates correctly across month and year ends", () => {
    assert.ok("2025-12-31" < "2026-01-01");
    assert.ok("2026-01-09" < "2026-01-10");
    assert.ok("2026-09-30" < "2026-10-01");
    assert.ok(!("2026-10-01" < "2026-09-30"));
  });

  test("the past check is independent of the working-day check", () => {
    // A past date can still be a working day, so the two rules must be separate
    // or a past Monday would slip through the weekend/holiday test.
    assert.equal(isWorkingDay("2020-10-05"), true); // a Monday, long gone
    assert.equal(isPast("2020-10-05"), true);
  });
});
