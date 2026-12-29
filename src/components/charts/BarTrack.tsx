import { Bar, BarChart, ResponsiveContainer, XAxis, YAxis } from "recharts";
import { useTranslation } from "@/hooks/useTranslation";
import { isRtl } from "@/stores/uiSlice";

/** One horizontal bar out of `max`. The number is written beside it. */
export default function BarTrack({
  value,
  max,
  color = "var(--chart-1)",
  height = 16,
  hasTrack,
}: {
  value: number;
  max: number;
  color?: string;
  height?: number;
  /** Shows how far the bar could go. */
  hasTrack?: boolean;
}) {
  const { currentLanguage } = useTranslation();
  const radius = Math.min(4, height / 2);

  return (
    <div dir="ltr" aria-hidden="true" className="w-full" style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          layout="vertical"
          data={[{ value: Math.min(value, max) }]}
          margin={{ top: 0, right: 0, bottom: 0, left: 0 }}
          barCategoryGap={0}
          accessibilityLayer={false}
        >
          <XAxis
            type="number"
            hide
            domain={[0, max || 1]}
            niceTicks="none"
            reversed={isRtl(currentLanguage)}
          />
          <YAxis type="category" hide />
          <Bar
            dataKey="value"
            fill={color}
            radius={radius}
            minPointSize={value > 0 ? 3 : 0}
            background={hasTrack ? { fill: "var(--secondary)", radius } : false}
            isAnimationActive={false}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
