import { DEFAULT_PERIOD, PERIODS } from "./dashboardPeriod";

export type DashboardSearch = { days?: number };

/** The period stays in the address, so editing and coming back keep it. */
export function parseDashboardSearch(
  raw: Record<string, unknown>,
): DashboardSearch {
  const days = Number(raw.days);
  return PERIODS.includes(days) && days !== DEFAULT_PERIOD ? { days } : {};
}
