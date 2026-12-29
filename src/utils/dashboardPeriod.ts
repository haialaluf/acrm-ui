import dayjs from "dayjs";
import { todayKey } from "@/booking/datetime";

export const PERIODS = [7, 30, 90, 365];
export const DEFAULT_PERIOD = 30;
const YEAR = 365;

/** Past this, days are added up into months. */
const LAST_DAILY = 90;

export type Period = { from: string; to: string };

/** Whole days up to now. A year starts with its month, so that every month but
 *  the running one is whole. */
export function periodOf(days: number, timezone: string): Period {
  const today = dayjs(todayKey(timezone));
  const first =
    days === YEAR
      ? today.startOf("month").subtract(11, "month")
      : today.subtract(days - 1, "day");
  return {
    from: dayjs.tz(first.format("YYYY-MM-DD"), timezone).toISOString(),
    to: new Date().toISOString(),
  };
}

export const daysIn = ({ from, to }: Period) =>
  Math.ceil(dayjs(to).diff(from, "day", true));

export type TimeSlot = { key: string; label: string; title: string };

/** Every day or month of the period, also the ones when nothing happened. */
export function timeSlots(
  { from, to }: Period,
  timezone: string,
  locale: string,
): { slots: TimeSlot[]; slotOf: (day: string) => string } {
  const first = dayjs(dayjs(from).tz(timezone).format("YYYY-MM-DD"));
  const last = dayjs(dayjs(to).tz(timezone).format("YYYY-MM-DD"));
  const isMonthly = last.diff(first, "day") >= LAST_DAILY;
  const unit = isMonthly ? "month" : "day";
  const format = isMonthly ? "YYYY-MM" : "YYYY-MM-DD";
  const write = (day: dayjs.Dayjs, options: Intl.DateTimeFormatOptions) =>
    day.toDate().toLocaleDateString(locale, options);

  const slots: TimeSlot[] = [];
  for (let at = first; !at.isAfter(last); at = at.add(1, unit)) {
    slots.push({
      key: at.format(format),
      label: isMonthly
        ? write(at, { month: "short" })
        : write(at, { day: "numeric", month: "numeric" }),
      title: isMonthly
        ? write(at, { month: "long", year: "numeric" })
        : write(at, { weekday: "long", day: "numeric", month: "long" }),
    });
  }
  return { slots, slotOf: (day) => day.slice(0, format.length) };
}
