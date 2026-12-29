import type { ReactNode } from "react";
import {
  CartesianGrid,
  ComposedChart,
  ReferenceLine,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useTranslation } from "@/hooks/useTranslation";
import { useValueFormatter } from "@/hooks/useValueFormatter";
import { isRtl } from "@/stores/uiSlice";
import type { ValueFormat } from "@/utils/numbers";
import { TONE_VAR, type Tone } from "@/components/tones";
import { axisTicks } from "./axis";
import ChartFrame, { type ChartStateProps } from "./ChartFrame";
import ChartLegend, { type LegendEntry } from "./ChartLegend";
import ChartTooltip from "./ChartTooltip";
import { seriesColor } from "./palette";

export type ChartSeries<Row> = {
  id: string;
  label: string;
  value: (row: Row) => number | null;
  /** The next color of the palette when left out. */
  color?: string;
};

export type CartesianProps<Row> = ChartStateProps & {
  rows: Row[];
  series: ChartSeries<Row>[];
  format: ValueFormat;
  /** Under the axis: a day, an hour, a month. */
  rowLabel: (row: Row) => string;
  /** At the top of the tooltip, when it should say more than `rowLabel`. */
  rowTitle?: (row: Row) => string;
  /** More lines under the tooltip's values. */
  rowDetails?: (row: Row) => ReactNode;
  /** A limit or a target across the chart. */
  reference?: { value: number; label: string; tone?: Tone };
  /** The axis goes at least this high. */
  minTop?: number;
  /** Replaces the legend made from `series`. */
  legend?: LegendEntry[];
};

export const seriesWithColors = <Row,>(series: ChartSeries<Row>[]) =>
  series.map((one, i) => ({ ...one, color: one.color ?? seriesColor(i) }));

/** SVG text has no direction of its own: "2 h 5 min" would come out as
 *  "5 min 2 h" in Hebrew. */
const asOneLine = (text: string, rtl: boolean) =>
  rtl ? `\u2067${text}\u2069` : text;

const TICK = { fontSize: 12, fill: "var(--muted-foreground)" };

/** The axes, grid, tooltip and legend that columns and lines share. Time runs
 *  the way the language reads, and the values stand where a line starts. */
export default function CartesianChart<Row extends object>({
  rows,
  series,
  format,
  rowLabel,
  rowTitle = rowLabel,
  rowDetails,
  reference,
  minTop = 0,
  legend,
  hasColumns,
  extraLegend = [],
  children,
  ...frame
}: CartesianProps<Row> & {
  hasColumns?: boolean;
  extraLegend?: LegendEntry[];
  children: ReactNode;
}) {
  const { currentLanguage } = useTranslation();
  const rtl = isRtl(currentLanguage);
  const { full, short } = useValueFormatter(format);
  const colored = seriesWithColors(series);
  const isEmpty = !rows.some((row) => series.some((one) => one.value(row)));
  const isShown = !isEmpty && !frame.isLoading;
  const ticks = axisTicks(
    [
      minTop,
      reference?.value ?? 0,
      ...rows.flatMap((row) => {
        const values = series.map((one) => one.value(row) ?? 0);
        return hasColumns ? values.reduce((sum, v) => sum + v, 0) : values;
      }),
    ],
    format,
  );
  const referenceColor = TONE_VAR[reference?.tone ?? "neutral"];

  const entries: LegendEntry[] = [
    ...(legend ?? (colored.length > 1 ? colored : [])),
    ...extraLegend,
    ...(reference
      ? [
          {
            label: `${reference.label} ${full(reference.value)}`,
            color: referenceColor,
            shape: "line" as const,
          },
        ]
      : []),
  ];

  return (
    <div>
      <ChartFrame {...frame} isEmpty={isEmpty}>
        <ComposedChart
          data={rows}
          margin={{ top: 8, right: 4, left: 4, bottom: 0 }}
          barCategoryGap={rows.length > 45 ? 1 : "15%"}
        >
          <CartesianGrid vertical={false} stroke="var(--border)" />
          <XAxis
            dataKey={rowLabel}
            reversed={rtl}
            tick={TICK}
            tickLine={false}
            axisLine={{ stroke: "var(--border)" }}
            interval="equidistantPreserveStart"
            height={22}
            minTickGap={16}
          />
          <YAxis
            orientation={rtl ? "right" : "left"}
            width="auto"
            tick={TICK}
            tickLine={false}
            axisLine={false}
            tickFormatter={(value: number) => asOneLine(short(value), rtl)}
            niceTicks="none"
            ticks={ticks}
            interval={0}
            domain={[ticks[0], ticks[ticks.length - 1]]}
          />
          <Tooltip
            isAnimationActive={false}
            cursor={
              hasColumns
                ? { fill: "var(--accent)", opacity: 0.5 }
                : { stroke: "var(--muted-foreground)", strokeWidth: 1 }
            }
            content={({ active, payload }) => {
              const row = payload?.[0]?.payload as Row | undefined;
              if (!active || !row) return null;
              return (
                <ChartTooltip
                  title={rowTitle(row)}
                  lines={colored.map((one) => {
                    const value = one.value(row);
                    return {
                      label: one.label,
                      value: value == null ? "-" : full(value),
                      color: colored.length > 1 ? one.color : undefined,
                    };
                  })}
                >
                  {rowDetails?.(row)}
                </ChartTooltip>
              );
            }}
          />
          {children}
          {reference && (
            <ReferenceLine
              y={reference.value}
              stroke={referenceColor}
              strokeWidth={1.5}
              strokeDasharray="6 4"
            />
          )}
        </ComposedChart>
      </ChartFrame>
      {isShown && <ChartLegend entries={entries} />}
    </div>
  );
}
