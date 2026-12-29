export const formatNumber = (n: number) => n.toLocaleString();

export const formatPercent = (x: number, digits = 0) =>
  `${(x * 100).toFixed(digits)}%`;

/** Falls back to a plain number when the currency is not known. */
export function formatCurrency(
  amount: number,
  currency: string | null,
  options: Intl.NumberFormatOptions & { locale?: string } = {},
) {
  if (!currency) return formatNumber(Math.round(amount));
  const { locale, ...rest } = options;
  try {
    return new Intl.NumberFormat(locale, {
      style: "currency",
      currency,
      maximumFractionDigits:
        Math.abs(amount) < 100 && !Number.isInteger(amount) ? 2 : 0,
      ...rest,
    }).format(amount);
  } catch {
    return `${formatNumber(Math.round(amount))} ${currency}`;
  }
}

/** How a value is written. Plain data, so it can be saved with a report. */
export type ValueFormat =
  | { type: "count"; digits?: number; unit?: string }
  | { type: "money"; currency: string | null }
  /** A share: 0.25 is 25%. */
  | { type: "percent"; digits?: number }
  /** In seconds. */
  | { type: "duration" };

const MINUTE = 60;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const COMPACT_FROM = 10_000;

function formatDuration(seconds: number, t: (text: string) => string) {
  const fill = (text: string, ...parts: number[]) =>
    parts.reduce(
      (filled, part, i) => filled.replace(`{{${i + 1}}}`, String(part)),
      t(text),
    );
  const rounded =
    seconds < MINUTE
      ? Math.round(seconds)
      : Math.round(seconds / MINUTE) * MINUTE;

  if (rounded < MINUTE) return fill("{{1}} sec", rounded);
  if (rounded < HOUR) return fill("{{1}} min", rounded / MINUTE);
  if (rounded < DAY) {
    const hours = Math.floor(rounded / HOUR);
    const minutes = (rounded % HOUR) / MINUTE;
    return minutes
      ? fill("{{1}} h {{2}} min", hours, minutes)
      : fill("{{1}} h", hours);
  }
  const hours = Math.round(rounded / HOUR);
  const days = Math.floor(hours / 24);
  return hours % 24
    ? fill("{{1}} d {{2}} h", days, hours % 24)
    : fill("{{1}} d", days);
}

/** `isShort` is for axes and other tight places: 12,400 becomes 12.4K. */
export function formatValue(
  value: number,
  format: ValueFormat,
  {
    locale,
    t,
    isShort = false,
  }: { locale: string; t: (text: string) => string; isShort?: boolean },
): string {
  const isCompact = isShort && Math.abs(value) >= COMPACT_FROM;
  const compact = isCompact
    ? ({ notation: "compact", maximumFractionDigits: 1 } as const)
    : {};

  switch (format.type) {
    case "money":
      return formatCurrency(value, format.currency, { locale, ...compact });
    case "percent":
      return formatPercent(
        value,
        isShort && Number.isInteger(Math.round(value * 1e6) / 1e4)
          ? 0
          : format.digits,
      );
    case "duration":
      return isShort && !value ? "0" : formatDuration(value, t);
    case "count": {
      const number = value.toLocaleString(locale, {
        maximumFractionDigits: format.digits ?? 0,
        ...compact,
      });
      return format.unit && !isShort ? `${number} ${format.unit}` : number;
    }
  }
}
