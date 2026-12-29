import { Pie, PieChart as Chart, Sector, Tooltip } from "recharts";
import { useTranslation } from "@/hooks/useTranslation";
import { useValueFormatter } from "@/hooks/useValueFormatter";
import { formatPercent, type ValueFormat } from "@/utils/numbers";
import ChartFrame, { type ChartStateProps } from "./ChartFrame";
import { LegendMark } from "./ChartLegend";
import ChartTooltip from "./ChartTooltip";
import { foldRest, seriesColor, type ShareRow } from "./palette";

const MAX_SLICES = 6;

/** The parts of one whole, with every value and share written beside it. */
export default function PieChart({
  rows,
  format,
  isDonut = true,
  height = 170,
  ...frame
}: ChartStateProps & {
  rows: ShareRow[];
  format: ValueFormat;
  /** Leaves the middle open for the total. */
  isDonut?: boolean;
}) {
  const { translate: t } = useTranslation();
  const { full, short } = useValueFormatter(format);
  const slices = foldRest(
    rows.filter((row) => row.value > 0),
    MAX_SLICES,
    t("Other"),
  ).map((row, i) => ({ ...row, color: row.color ?? seriesColor(i) }));
  const total = slices.reduce((sum, row) => sum + row.value, 0);
  const share = (value: number) => {
    const digits = value / total < 0.01 ? 1 : 0;
    return formatPercent(value / total, digits);
  };

  if (frame.isLoading || !slices.length) {
    return (
      <ChartFrame {...frame} height={height} isEmpty>
        {null}
      </ChartFrame>
    );
  }

  return (
    <div className="@container">
      <div className="flex flex-col @min-[340px]:flex-row items-center gap-x-[24px] gap-y-[14px]">
        <div className="relative shrink-0" style={{ width: height }}>
          <ChartFrame {...frame} height={height} isEmpty={false}>
            <Chart margin={{ top: 0, right: 0, bottom: 0, left: 0 }}>
              <Pie
                data={slices}
                dataKey="value"
                nameKey="label"
                startAngle={90}
                endAngle={-270}
                innerRadius={isDonut ? "62%" : 0}
                outerRadius="100%"
                stroke="var(--popover)"
                strokeWidth={slices.length > 1 ? 2 : 0}
                isAnimationActive={false}
                shape={(slice) => (
                  <Sector
                    {...slice}
                    fill={(slice.payload as { color: string }).color}
                  />
                )}
              />
              <Tooltip
                isAnimationActive={false}
                wrapperStyle={{ zIndex: 1 }}
                content={({ active, payload }) => {
                  const slice = payload?.[0]?.payload as ShareRow | undefined;
                  if (!active || !slice) return null;
                  return (
                    <ChartTooltip
                      title={slice.label}
                      lines={[
                        { label: share(slice.value), value: full(slice.value) },
                      ]}
                    />
                  );
                }}
              />
            </Chart>
          </ChartFrame>
          {isDonut && (
            <div className="absolute inset-0 pointer-events-none flex flex-col items-center justify-center">
              <span className="text-[20px] leading-[24px] font-semibold">
                {short(total)}
              </span>
              <span className="text-[12px] text-muted-foreground">
                {t("Total")}
              </span>
            </div>
          )}
        </div>
        <ul className="m-0 p-0 list-none grow w-full min-w-0 grid grid-cols-[auto_minmax(0,1fr)_auto_auto] gap-x-[10px] gap-y-[6px] text-[14px] leading-[18px]">
          {slices.map((slice) => (
            <li
              key={slice.id}
              className="col-span-full grid grid-cols-subgrid items-center"
            >
              <LegendMark color={slice.color} />
              <span className="wrap-anywhere">{slice.label}</span>
              <span className="tabular-nums font-semibold text-end">
                {full(slice.value)}
              </span>
              <span className="tabular-nums text-muted-foreground text-end">
                {share(slice.value)}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
