// Leave-balance rules shared by the server actions, the data layer and the
// request form. Pure functions only, so they can be unit-tested and imported
// from client components.
//
// The rule: each staff member gets their annual entitlement per calendar year.
// It resets on 31 December and unused days are not carried forward. Leave that
// runs over the year end is charged to each year for the days that fall in it.

import { leaveDaysByYear } from "./working-days.ts";

export type ChargeableLeave = {
  status: string;
  date_departure: string;
  days_required: number;
  recommendation_days?: number | null;
  days_approved?: number | null;
};

/**
 * The number of days a request currently stands to use. Approved requests use
 * the days granted; requests still in progress use the supervisor's
 * recommendation once given, otherwise the days asked for.
 */
export function chargeableDays(row: ChargeableLeave): number {
  if (row.status === "approved") return row.days_approved ?? row.days_required ?? 0;
  return row.recommendation_days ?? row.days_required ?? 0;
}

/** Days from these requests that fall in the given calendar year. */
export function daysChargedInYear(rows: ChargeableLeave[], year: number): number {
  let total = 0;
  for (const row of rows) {
    total += leaveDaysByYear(row.date_departure, chargeableDays(row)).get(year) ?? 0;
  }
  return total;
}

/** The calendar year a YYYY-MM-DD date falls in. */
export function yearOf(dateISO: string): number {
  return Number(dateISO.slice(0, 4));
}

export type BalanceShortfall = {
  year: number;
  /** Days of this request that fall in `year`. */
  requested: number;
  /** Days still available in `year` before this request. */
  available: number;
  /** Total days of this request across all years. */
  totalRequested: number;
  spansYears: boolean;
};

/**
 * Checks a request against the balance for every year it touches. Returns the
 * first year it would overdraw, or null when it fits.
 *
 * `usedInYear` gives the days already used or committed in a year, excluding
 * the request being checked.
 */
export function findBalanceShortfall(
  dateDeparture: string,
  days: number,
  entitlement: number,
  usedInYear: (year: number) => number
): BalanceShortfall | null {
  const split = leaveDaysByYear(dateDeparture, days);
  for (const [year, requested] of [...split].sort((a, b) => a[0] - b[0])) {
    const available = Math.max(entitlement - usedInYear(year), 0);
    if (requested > available) {
      return { year, requested, available, totalRequested: days, spansYears: split.size > 1 };
    }
  }
  return null;
}

const plural = (n: number) => `${n} day${n === 1 ? "" : "s"}`;

/** Explains a shortfall in words the applicant (or approver) recognises. */
export function describeShortfall(s: BalanceShortfall): string {
  const left = `Only ${plural(s.available)} of ${s.year} leave ${s.available === 1 ? "is" : "are"} left`;
  if (!s.spansYears) {
    return `${left}, so ${plural(s.requested)} cannot be granted. Leave does not carry forward between years.`;
  }
  return (
    `${plural(s.requested)} of the ${plural(s.totalRequested)} fall in ${s.year}. ${left}. ` +
    `Leave resets on 31 December and does not carry forward, so each year's days must fit that year's balance.`
  );
}
