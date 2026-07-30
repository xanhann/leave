import { test, describe } from "node:test";
import assert from "node:assert/strict";
import {
  isWorkingDay,
  addWorkingDays,
  nextWorkingDay,
  calculateReturnDate,
  hasEidDates,
} from "../src/lib/working-days.ts";

describe("isWorkingDay", () => {
  test("weekdays are working days", () => {
    assert.equal(isWorkingDay("2026-10-05"), true); // Monday
    assert.equal(isWorkingDay("2026-10-09"), true); // Friday
  });

  test("weekends are not", () => {
    assert.equal(isWorkingDay("2026-10-10"), false); // Saturday
    assert.equal(isWorkingDay("2026-10-11"), false); // Sunday
  });

  test("fixed public holidays are not", () => {
    assert.equal(isWorkingDay("2026-03-06"), false); // Independence Day, a Friday
    assert.equal(isWorkingDay("2026-05-01"), false); // Workers' Day, a Friday
    assert.equal(isWorkingDay("2026-08-04"), false); // Founders' Day, a Tuesday
    assert.equal(isWorkingDay("2026-12-25"), false); // Christmas Day, a Friday
  });

  test("Easter-derived holidays are computed, not tabulated", () => {
    // Easter Sunday 2026 falls on 5 April.
    assert.equal(isWorkingDay("2026-04-03"), false); // Good Friday
    assert.equal(isWorkingDay("2026-04-06"), false); // Easter Monday
    assert.equal(isWorkingDay("2026-04-07"), true); // ordinary Tuesday
  });

  test("Farmers' Day is the first Friday of December", () => {
    assert.equal(isWorkingDay("2026-12-04"), false); // first Friday
    assert.equal(isWorkingDay("2026-12-11"), true); // second Friday
  });

  test("tabulated Eid dates are honoured", () => {
    assert.equal(isWorkingDay("2026-03-20"), false); // Eid al-Fitr, a Friday
    assert.equal(isWorkingDay("2026-05-27"), false); // Eid al-Adha, a Wednesday
  });

  test("a holiday falling on a Sunday is observed the following Monday", () => {
    // Republic Day, 1 July 2029, is a Sunday.
    assert.equal(isWorkingDay("2029-07-01"), false); // the Sunday itself
    assert.equal(isWorkingDay("2029-07-02"), false); // observed Monday
    assert.equal(isWorkingDay("2029-07-03"), true); // back to normal
  });

  test("observance skips past an adjacent holiday rather than colliding", () => {
    // Christmas 2033 is a Sunday and Boxing Day already claims the Monday,
    // so the observed day must fall through to Tuesday the 27th.
    assert.equal(isWorkingDay("2033-12-25"), false); // Sunday, Christmas
    assert.equal(isWorkingDay("2033-12-26"), false); // Boxing Day
    assert.equal(isWorkingDay("2033-12-27"), false); // observed for Christmas
    assert.equal(isWorkingDay("2033-12-28"), true);
  });
});

describe("addWorkingDays — last day of leave", () => {
  test("a single day returns the departure date itself", () => {
    assert.equal(addWorkingDays("2026-10-05", 1), "2026-10-05");
  });

  test("counts the departure date as day one", () => {
    // Mon 5th through Fri 9th of October 2026 is five clear working days.
    assert.equal(addWorkingDays("2026-10-05", 5), "2026-10-09");
  });

  test("skips over a weekend", () => {
    // A sixth day spills past Sat/Sun onto the following Monday.
    assert.equal(addWorkingDays("2026-10-05", 6), "2026-10-12");
  });

  test("skips over a mid-week public holiday", () => {
    // Founders' Day falls on Tue 4 Aug 2026, so three days from Mon the 3rd
    // reaches Thu the 6th rather than Wed the 5th.
    assert.equal(addWorkingDays("2026-08-03", 3), "2026-08-06");
  });

  test("skips over a holiday absorbed into a weekend", () => {
    // Christmas 2026 is Fri the 25th with the 26th/27th falling on the weekend,
    // so three days from Wed the 23rd lands on Mon the 28th.
    assert.equal(addWorkingDays("2026-12-23", 3), "2026-12-28");
  });
});

describe("calculateReturnDate — first day back on duty", () => {
  test("is the working day after the last day of leave", () => {
    // Five days Mon–Fri means resuming duty the following Monday.
    assert.equal(calculateReturnDate("2026-10-05", 5), "2026-10-12");
  });

  test("one day of leave returns the next working day", () => {
    assert.equal(calculateReturnDate("2026-10-05", 1), "2026-10-06");
  });

  test("a Friday's single day of leave returns the following Monday", () => {
    assert.equal(calculateReturnDate("2026-10-09", 1), "2026-10-12");
  });

  test("steps past a holiday that follows the last day of leave", () => {
    // One day's leave on Mon 3 Aug 2026 cannot return on Founders' Day (Tue 4th).
    assert.equal(calculateReturnDate("2026-08-03", 1), "2026-08-05");
  });

  test("never returns a non-working day", () => {
    for (const start of ["2026-10-05", "2026-08-03", "2026-12-23"]) {
      for (let days = 1; days <= 30; days++) {
        const result = calculateReturnDate(start, days);
        assert.equal(isWorkingDay(result), true, `${start} +${days}d produced ${result}`);
      }
    }
  });

  test("is always strictly after the last day of leave", () => {
    for (const start of ["2026-10-05", "2026-08-03", "2026-12-23"]) {
      for (let days = 1; days <= 30; days++) {
        const last = addWorkingDays(start, days);
        assert.ok(
          calculateReturnDate(start, days) > last,
          `${start} +${days}d: return date must follow ${last}`
        );
      }
    }
  });
});

describe("nextWorkingDay", () => {
  test("steps over a weekend", () => {
    assert.equal(nextWorkingDay("2026-08-07"), "2026-08-10"); // Fri -> Mon
  });

  test("steps over a holiday", () => {
    assert.equal(nextWorkingDay("2026-03-05"), "2026-03-09"); // Thu -> Mon, 6th is a holiday
  });
});

describe("hasEidDates", () => {
  test("reports the tabulated range", () => {
    assert.equal(hasEidDates(2026), true);
    assert.equal(hasEidDates(2032), true);
  });

  test("reports years needing a Gazette update", () => {
    assert.equal(hasEidDates(2033), false);
  });
});
