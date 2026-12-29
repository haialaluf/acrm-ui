import type { ReactNode } from "react";
import { useTranslation } from "@/hooks/useTranslation";
import { useValueFormatter } from "@/hooks/useValueFormatter";
import { formatPercent, type ValueFormat } from "@/utils/numbers";
import BarTrack from "./BarTrack";
import ChartFrame, { type ChartStateProps } from "./ChartFrame";
import { foldRest, type ShareRow } from "./palette";

export type RankedRow = ShareRow & {
  /** Before the name, such as a code. */
  badge?: ReactNode;
  /** Under the name. Gives the row the full width, with the bar below it. */
  note?: ReactNode;
};

/** Named amounts, biggest first. */
export default function RankedBars({
  rows,
  format,
  max = 10,
  color = "var(--chart-1)",
  hasShare,
  ...frame
}: ChartStateProps & {
  rows: RankedRow[];
  format: ValueFormat;
  /** Rows past this are added up as "other". */
  max?: number;
  color?: string;
  /** Also says how much of the total each row is, and measures bars by it. */
  hasShare?: boolean;
}) {
  const { translate: t } = useTranslation();
  const { full } = useValueFormatter(format);

  if (frame.isLoading || !rows.length) {
    return (
      <ChartFrame {...frame} isEmpty>
        {null}
      </ChartFrame>
    );
  }

  const shown: RankedRow[] = foldRest(rows, max, t("Other"));
  const total = rows.reduce((sum, row) => sum + row.value, 0);
  const longest = hasShare ? total : Math.max(...shown.map((r) => r.value));
  const isDetailed = shown.some((row) => row.note != null);

  const bar = (row: RankedRow) => (
    <BarTrack
      value={row.value}
      max={longest}
      color={row.color ?? color}
      height={isDetailed ? 6 : 16}
      hasTrack={hasShare}
    />
  );
  const amount = (row: RankedRow) => (
    <span className="text-end tabular-nums shrink-0">
      <span className="block font-semibold">{full(row.value)}</span>
      {hasShare && (
        <span className="block text-[12px] text-muted-foreground">
          {formatPercent(total ? row.value / total : 0)}
        </span>
      )}
    </span>
  );

  if (isDetailed) {
    return (
      <ul className="m-0 p-0 list-none" aria-label={frame.label}>
        {shown.map((row) => (
          <li
            key={row.id}
            className="flex items-start gap-[14px] py-[12px] not-first:border-t border-border first:pt-0 last:pb-0 text-[14px]"
          >
            {row.badge}
            <div className="grow min-w-0">
              <div className="leading-[20px]">{row.label}</div>
              {row.note && (
                <div className="text-[12px] leading-[17px] text-muted-foreground mt-[2px]">
                  {row.note}
                </div>
              )}
              <div className="mt-[8px]">{bar(row)}</div>
            </div>
            {amount(row)}
          </li>
        ))}
      </ul>
    );
  }

  return (
    <ul
      className="m-0 p-0 list-none grid grid-cols-[fit-content(40%)_minmax(0,1fr)_auto] gap-x-[12px] gap-y-[10px] text-[14px] leading-[18px]"
      aria-label={frame.label}
    >
      {shown.map((row) => (
        <li
          key={row.id}
          className="col-span-full grid grid-cols-subgrid items-center"
        >
          <span className="flex items-center gap-[8px] min-w-0 wrap-anywhere">
            {row.badge}
            {row.label}
          </span>
          {bar(row)}
          {amount(row)}
        </li>
      ))}
    </ul>
  );
}
