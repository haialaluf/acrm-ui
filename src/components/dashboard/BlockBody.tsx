import type { ReactNode } from "react";
import ColumnChart from "@/components/charts/ColumnChart";
import GoalProgress from "@/components/charts/GoalProgress";
import HourHeatmap from "@/components/charts/HourHeatmap";
import LineChart from "@/components/charts/LineChart";
import NumberTile from "@/components/charts/NumberTile";
import PieChart from "@/components/charts/PieChart";
import RankedBars from "@/components/charts/RankedBars";
import { useTranslation } from "@/hooks/useTranslation";
import { useValueFormatter } from "@/hooks/useValueFormatter";
import { useWorkspace } from "@/hooks/useWorkspace";
import { useSourceLabel } from "@/queries/useContactSources";
import {
  useDashboardPart,
  useDashboardTimezone,
  useIsComparable,
  type DashboardPart,
  type DashboardRow,
} from "@/queries/useDashboard";
import type { DashboardBlock, LeadFlow } from "@/supabase/client";
import { daysIn } from "@/utils/dashboardPeriod";
import { fill } from "@/utils/fill";
import { fieldOf } from "@/utils/leads";
import type { ValueFormat } from "@/utils/numbers";
import AccountStatus from "./AccountStatus";
import {
  hourCells,
  missingIn,
  namedParts,
  numberOf,
  timePoints,
} from "./blockData";
import { blockProblem, blockTitle, MEASURES } from "./catalog";

const CHANNELS: Record<string, string> = {
  whatsapp: "WhatsApp",
  instagram: "Instagram",
  facebook_messenger: "Messenger",
  email: "Email",
};

/** Before this the team's actions were not recorded. */
const FIRST_ACTION = "2026-12-24";

const DEFAULT_GOAL_DAYS = 30;

function usePartName(by: string | undefined) {
  const { translate: t } = useTranslation();
  const sourceLabel = useSourceLabel();

  return ({ key, label }: DashboardRow) => {
    if (key === null) return t("Not recorded");
    if (label) return label;
    if (by === "source") return sourceLabel(key);
    if (by === "channel") return t(CHANNELS[key] ?? key);
    if (by === "agent") return t("No longer in the team");
    if (by === "stage") return t("Deleted stage");
    return key;
  };
}

function useFormat(block: DashboardBlock, flow: LeadFlow | null): ValueFormat {
  const { currency } = useWorkspace();
  const { format } = MEASURES[block.measure];
  const isMoney =
    format === "money" ||
    (format === "field" &&
      flow &&
      fieldOf(flow, block.field ?? "")?.type === "money");
  if (isMoney) return { type: "money", currency };
  if (format === "percent") return { type: "percent" };
  return { type: "count" };
}

const Message = ({ children }: { children: ReactNode }) => (
  <p className="m-0 grow flex items-center justify-center text-center min-h-[72px] text-[13px] text-muted-foreground">
    {children}
  </p>
);

export default function BlockBody({
  block,
  flow,
  days,
}: {
  block: DashboardBlock;
  flow: LeadFlow | null;
  days: number;
}) {
  const { translate: t } = useTranslation();
  const problem = blockProblem(block, flow, days);
  const { data, isLoading, isError } = useDashboardPart(
    block,
    days,
    !problem && block.measure !== "health",
  );

  if (problem) return <Message>{t(problem)}</Message>;
  if (block.measure === "health") return <AccountStatus />;
  if (isError && !data) {
    return <Message>{t("Could not load the numbers")}</Message>;
  }
  return (
    <Drawing
      block={block}
      flow={flow}
      days={days}
      part={data}
      isLoading={isLoading}
    />
  );
}

