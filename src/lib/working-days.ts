// Utility: Ghanaian working-day calendar helpers.
// Used to auto-calculate the Date of Return on the leave request form.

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

// Approximate Eid al-Fitr and Eid al-Adha dates for Ghana.
// These shift ~11 days earlier each year on the Gregorian calendar.
// Update annually when the government announces official dates.
const EID_DATES: Record<number, { eidAlFitr: string; eidAlAdha: string }> = {
  2024: { eidAlFitr: "2024-04-10", eidAlAdha: "2024-06-17" },
  2025: { eidAlFitr: "2025-03-31", eidAlAdha: "2025-06-07" },
  2026: { eidAlFitr: "2026-03-20", eidAlAdha: "2026-05-27" },
  2027: { eidAlFitr: "2027-03-09", eidAlAdha: "2027-05-17" },
  2028: { eidAlFitr: "2028-02-26", eidAlAdha: "2028-05-05" },
  2029: { eidAlFitr: "2029-02-14", eidAlAdha: "2029-04-24" },
  2030: { eidAlFitr: "2030-02-03", eidAlAdha: "2030-04-13" },
};

const holidayCache = new Map<number, Set<string>>();

function getHolidays(year: number): Set<string> {
  if (holidayCache.has(year)) return holidayCache.get(year)!;

  const easter = getEasterSunday(year);
  const goodFriday = new Date(year, easter.getMonth(), easter.getDate() - 2);
  const easterMonday = new Date(year, easter.getMonth(), easter.getDate() + 1);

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
    holidays.add(eid.eidAlFitr); // Eid al-Fitr
    holidays.add(eid.eidAlAdha); // Eid al-Adha
  }

  holidayCache.set(year, holidays);
  return holidays;
}

/** Returns true if the date string (YYYY-MM-DD) is a Ghanaian working day. */
export function isWorkingDay(dateStr: string): boolean {
  const d = parseDate(dateStr);
  const dow = d.getDay();
  if (dow === 0 || dow === 6) return false; // Sunday or Saturday
  return !getHolidays(d.getFullYear()).has(dateStr);
}

/**
 * Returns the date string after counting `days` working days forward from
 * `startDateStr`. The start date itself counts as day 1 and must be a
 * working day before calling this function.
 */
export function addWorkingDays(startDateStr: string, days: number): string {
  let d = parseDate(startDateStr);
  let counted = 1; // start date is day 1
  while (counted < days) {
    d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1);
    if (isWorkingDay(formatDate(d))) counted++;
  }
  return formatDate(d);
}
