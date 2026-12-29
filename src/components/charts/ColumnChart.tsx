import { Bar, BarStack, Line, Rectangle } from "recharts";
import { TONE_VAR, type Tone } from "@/components/tones";
import CartesianChart, {
  seriesWithColors,
  type CartesianProps,
} from "./CartesianChart";

/** Columns over days, months or hours. Several series are stacked. */
export default function ColumnChart<Row extends object>({
  columnColor,
  marked,
  ...props
}: CartesianProps<Row> & {
  /** Colors single columns, when each has a status of its own. */
  columnColor?: (row: Row) => string;
  /** Puts a dot over the columns that need attention. */
  marked?: { isMarked: (row: Row) => boolean; label: string; tone: Tone };
}) {
  const series = seriesWithColors(props.series);
  const total = (row: Row) =>
    series.reduce((sum, one) => sum + (one.value(row) ?? 0), 0);

  return (
    <CartesianChart
      {...props}
      hasColumns
      extraLegend={
        marked && props.rows.some(marked.isMarked)
          ? [
              {
                label: marked.label,
                color: TONE_VAR[marked.tone],
                shape: "dot",
              },
            ]
          : []
      }
    >
      <BarStack radius={[4, 4, 0, 0]}>
        {series.map((one) => (
          <Bar
            key={one.id}
            name={one.label}
            dataKey={one.value}
            fill={one.color}
            maxBarSize={36}
            isAnimationActive={false}
            shape={
              columnColor &&
              ((bar) => (
                <Rectangle {...bar} fill={columnColor(bar.payload as Row)} />
              ))
            }
          />
        ))}
      </BarStack>
      {marked && (
        <Line
          dataKey={(row: Row) => (marked.isMarked(row) ? total(row) : null)}
          stroke="none"
          isAnimationActive={false}
          activeDot={false}
          dot={{
            r: 4,
            fill: TONE_VAR[marked.tone],
            stroke: "var(--popover)",
            strokeWidth: 2,
          }}
        />
      )}
    </CartesianChart>
  );
}
