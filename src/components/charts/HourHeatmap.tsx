import {
  Scatter,
  ScatterChart,
  Tooltip,
  usePlotArea,
  XAxis,
  YAxis,
} from "recharts";
import { weekdayOrder } from "@/booking/datetime";
import { useTranslation } from "@/hooks/useTranslation";
import { useValueFormatter } from "@/hooks/useValueFormatter";
import { isRtl } from "@/stores/uiSlice";
import type { ValueFormat } from "@/utils/numbers";
import ChartFrame, { type ChartStateProps } from "./ChartFrame";
import ChartTooltip from "./ChartTooltip";

export type HourRow = {
  /** 0 is Sunday. */
  weekday: number;
  /** 0 to 23. */
  hour: number;
  value: number;
};

type Cell = HourRow & { place: number; fill: string };

const FIRST_SUNDAY = new Date(2024, 0, 7);
const ROW_HEIGHT = 28;
const AXIS_HEIGHT = 24;
const GAP = 2;
const FAINTEST = 20;

const shade = (part: number) =>
  part > 0
    ? `color-mix(in oklab, var(--chart-1) ${FAINTEST + part * (100 - FAINTEST)}%, var(--popover))`
    : "color-mix(in oklab, var(--chart-other) 14%, var(--popover))";

const hourLabel = (hour: number) => `${String(hour).padStart(2, "0")}:00`;

function Cells({ cells, columns }: { cells: Cell[]; columns: number }) {
  const plot = usePlotArea();
  if (!plot) return null;
  const width = Math.max(1, plot.width / columns - GAP);
  const height = plot.height / 7 - GAP;

  return (
    <Scatter
      data={cells}
      isAnimationActive={false}
      shape={({ cx = 0, cy = 0, payload }) => (
        <rect
          x={cx - width / 2}
          y={cy - height / 2}
          width={width}
          height={height}
          rx={Math.min(4, width / 3)}
          fill={(payload as Cell).fill}
        />
      )}
    />
  );
}

/** The days of the week against the hours of the day: when it is busy. */
export default function HourHeatmap({
  rows,
  format,
  hours,
  ...frame
}: Omit<ChartStateProps, "height"> & {
  /** Hours that are missing count as zero. */
  rows: HourRow[];
  format: ValueFormat;
  /** First and last hour. When left out, the hours that have something. */
  hours?: [number, number];
}) {
  const { translate: t, currentLanguage } = useTranslation();
  const rtl = isRtl(currentLanguage);
  const { full } = useValueFormatter(format);

  const busy = rows.filter((row) => row.value > 0);
  const [from, to] = hours ?? [
    Math.min(...busy.map((row) => row.hour)),
    Math.max(...busy.map((row) => row.hour)),
  ];
  const height = ROW_HEIGHT * 7 + AXIS_HEIGHT;

  if (frame.isLoading || !busy.length) {
    return (
      <ChartFrame {...frame} height={height} isEmpty>
        {null}
      </ChartFrame>
    );
  }

  const columns = to - from + 1;
  const most = Math.max(...busy.map((row) => row.value));
  const values = new Map(
    rows.map((row) => [`${row.weekday}-${row.hour}`, row.value]),
  );
  const order = weekdayOrder(currentLanguage);
  const cells: Cell[] = order.flatMap((weekday, place) =>
    Array.from({ length: columns }, (_, i) => {
      const hour = from + i;
      const value = values.get(`${weekday}-${hour}`) ?? 0;
      return { weekday, hour, value, place, fill: shade(value / most) };
    }),
  );

  const weekdayName = (weekday: number, length: "short" | "long") => {
    const date = new Date(FIRST_SUNDAY);
    date.setDate(date.getDate() + weekday);
    return date.toLocaleDateString(currentLanguage, { weekday: length });
  };
  const tick = { fontSize: 12, fill: "var(--muted-foreground)" };

  return (
    <div>
      <ChartFrame {...frame} height={height} isEmpty={false}>
        <ScatterChart margin={{ top: 0, right: 0, bottom: 0, left: 0 }}>
          <XAxis
            type="number"
            dataKey="hour"
            domain={[from - 0.5, to + 0.5]}
            ticks={Array.from({ length: columns }, (_, i) => from + i)}
            niceTicks="none"
            reversed={rtl}
            height={AXIS_HEIGHT}
            tick={tick}
            tickLine={false}
            axisLine={false}
            interval="equidistantPreserveStart"
            minTickGap={10}
          />
          <YAxis
            type="number"
            dataKey="place"
            domain={[-0.5, 6.5]}
            ticks={[0, 1, 2, 3, 4, 5, 6]}
            niceTicks="none"
            reversed
            orientation={rtl ? "right" : "left"}
            width="auto"
            interval={0}
            tick={tick}
            tickLine={false}
            axisLine={false}
            tickFormatter={(place: number) =>
              weekdayName(order[place], "short")
            }
          />
          <Tooltip
            isAnimationActive={false}
            cursor={false}
            content={({ active, payload }) => {
              const cell = payload?.[0]?.payload as Cell | undefined;
              if (!active || !cell) return null;
              return (
                <ChartTooltip
                  title={weekdayName(cell.weekday, "long")}
                  lines={[
                    { label: hourLabel(cell.hour), value: full(cell.value) },
                  ]}
                />
              );
            }}
          />
          <Cells cells={cells} columns={columns} />
        </ScatterChart>
      </ChartFrame>
      <div className="flex items-center justify-end gap-[8px] mt-[8px] text-[12px] text-muted-foreground">
        {full(0)}
        <span className="flex gap-[2px]">
          {[0, 0.05, 0.35, 0.65, 1].map((part) => (
            <span
              key={part}
              className="w-[18px] h-[10px] rounded-[3px]"
              style={{ backgroundColor: shade(part) }}
            />
          ))}
        </span>
        {full(most)}
        <span className="sr-only">{t("Most in one hour")}</span>
      </div>
    </div>
  );
}