function Drawing({
  block,
  flow,
  days,
  part,
  isLoading,
}: {
  block: DashboardBlock;
  flow: LeadFlow | null;
  days: number;
  part: DashboardPart | undefined;
  isLoading: boolean;
}) {
  const { translate: t, currentLanguage } = useTranslation();
  const timezone = useDashboardTimezone();
  const format = useFormat(block, flow);
  const nameOf = usePartName(block.by);
  const label = blockTitle(block, flow, t);
  const note = useNote(block, part);
  const footnote = note && (
    <p className="m-0 mt-[12px] text-[12px] text-muted-foreground">{note}</p>
  );
  const frame = { label, format, isLoading: isLoading || !part };
  const isTime = block.by === "day" || block.by === "hour";

  if (block.view === "number" || block.view === "goal") {
    return <OneNumber block={block} days={days} format={format} part={part} />;
  }

  if (block.view === "hours") {
    return <HourHeatmap {...frame} rows={part ? hourCells(part) : []} />;
  }

  const points =
    part && isTime ? timePoints(block, part, timezone, currentLanguage) : [];
  const parts =
    part && !isTime ? namedParts(block, part, nameOf, t("Other")) : [];

  if (block.view === "line" || block.view === "columns") {
    const Chart = block.view === "line" ? LineChart : ColumnChart;
    return (
      <>
        <Chart
          {...frame}
          rows={points}
          series={[{ id: "value", label, value: (point) => point.value }]}
          rowLabel={(point) => point.label}
          rowTitle={(point) => point.title}
        />
        {footnote}
      </>
    );
  }

  return (
    <>
      {block.view === "pie" ? (
        <PieChart {...frame} rows={parts} />
      ) : block.view === "ranking" ? (
        <RankedBars {...frame} rows={parts} max={Infinity} />
      ) : (
        <ValuesTable
          {...frame}
          rows={
            isTime
              ? points
                  .filter((point) => point.value)
                  .map(({ key, title, value }) => ({
                    id: key,
                    label: title,
                    value: value!,
                  }))
                  .reverse()
              : parts
          }
        />
      )}
      {footnote}
    </>
  );
}

/** What the numbers leave out. */
function useNote(block: DashboardBlock, part: DashboardPart | undefined) {
  const { translate: t, currentLanguage } = useTranslation();
  if (!part) return null;
  if (block.measure === "actions" && part.period.from < FIRST_ACTION) {
    return fill(t, "Recorded since {date}", {
      date: new Date(FIRST_ACTION).toLocaleDateString(currentLanguage),
    });
  }
  const missing = missingIn(part);
  return missing
    ? fill(t, "Not filled in for {n}", { n: missing.toLocaleString() })
    : null;
}

function OneNumber({
  block,
  days,
  format,
  part,
}: {
  block: DashboardBlock;
  days: number;
  format: ValueFormat;
  part: DashboardPart | undefined;
}) {
  const { translate: t } = useTranslation();
  const { full } = useValueFormatter(format);
  const note = useNote(block, part);
  const isComparable = useIsComparable(
    days,
    block.measure === "actions" ? FIRST_ACTION : undefined,
  );
  if (!part) return <div className="h-[30px]" role="status" />;

  const { value, before } = numberOf(block, part);
  const { more, isSum } = MEASURES[block.measure];

  if (block.view === "goal" && block.goal) {
    const periodDays = daysIn(part.period);
    // Only what is added up grows with the period.
    const isScaled =
      isSum &&
      block.measure !== "open_leads" &&
      periodDays !== DEFAULT_GOAL_DAYS;
    const goal = isScaled
      ? Math.round((block.goal * periodDays) / DEFAULT_GOAL_DAYS)
      : block.goal;
    return (
      <div>
        <GoalProgress value={value ?? 0} goal={goal} format={format} />
        {isScaled && (
          <p className="m-0 mt-[8px] text-[12px] text-muted-foreground">
            {fill(t, "A goal of {goal} for 30 days", {
              goal: full(block.goal),
            })}
          </p>
        )}
      </div>
    );
  }

  return (
    <NumberTile
      value={value}
      format={format}
      change={{
        before: isComparable ? before : null,
        as: format.type === "percent" ? "points" : "percent",
        more,
      }}
    >
      {note}
    </NumberTile>
  );
}

function ValuesTable({
  label,
  format,
  isLoading,
  rows,
}: {
  label: string;
  format: ValueFormat;
  isLoading: boolean;
  rows: { id: string; label: string; value: number }[];
}) {
  const { translate: t } = useTranslation();
  const { full } = useValueFormatter(format);
  if (isLoading || !rows.length) {
    return <Message>{isLoading ? null : t("No data")}</Message>;
  }
  return (
    <div className="max-h-[280px] overflow-y-auto">
      <table aria-label={label} className="w-full text-[14px] leading-[20px]">
        <tbody>
          {rows.map((row) => (
            <tr key={row.id} className="not-first:border-t border-border">
              <th
                scope="row"
                className="py-[8px] pe-[12px] text-start font-normal wrap-anywhere"
              >
                {row.label}
              </th>
              <td className="py-[8px] text-end tabular-nums font-semibold">
                {full(row.value)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
