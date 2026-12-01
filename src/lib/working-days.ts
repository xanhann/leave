// Utility: Ghanaian working-day calendar helpers.
// Used to auto-calculate the Date of Return on leave request forms.

function parseDate(dateStr: string): Date {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(y, m - 1, d); // local time — avoids UTC-offset day-shift bugs
}

function formatDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function addDays(d: Date, n: number): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
}

function isWeekend(d: Date): boolean {
  const dow = d.getDay();
  return dow === 0 || dow === 6;
}

// Anonymous Gregorian algorithm — returns Easter Sunday for a given year.
function getEasterSunday(year: number): Date {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const mm = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * mm + 114) / 31) - 1; // 0-indexed
  const day = ((h + l - 7 * mm + 114) % 31) + 1;
  return new Date(year, month, day);
}

// Farmers' Day — first Friday of December.
function getFarmersDay(year: number): Date {
  const dec1 = new Date(year, 11, 1);
  const daysToFriday = (5 - dec1.getDay() + 7) % 7;
  return new Date(year, 11, 1 + daysToFriday);
}

// Islamic holidays are set by government announcement and shift roughly 11 days
// earlier each Gregorian year, so they cannot be derived — they are tabulated.
//
// TO UPDATE: when the Gazette publishes the coming year's dates, add a row here.
// Years absent from this table simply contribute no Eid holidays, which means
// return dates in those years will be one or two days early. Coverage currently
// ends at 2032 — refresh before then. Use `hasEidDates(year)` to check coverage.
const EID_DATES: Record<number, { eidAlFitr: string; eidAlAdha: string }> = {
  2024: { eidAlFitr: "2024-04-10", eidAlAdha: "2024-06-17" },
  2025: { eidAlFitr: "2025-03-31", eidAlAdha: "2025-06-07" },
  2026: { eidAlFitr: "2026-03-20", eidAlAdha: "2026-05-27" },
  2027: { eidAlFitr: "2027-03-09", eidAlAdha: "2027-05-17" },
  2028: { eidAlFitr: "2028-02-26", eidAlAdha: "2028-05-05" },
  2029: { eidAlFitr: "2029-02-14", eidAlAdha: "2029-04-24" },
  2030: { eidAlFitr: "2030-02-03", eidAlAdha: "2030-04-13" },
  2031: { eidAlFitr: "2031-01-23", eidAlAdha: "2031-04-02" },
  2032: { eidAlFitr: "2032-01-13", eidAlAdha: "2032-03-22" },
};

/** True when the Eid table covers the given year. Dates beyond it need a Gazette update. */
export function hasEidDates(year: number): boolean {
  return year in EID_DATES;
}

const holidayCache = new Map<number, Set<string>>();

function getHolidays(year: number): Set<string> {
  const cached = holidayCache.get(year);
  if (cached) return cached;

  const easter = getEasterSunday(year);
  const goodFriday = addDays(easter, -2);
  const easterMonday = addDays(easter, 1);

  const holidays = new Set<string>([
    `${year}-01-01`, // New Year's Day
    `${year}-01-07`, // Constitution Day
    `${year}-03-06`, // Independence Day
    formatDate(goodFriday), // Good Friday
    formatDate(easterMonday), // Easter Monday
    `${year}-05-01`, // Workers' Day
    `${year}-05-25`, // Africa Day
    `${year}-07-01`, // Republic Day
    `${year}-08-04`, // Founders' Day
    `${year}-09-21`, // Kwame Nkrumah Memorial Day
    formatDate(getFarmersDay(year)), // First Friday of December — Farmers' Day
    `${year}-12-25`, // Christmas Day
    `${year}-12-26`, // Boxing Day
  ]);

  const eid = EID_DATES[year];
  if (eid) {
    holidays.add(eid.eidAlFitr);
    holidays.add(eid.eidAlAdha);
  }

  // Ghana observes the next available weekday when a public holiday falls on a
  // Sunday. Walk forward past any weekend or holiday already claimed, so a
  // Sunday Christmas pushes past Boxing Day rather than colliding with it.
  for (const dateStr of [...holidays]) {
    const d = parseDate(dateStr);
    if (d.getDay() !== 0) continue;
    let observed = addDays(d, 1);
    while (isWeekend(observed) || holidays.has(formatDate(observed))) {
      observed = addDays(observed, 1);
    }
    holidays.add(formatDate(observed));
  }

  holidayCache.set(year, holidays);
  return holidays;
}

/**
 * Today as YYYY-MM-DD. Ghana observes UTC+0 all year with no daylight saving,
 * so a server running in UTC and a browser in Accra agree on the calendar date.
 * ISO date strings also compare correctly with `<` and `>`, so callers can use
 * plain string comparison against this.
 */
export function todayISO(): string {
  return formatDate(new Date());
}

/** Returns true if the date string (YYYY-MM-DD) is a Ghanaian working day. */
export function isWorkingDay(dateStr: string): boolean {
  const d = parseDate(dateStr);
  if (isWeekend(d)) return false;
  return !getHolidays(d.getFullYear()).has(dateStr);
}

/** The next working day strictly after the given date. */
export function nextWorkingDay(dateStr: string): string {
  let d = addDays(parseDate(dateStr), 1);
  while (!isWorkingDay(formatDate(d))) {
    d = addDays(d, 1);
  }
  return formatDate(d);
}

/**
 * Counts `days` working days forward from `startDateStr` and returns the last
 * one — i.e. the final day the applicant is actually on leave. The start date
 * counts as day 1 and must itself be a working day.
 *
 * For the value printed as "Date of Return" on the form, use
 * `calculateReturnDate` instead.
 */
export function addWorkingDays(startDateStr: string, days: number): string {
  let d = parseDate(startDateStr);
  let counted = 1; // start date is day 1
  while (counted < days) {
    d = addDays(d, 1);
    if (isWorkingDay(formatDate(d))) counted++;
  }
  return formatDate(d);
}

/**
 * The form's "Date of Return" — the first working day the applicant resumes
 * duty, which is the working day after their last day of leave.
 */
export function calculateReturnDate(startDateStr: string, days: number): string {
  return nextWorkingDay(addWorkingDays(startDateStr, days));
}

/**
 * Whether two leave periods clash.
 *
 * Periods are half-open — [departure, return) — because a return date is the
 * day the applicant is back at work, not a day of leave. Someone returning on
 * the 12th and someone else departing on the 12th do not overlap, so comparing
 * the bounds inclusively would reject perfectly valid back-to-back requests.
 */
export function periodsOverlap(
  aDeparture: string,
  aReturn: string,
  bDeparture: string,
  bReturn: string
): boolean {
  return aDeparture < bReturn && aReturn > bDeparture;
}

/**
 * Splits a leave period's days by calendar year.
 *
 * Leave entitlement resets on 31 December and nothing carries forward, so a
 * period that runs over the year end is charged partly to each year: the days
 * up to 31 December against the old year, the rest against the new one. Days
 * are counted exactly as `addWorkingDays` counts them — the departure date is
 * day 1, then each following working day.
 */
export function leaveDaysByYear(startDateStr: string, days: number): Map<number, number> {
  const byYear = new Map<number, number>();
  if (!Number.isFinite(days) || days < 1) return byYear;

  const charge = (d: Date) => byYear.set(d.getFullYear(), (byYear.get(d.getFullYear()) ?? 0) + 1);

  let d = parseDate(startDateStr);
  charge(d); // start date is day 1
  let counted = 1;
  while (counted < days) {
    d = addDays(d, 1);
    if (isWorkingDay(formatDate(d))) {
      charge(d);
      counted++;
    }
  }
  return byYear;
}
