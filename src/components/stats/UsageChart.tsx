import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import { useTranslation } from "@/hooks/useTranslation";
import { isRtl } from "@/stores/uiSlice";

type UsageRow = {
  period: string;
  quantity: number;
};

export default function UsageChart({
  data,
  unit,
  periodLabel,
  color = "var(--color-primary)",
  formatLabel,
}: {
  data: UsageRow[];
  unit: string;
  periodLabel: string;
  color?: string;
  formatLabel?: (period: string) => string;
}) {
  const { translate: t, currentLanguage } = useTranslation();
  const rtl = isRtl(currentLanguage);

  if (!data.length) {
    return (
      <div className="flex items-center justify-center h-[160px] text-muted-foreground text-[13px]">
        {t("No data")}
      </div>
    );
  }

  const chartData = data.map((row) => ({
    label: formatLabel ? formatLabel(row.period) : row.period,
    quantity: row.quantity,
  }));

  const unitLabel =
    unit === "count" ? "" : unit === "usd" ? " USD" : ` ${unit.toUpperCase()}`;

  return (
    <div dir="ltr">
      <ResponsiveContainer width="100%" height={160}>
        <BarChart
          data={chartData}
          margin={{ top: 4, right: 4, left: 4, bottom: 0 }}
        >
          <CartesianGrid strokeDasharray="3 3" opacity={0.3} vertical={false} />
          <XAxis dataKey="label" tick={{ fontSize: 11 }} reversed={rtl} />
          <YAxis
            width={44}
            tick={{ fontSize: 11 }}
            tickFormatter={(value: number) =>
              value.toLocaleString(undefined, { notation: "compact" })
            }
            orientation={rtl ? "right" : "left"}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip
            content={({ active, payload, label }) => {
              if (!active || !payload?.length) return null;
              const val = payload[0].value as number;
              return (
                <div
                  dir={rtl ? "rtl" : "ltr"}
                  className="bg-background border border-border rounded-lg px-[10px] py-[6px] text-[12px] shadow-sm"
                >
                  {periodLabel}: {label}
                  <br />
                  <span className="font-medium">
                    {val.toLocaleString(undefined, {
                      maximumFractionDigits: 2,
                    })}
                    {unitLabel}
                  </span>
                </div>
              );
            }}
          />
          <Bar dataKey="quantity" fill={color} radius={[3, 3, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
