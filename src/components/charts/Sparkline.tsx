import { Line, LineChart, ResponsiveContainer, XAxis, YAxis } from "recharts";
import { useTranslation } from "@/hooks/useTranslation";
import { isRtl } from "@/stores/uiSlice";

/** Only the shape of a change. The number beside it says how much. */
export default function Sparkline({
  values,
  color = "var(--chart-1)",
  height = 30,
}: {
  /** Oldest first. */
  values: (number | null)[];
  color?: string;
  height?: number;
}) {
  const { currentLanguage } = useTranslation();
  return (
    <div dir="ltr" aria-hidden="true" style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart
          data={values.map((value) => ({ value }))}
          margin={{ top: 2, right: 0, left: 0, bottom: 2 }}
          accessibilityLayer={false}
        >
          <XAxis hide reversed={isRtl(currentLanguage)} />
          <YAxis hide domain={["dataMin", "dataMax"]} />
          <Line
            type="monotone"
            dataKey="value"
            stroke={color}
            strokeWidth={2}
            dot={false}
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
