export const DAILY_JOIN_LEAD_MS = 15 * 60 * 1000;

export function dailyJoinAvailableAt(startsAt: string) {
  return new Date(Date.parse(startsAt) - DAILY_JOIN_LEAD_MS).toISOString();
}
