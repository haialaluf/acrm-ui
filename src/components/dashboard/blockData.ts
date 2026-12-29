import type { DashboardBlock } from "@/supabase/client";
import { OTHER_ID } from "@/components/charts/palette";
import type { DashboardPart, DashboardRow } from "@/queries/useDashboard";
import { timeSlots, type TimeSlot } from "@/utils/dashboardPeriod";
import { groupBy } from "@/utils/groups";
import { MEASURES } from "./catalog";

const MAX_PARTS = 10;

const HOURS = Array.from({ length: 24 }, (_, hour) => hour);

type Amounts = { amount: number | null; total: number | null };

const valueOf = ({ amount, total }: Amounts) =>
  total === null ? amount : total === 0 ? null : (amount ?? 0) / total;

const addUp = (rows: DashboardRow[], isHighest: boolean): Amounts => {
  const amounts = rows.flatMap((row) => row.amount ?? []);
  const totals = rows.flatMap((row) => row.total ?? []);
  const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);
  return {
    amount: !isHighest
      ? sum(amounts)
      : amounts.length
        ? Math.max(...amounts)
        : null,
    total: totals.length ? sum(totals) : null,
  };
};

const isHighest = ({ measure }: DashboardBlock) =>
  measure === "largest_deal" || measure === "field_highest";

/** The one number of a block, and the same for the period before. */
export function numberOf(block: DashboardBlock, { rows }: DashboardPart) {
  const row = rows[0];
  const nothing = MEASURES[block.measure].isSum ? 0 : null;
  if (!row) return { value: nothing, before: nothing };
  return {
    value: valueOf(row),
    before:
      block.measure === "open_leads"
        ? null
        : valueOf({
            amount: row.previous_amount,
            total: row.previous_total,
          }),
  };
}

/** How many leads or deals had nothing to add to the numbers. */
export const missingIn = ({ rows }: DashboardPart) =>
  rows.reduce((sum, { missing }) => sum + missing, 0);

export type TimePoint = TimeSlot & { value: number | null };

export function timePoints(
  block: DashboardBlock,
  { rows, period }: DashboardPart,
  timezone: string,
  locale: string,
): TimePoint[] {
  const nothing = MEASURES[block.measure].isSum ? 0 : null;
  if (block.by === "hour") {
    return HOURS.map((hour) => {
      const row = rows.find(({ key }) => key === String(hour));
      const label = `${String(hour).padStart(2, "0")}:00`;
      return {
        key: String(hour),
        label,
        title: label,
        value: row ? valueOf(row) : nothing,
      };
    });
  }

  const { slots, slotOf } = timeSlots(period, timezone, locale);
  const bySlot = groupBy(rows, ({ key }) => slotOf(key ?? ""));
  return slots.map((slot) => {
    const own = bySlot.get(slot.key);
    return { ...slot, value: own ? valueOf(addUp(own, false)) : nothing };
  });
}

export const hourCells = ({ rows }: DashboardPart) =>
  rows.map(({ key, amount }) => {
    const [weekday, hour] = (key ?? "").split("-").map(Number);
    return { weekday, hour, value: amount ?? 0 };
  });

export type NamedPart = {
  id: string;
  label: string;
  value: number;
  /** What a share or an average is out of. */
  total: number | null;
};

/** The parts of a breakdown, with whatever is past the first ones together: a
 *  chart cannot add up shares and averages by itself. */
export function namedParts(
  block: DashboardBlock,
  { rows }: DashboardPart,
  nameOf: (row: DashboardRow) => string,
  otherLabel: string,
): NamedPart[] {
  const { isSum } = MEASURES[block.measure];
  const part = (id: string, label: string, amounts: Amounts) => {
    const value = valueOf(amounts);
    const isNothing = value === null || (isSum && value === 0);
    return isNothing ? [] : [{ id, label, value, total: amounts.total }];
  };

  const named = rows
    .filter((row) => !row.is_other)
    .flatMap((row) => part(row.key ?? "", nameOf(row), row))
    .sort((a, b) => b.value - a.value);
  const shown = named.slice(0, MAX_PARTS);
  const isShown = new Set(shown.map(({ id }) => id));
  const rest = rows.filter(
    (row) => row.is_other || !isShown.has(row.key ?? ""),
  );
  if (!rest.length) return shown;
  return [
    ...shown,
    ...part(OTHER_ID, otherLabel, addUp(rest, isHighest(block))),
  ];
}
