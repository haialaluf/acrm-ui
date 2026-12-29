import type { ValueFormat } from "@/utils/numbers";

const STEPS = 4;
const MINUTE = 60;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const DURATION_STEPS = [
  ...[1, 2, 5, 10, 15, 30],
  ...[1, 2, 5, 10, 15, 30].map((n) => n * MINUTE),
  ...[1, 2, 3, 6, 12].map((n) => n * HOUR),
];

function roundStep(least: number): number {
  const power = 10 ** Math.floor(Math.log10(least));
  return [1, 2, 2.5, 5, 10].map((n) => n * power).find((n) => n >= least)!;
}

function stepFor(range: number, format: ValueFormat): number {
  const least = range / STEPS;
  if (format.type === "duration") {
    return (
      DURATION_STEPS.find((step) => step >= least) ??
      Math.ceil(roundStep(least / DAY)) * DAY
    );
  }
  const isWhole = format.type === "count" && !format.digits;
  return isWhole ? Math.ceil(roundStep(Math.max(1, least))) : roundStep(least);
}

/** Round values from zero to past the highest one, a few steps apart. */
export function axisTicks(
  values: number[],
  format: ValueFormat,
): [number, ...number[]] {
  const lowest = Math.min(0, ...values);
  const highest = Math.max(0, ...values);
  if (lowest === highest) return [0, 1];

  const step = stepFor(highest - lowest, format);
  const first = Math.floor(lowest / step);
  // A share such as 0.6 / 0.2 lands a hair past the whole number.
  const last = Math.ceil(highest / step - 1e-9);
  return Array.from({ length: last - first + 1 }, (_, i) =>
    Number(((first + i) * step).toPrecision(12)),
  ) as [number, ...number[]];
}
