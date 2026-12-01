import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { leaveDaysByYear } from "../src/lib/working-days.ts";
import {
  chargeableDays,
  daysChargedInYear,
  findBalanceShortfall,
  describeShortfall,
  yearOf,
} from "../src/lib/leave-balance.ts";

// Calendar used below: Mon 28 – Thu 31 Dec 2026 are working days; Fri 1 Jan
// 2027 is New Year's Day; Mon 4 – Wed 6 Jan are working days; Thu 7 Jan is
// Constitution Day.

describe("leaveDaysByYear", () => {
  test("leave inside one year is charged entirely to it", () => {
    assert.deepEqual([...leaveDaysByYear("2026-10-05", 5)], [[2026, 5]]);
  });

  test("leave over 31 December is split at the year end", () => {
    // 28, 29, 30, 31 Dec, then 4 and 5 Jan (1 Jan is a holiday).
    assert.deepEqual([...leaveDaysByYear("2026-12-28", 6)], [[2026, 4], [2027, 2]]);
  });

  test("holidays in the new year are skipped, not charged", () => {
    // 28–31 Dec, then 4, 5, 6, 8 Jan — 7 Jan is Constitution Day.
    assert.deepEqual([...leaveDaysByYear("2026-12-28", 8)], [[2026, 4], [2027, 4]]);
  });

  test("agrees with the total number of days requested", () => {
    for (const days of [1, 3, 10, 28]) {
      const total = [...leaveDaysByYear("2026-12-14", days).values()].reduce((a, b) => a + b, 0);
      assert.equal(total, days);
    }
  });
});

describe("chargeableDays", () => {
  test("approved leave uses the days granted", () => {
    assert.equal(chargeableDays({ status: "approved", date_departure: "2026-10-05", days_required: 10, days_approved: 7 }), 7);
  });
  test("pending leave uses the recommendation once given", () => {
    assert.equal(chargeableDays({ status: "pending_branch_head", date_departure: "2026-10-05", days_required: 10, recommendation_days: 8 }), 8);
    assert.equal(chargeableDays({ status: "pending_supervisor", date_departure: "2026-10-05", days_required: 10 }), 10);
  });
});

describe("daysChargedInYear — the 31 December reset", () => {
  const rows = [
    { status: "approved", date_departure: "2026-03-02", days_required: 10, days_approved: 10 },
    { status: "approved", date_departure: "2026-12-28", days_required: 6, days_approved: 6 },
  ];

  test("only days falling in the year count", () => {
    assert.equal(daysChargedInYear(rows, 2026), 14);
    assert.equal(daysChargedInYear(rows, 2027), 2);
  });

  test("nothing from 2026 is charged to 2028", () => {
    assert.equal(daysChargedInYear(rows, 2028), 0);
  });
});

describe("findBalanceShortfall", () => {
  test("a request that fits the balance passes", () => {
    assert.equal(findBalanceShortfall("2026-10-05", 8, 28, () => 20), null);
  });

  test("a request over the balance is refused", () => {
    const s = findBalanceShortfall("2026-10-05", 9, 28, () => 20);
    assert.ok(s);
    assert.equal(s.year, 2026);
    assert.equal(s.available, 8);
  });

  test("a January request is checked against the new year, not this one", () => {
    // 28 days used in 2026, none yet in 2027: a 2027 request is fine.
    const used = (y: number) => (y === 2026 ? 28 : 0);
    assert.equal(findBalanceShortfall("2027-01-11", 10, 28, used), null);
  });

  test("unused days do not carry forward", () => {
    // Nothing taken in 2026 does not give more than 28 days in 2027.
    const s = findBalanceShortfall("2027-01-11", 29, 28, () => 0);
    assert.ok(s);
    assert.equal(s.year, 2027);
  });

  test("leave over the year end must fit each year's balance", () => {
    // 4 days fall in 2026 but only 2 are left there.
    const used = (y: number) => (y === 2026 ? 26 : 0);
    const s = findBalanceShortfall("2026-12-28", 6, 28, used);
    assert.ok(s);
    assert.equal(s.year, 2026);
    assert.equal(s.requested, 4);
    assert.equal(s.spansYears, true);
    assert.match(describeShortfall(s), /4 days of the 6 days fall in 2026/);
  });
});

test("yearOf", () => {
  assert.equal(yearOf("2027-01-04"), 2027);
});
