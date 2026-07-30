import { test, describe } from "node:test";
import assert from "node:assert/strict";
import {
  formatDate,
  formatDateShort,
  formatDateTime,
  formatDateLong,
} from "../src/lib/format.ts";
import {
  toNumber,
  calculateTotalLeaveDue,
  calculateBalanceOfLeave,
} from "../src/lib/leave-calculations.ts";

describe("formatDate", () => {
  test("renders a plain date", () => {
    assert.equal(formatDate("2026-08-04"), "04 Aug 2026");
  });

  test("renders the date part of a timestamp", () => {
    assert.equal(formatDate("2026-08-04T13:45:00.000Z"), "04 Aug 2026");
  });

  test("does not shift the day for timezones behind UTC", () => {
    // Building the Date from parts rather than parsing the string is what keeps
    // a bare date from being read as UTC midnight and rendering as the 3rd.
    assert.equal(formatDate("2026-08-04"), "04 Aug 2026");
    assert.equal(formatDateLong("2026-01-01"), "01 January 2026");
  });

  test("shows an em dash for missing values", () => {
    assert.equal(formatDate(null), "—");
    assert.equal(formatDate(undefined), "—");
    assert.equal(formatDate(""), "—");
  });

  test("passes through unparseable input rather than throwing", () => {
    assert.equal(formatDate("not-a-date"), "not-a-date");
  });
});

describe("formatDateShort / formatDateLong", () => {
  test("short form omits the year", () => {
    assert.equal(formatDateShort("2026-08-04"), "04 Aug");
  });

  test("long form spells the month", () => {
    assert.equal(formatDateLong("2026-08-04"), "04 August 2026");
  });

  test("long form yields an empty string for missing values, not a dash", () => {
    // The printed A4 form needs a blank, not a placeholder glyph.
    assert.equal(formatDateLong(null), "");
  });
});

describe("formatDateTime", () => {
  test("includes hours and minutes", () => {
    const out = formatDateTime("2026-08-04T13:45:00.000Z");
    assert.match(out, /^04 Aug 2026 \d{2}:\d{2}$/);
  });

  test("handles missing and invalid values", () => {
    assert.equal(formatDateTime(null), "—");
    assert.equal(formatDateTime("rubbish"), "rubbish");
  });
});

describe("leave calculations", () => {
  test("toNumber coerces and defaults non-numeric input to zero", () => {
    assert.equal(toNumber("30"), 30);
    assert.equal(toNumber(""), 0);
    assert.equal(toNumber("abc"), 0);
  });

  test("total leave due sums carried-over and current entitlement", () => {
    assert.equal(calculateTotalLeaveDue("5", "30"), 35);
    assert.equal(calculateTotalLeaveDue("", "30"), 30);
  });

  test("balance subtracts days already taken", () => {
    assert.equal(calculateBalanceOfLeave(35, "10"), 25);
    assert.equal(calculateBalanceOfLeave(30, ""), 30);
  });
});
