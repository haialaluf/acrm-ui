export type LegendEntry = {
  label: string;
  color: string;
  /** `line` for a limit or a target, `dot` for a mark over a column. */
  shape?: "square" | "line" | "dot";
};

const SHAPE = {
  square: "w-[10px] h-[10px] rounded-[3px]",
  dot: "w-[8px] h-[8px] rounded-full",
  line: "w-[16px] h-0 border-t-2 border-dashed",
};

export function LegendMark({
  color,
  shape = "square",
}: Omit<LegendEntry, "label">) {
  return (
    <span
      className={`inline-block shrink-0 ${SHAPE[shape]}`}
      style={
        shape === "line" ? { borderColor: color } : { backgroundColor: color }
      }
    />
  );
}

export default function ChartLegend({ entries }: { entries: LegendEntry[] }) {
  if (!entries.length) return null;
  return (
    <ul className="m-0 p-0 list-none flex flex-wrap items-center gap-x-[14px] gap-y-[4px] text-[12px] text-muted-foreground mt-[10px]">
      {entries.map((entry) => (
        <li key={entry.label} className="inline-flex items-center gap-[6px]">
          <LegendMark color={entry.color} shape={entry.shape} />
          {entry.label}
        </li>
      ))}
    </ul>
  );
}
