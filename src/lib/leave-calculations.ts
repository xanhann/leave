// Standard annual leave entitlement for Audit Service staff. Used as the
// default when creating a staff record and as the fallback when one has no
// entitlement set. Individual staff can still be given a different figure on
// their record. Keep this in step with the column default on public.staff.
export const DEFAULT_ANNUAL_ENTITLEMENT = 28;

export function toNumber(value: string): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function calculateTotalLeaveDue(previousYear: string, currentYear: string): number {
  return toNumber(previousYear) + toNumber(currentYear);
}

export function calculateBalanceOfLeave(totalLeaveDue: number, daysAlreadyTaken: string): number {
  return totalLeaveDue - toNumber(daysAlreadyTaken);
}
