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
