import type { ReactNode } from "react";
import { TONE, TONE_VAR, type Tone } from "@/components/tones";
import { useValueFormatter } from "@/hooks/useValueFormatter";
import type { ValueFormat } from "@/utils/numbers";
import Delta, { type Change } from "./Delta";
import Sparkline from "./Sparkline";

/** One number, how it changed, and optionally its shape over the period. */
export default function NumberTile({
  label,
  value,
  format,
  change,
  tone,
  trend,
  children,
}: {
  label?: string;
  /** `null` when there is nothing to measure it by. */
  value: number | null;
  format: ValueFormat;
  change?: Omit<Change, "now">;
  /** Only when the number itself is good or bad. */
  tone?: Tone;
  /** Oldest first. */
  trend?: (number | null)[];
  /** What the number is made of, in small text. */
  children?: ReactNode;
}) {
  const { full } = useValueFormatter(format);
  return (
    <div className="@container min-w-0">
      {label && (
        <div className="text-[12px] text-muted-foreground mb-[4px]">
          {label}
        </div>
      )}
      <div className="flex items-baseline gap-x-[8px] flex-wrap">
        <span
          className={`text-[24px] @max-[150px]:text-[20px] leading-[30px] font-semibold ${tone ? TONE[tone].text : ""}`}
        >
          {value == null ? "-" : full(value)}
        </span>
        {change && value != null && <Delta now={value} {...change} />}
      </div>
      {trend && (
        <div className="mt-[8px]">
          <Sparkline values={trend} color={tone && TONE_VAR[tone]} />
        </div>
      )}
      {children && (
        <div className="text-[12px] leading-[17px] text-muted-foreground mt-[4px]">
          {children}
        </div>
      )}
    </div>
  );
}
