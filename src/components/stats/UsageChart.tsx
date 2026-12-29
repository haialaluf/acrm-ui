import ColumnChart from "@/components/charts/ColumnChart";
import type { ValueFormat } from "@/utils/numbers";

type UsageRow = {
  period: string;
  quantity: number;
};

export default function UsageChart({
  data,
  name,
  unit,
  periodLabel,
  formatLabel,
}: {
  data: UsageRow[];
  /** What is counted. */
  name: string;
  unit: string;
  periodLabel: string;
  formatLabel: (period: string) => string;
}) {
  const format: ValueFormat = {
    type: "count",
    digits: 2,
    unit: unit === "count" ? undefined : unit.toUpperCase(),
  };

  return (
    <ColumnChart
      label={name}
      height={160}
      rows={data}
      series={[{ id: "quantity", label: name, value: (row) => row.quantity }]}
      format={format}
      rowLabel={(row) => formatLabel(row.period)}
      rowTitle={(row) => `${periodLabel}: ${formatLabel(row.period)}`}
    />
  );
}
