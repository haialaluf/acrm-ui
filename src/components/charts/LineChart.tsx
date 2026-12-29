import { Area, Line } from "recharts";
import CartesianChart, {
  seriesWithColors,
  type CartesianProps,
} from "./CartesianChart";

/** Lines over time. `isFilled` tints the area under them. */
export default function LineChart<Row extends object>({
  isFilled,
  ...props
}: CartesianProps<Row> & { isFilled?: boolean }) {
  const isSinglePoint = props.rows.length === 1;

  return (
    <CartesianChart {...props}>
      {seriesWithColors(props.series).map((one) => {
        const line = {
          name: one.label,
          dataKey: one.value,
          type: "monotone",
          stroke: one.color,
          strokeWidth: 2,
          isAnimationActive: false,
          dot: isSinglePoint ? { r: 4, fill: one.color } : false,
          activeDot: {
            r: 5,
            fill: one.color,
            stroke: "var(--popover)",
            strokeWidth: 2,
          },
        } as const;
        return isFilled ? (
          <Area key={one.id} {...line} fill={one.color} fillOpacity={0.12} />
        ) : (
          <Line key={one.id} {...line} />
        );
      })}
    </CartesianChart>
  );
}
