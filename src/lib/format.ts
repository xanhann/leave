// Display formatting shared by every dashboard and print view.
//
// All of these accept either a plain date (YYYY-MM-DD) or a timestamp, and
// build the Date from its parts in local time. Passing the raw string to
// `new Date()` instead would parse a bare date as UTC midnight and render the
// previous day for anyone west of Greenwich.

function splitDatePart(value: string): [number, number, number] | null {
  const datePart = value.includes("T") ? value.split("T")[0] : value;
  const [year, month, day] = datePart.split("-").map(Number);
  if (!year || !month || !day) return null;
  return [year, month, day];
}

/** "04 Aug 2026" — the default for dates shown in tables and cards. */
export function formatDate(value: string | null | undefined): string {
  if (!value) return "—";
  const parts = splitDatePart(value);
  if (!parts) return value;
  const [year, month, day] = parts;
  return new Date(year, month - 1, day).toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

/** "04 Aug" — for dense lists where the year is obvious from context. */
export function formatDateShort(value: string | null | undefined): string {
  if (!value) return "—";
  const parts = splitDatePart(value);
  if (!parts) return value;
  const [year, month, day] = parts;
  return new Date(year, month - 1, day).toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
  });
}

/** "04 Aug 2026 14:30" — for audit trails, where the time matters. */
export function formatDateTime(value: string | null | undefined): string {
  if (!value) return "—";
  const dt = new Date(value);
  if (Number.isNaN(dt.getTime())) return value;
  return (
    dt.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }) +
    " " +
    dt.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })
  );
}

/** "04 August 2026" — the long form used on the printed A4 leave form. */
export function formatDateLong(value: string | null | undefined): string {
  if (!value) return "";
  const parts = splitDatePart(value);
  if (!parts) return value;
  const [year, month, day] = parts;
  return new Date(year, month - 1, day).toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  });
}
