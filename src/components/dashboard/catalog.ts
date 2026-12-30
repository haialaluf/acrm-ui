import {
  Activity,
  BadgeCheck,
  ChartBarDecreasing,
  ChartColumn,
  ChartLine,
  ChartPie,
  CircleX,
  Coins,
  Grid3x3,
  Hash,
  HeartPulse,
  Inbox,
  Package,
  Percent,
  ReceiptText,
  Send,
  Sigma,
  Table,
  Target,
  Trophy,
  UserPlus,
  Users,
  type LucideIcon,
} from "lucide-react";
import type {
  DashboardBlock,
  DashboardView,
  LeadField,
  LeadFlow,
} from "@/supabase/client";
import { dealAmountField } from "@/utils/deals";
import { fill } from "@/utils/fill";
import { fieldOf } from "@/utils/leads";

type T = (text: string) => string;

export type MeasureGroup = "Leads" | "Deals" | "Team" | "Messages" | "Accounts";

export const MEASURE_GROUPS: MeasureGroup[] = [
  "Leads",
  "Deals",
  "Team",
  "Messages",
  "Accounts",
];

type Measure = {
  /** English source string - the i18n key, like every label here. */
  label: string;
  group: MeasureGroup;
  icon: LucideIcon;
  format: "count" | "money" | "percent" | "field";
  /** Which breakdowns acrm-api `dashboard_leads` / `dashboard_messages` know. */
  by: string[];
  /** Parts add up to the whole. Not so for a share, an average or a highest. */
  isSum: boolean;
  /** Going up is `good` unless said otherwise. */
  more?: "bad" | "neutral";
  needs?: "amount" | "products";
};

const TIME = ["day", "hour", "weekday_hour"];

export const MEASURES: Record<string, Measure> = {
  leads: {
    label: "New leads",
    group: "Leads",
    icon: UserPlus,
    format: "count",
    by: [...TIME, "source", "stage", "agent", "own"],
    isSum: true,
  },
  open_leads: {
    label: "Leads in progress now",
    group: "Leads",
    icon: Users,
    format: "count",
    by: ["stage", "source", "agent", "own"],
    isSum: true,
    more: "neutral",
  },
  conversion: {
    label: "Closing rate",
    group: "Leads",
    icon: Percent,
    format: "percent",
    by: ["source", "agent", "own"],
    isSum: false,
  },
  lost: {
    label: "Leads that did not close",
    group: "Leads",
    icon: CircleX,
    format: "count",
    by: ["day", "source", "stage", "agent", "own"],
    isSum: true,
    more: "bad",
  },
  deals: {
    label: "Closed deals",
    group: "Deals",
    icon: BadgeCheck,
    format: "count",
    by: [...TIME, "product", "agent", "source", "own"],
    isSum: true,
  },
  revenue: {
    label: "Sales amount",
    group: "Deals",
    icon: Coins,
    format: "money",
    by: [...TIME, "product", "agent", "source", "own"],
    isSum: true,
    needs: "amount",
  },
  average_deal: {
    label: "Average deal",
    group: "Deals",
    icon: Sigma,
    format: "money",
    by: ["agent", "source", "own"],
    isSum: false,
    needs: "amount",
  },
  largest_deal: {
    label: "Largest deal",
    group: "Deals",
    icon: Trophy,
    format: "money",
    by: ["agent", "source", "own"],
    isSum: false,
    needs: "amount",
  },
  units: {
    label: "Units sold",
    group: "Deals",
    icon: Package,
    format: "count",
    by: ["day", "product", "agent", "source", "own"],
    isSum: true,
    needs: "products",
  },
  field_total: {
    label: "Total of a field",
    group: "Deals",
    icon: Sigma,
    format: "field",
    by: ["day", "source", "agent", "own"],
    isSum: true,
  },
  field_highest: {
    label: "Highest of a field",
    group: "Deals",
    icon: Trophy,
    format: "field",
    by: ["source", "agent", "own"],
    isSum: false,
  },
  actions: {
    label: "Team activity",
    group: "Team",
    icon: Activity,
    format: "count",
    by: [...TIME, "outcome", "agent"],
    isSum: true,
  },
  sent: {
    label: "Messages sent",
    group: "Messages",
    icon: Send,
    format: "count",
    by: [...TIME, "channel", "agent"],
    isSum: true,
    more: "neutral",
  },
  received: {
    label: "Messages received",
    group: "Messages",
    icon: Inbox,
    format: "count",
    by: [...TIME, "channel"],
    isSum: true,
  },
  health: {
    label: "Account status",
    group: "Accounts",
    icon: HeartPulse,
    format: "count",
    by: [],
    isSum: false,
  },
  meta_cost: {
    label: "Estimated WhatsApp cost (Meta)",
    group: "Accounts",
    icon: ReceiptText,
    format: "money",
    by: [],
    isSum: true,
  },
};

const BY_LABELS: Record<string, string> = {
  hour: "Hour of the day",
  weekday_hour: "Day and hour",
  source: "Source",
  stage: "Stage",
  agent: "Handled by",
  product: "Product",
  outcome: "Call outcome",
  channel: "Channel",
};

const CLOSED_MEASURES = [
  "deals",
  "revenue",
  "average_deal",
  "largest_deal",
  "units",
];

export const VIEWS: Record<DashboardView, { label: string; icon: LucideIcon }> =
  {
    number: { label: "Number", icon: Hash },
    goal: { label: "Against a goal", icon: Target },
    line: { label: "Line", icon: ChartLine },
    columns: { label: "Columns", icon: ChartColumn },
    ranking: { label: "Ranking", icon: ChartBarDecreasing },
    pie: { label: "Pie", icon: ChartPie },
    hours: { label: "Hours map", icon: Grid3x3 },
    table: { label: "Table", icon: Table },
    status: { label: "Status", icon: HeartPulse },
  };

export const isMessages = (measure: string) =>
  MEASURES[measure]?.group === "Messages";

/** Blocks that load by themselves, not from the dashboard's numbers. */
export const isAboutAccounts = (measure: string) =>
  MEASURES[measure]?.group === "Accounts";

const isAboutLeads = (measure: string) =>
  !isMessages(measure) && !isAboutAccounts(measure);

/** Leads come in, and are counted, before there are stages to move them in. */
const needsFlow = ({ measure, by }: Pick<DashboardBlock, "measure" | "by">) =>
  isAboutLeads(measure) &&
  (measure !== "leads" || by === "stage" || !!by?.startsWith("field:"));

/** Free text and numbers give a part of their own to almost every lead. */
const canBreakDown = ({ type }: LeadField) =>
  type === "select" || type === "text";

const canAddUp = ({ type }: LeadField) => type === "money" || type === "number";

/** A choice in the "What to measure" list: a field is chosen with its sum. */
export const measureKey = ({ measure, field }: DashboardBlock) =>
  field && MEASURES[measure]?.format === "field"
    ? `${measure}|${field}`
    : measure;

export function fromMeasureKey(key: string) {
  const [measure, field] = key.split("|");
  return { measure, field };
}

export function measureLabel(
  { measure, field }: DashboardBlock,
  flow: LeadFlow | null,
  t: T,
) {
  const label = field && flow && fieldOf(flow, field)?.label;
  if (!label) return t(MEASURES[measure]?.label ?? measure);
  return fill(
    t,
    measure === "field_total" ? "Total: {name}" : "Highest: {name}",
    {
      name: label,
    },
  );
}

/** What can be measured in this organization, in groups. */
export function measureOptions(flow: LeadFlow | null, t: T) {
  const amount = flow && dealAmountField(flow);
  const hasProducts = flow?.fields.some((f) => f.type === "products");

  return MEASURE_GROUPS.map((group) => ({
    group,
    options: Object.entries(MEASURES)
      .filter(
        ([id, one]) =>
          one.group === group &&
          (flow || !needsFlow({ measure: id })) &&
          (one.needs !== "amount" || amount) &&
          (one.needs !== "products" || hasProducts),
      )
      .flatMap(([measure, one]) => {
        if (one.format !== "field") {
          return [{ key: measure, label: t(one.label) }];
        }
        // The deal amount already has measures of its own.
        return flow!.fields
          .filter((f) => canAddUp(f) && f.id !== amount?.id)
          .map((f) => {
            const block = { measure, field: f.id } as DashboardBlock;
            return {
              key: measureKey(block),
              label: measureLabel(block, flow, t),
            };
          });
      }),
  })).filter(({ options }) => options.length > 0);
}

export function byLabel(
  { measure, by }: DashboardBlock,
  flow: LeadFlow | null,
  t: T,
) {
  if (!by) return "";
  if (by.startsWith("answer:")) return by.slice(7).replaceAll("_", " ");
  if (by.startsWith("field:")) {
    return (flow && fieldOf(flow, by.slice(6))?.label) || t("Deleted field");
  }
  if (by === "agent") {
    if (CLOSED_MEASURES.includes(measure)) return t("Who closed");
    if (isMessages(measure)) return t("Who sent");
    if (measure === "actions") return t("Who did it");
  }
  return t(BY_LABELS[by] ?? by);
}

/** What the number can be broken down by, in groups. */
export function byOptions(
  block: DashboardBlock,
  flow: LeadFlow | null,
  questions: string[],
  t: T,
) {
  const { by: allowed = [] } = MEASURES[block.measure] ?? {};
  const hasProducts = flow?.fields.some((f) => f.type === "products");
  const option = (by: string) => ({
    key: by,
    label: by === "day" ? t("Over time") : byLabel({ ...block, by }, flow, t),
  });
  const hasOwn = allowed.includes("own");

  return [
    {
      label: t("Date and time"),
      options: allowed.filter((by) => TIME.includes(by)).map(option),
    },
    {
      label: t("Details"),
      options: allowed
        .filter(
          (by) =>
            !TIME.includes(by) &&
            by !== "own" &&
            (by !== "product" || hasProducts) &&
            (flow || !needsFlow({ measure: block.measure, by })),
        )
        .map(option),
    },
    {
      label: t("Your fields"),
      options:
        hasOwn && flow
          ? flow.fields.filter(canBreakDown).map((f) => option(`field:${f.id}`))
          : [],
    },
    {
      label: t("Form answers"),
      options: hasOwn ? questions.map((q) => option(`answer:${q}`)) : [],
    },
  ].filter(({ options }) => options.length > 0);
}

export function blockTitle(block: DashboardBlock, flow: LeadFlow | null, t: T) {
  if (block.title) return block.title;
  const what = measureLabel(block, flow, t);
  if (!block.by) return what;
  if (block.by === "day") return fill(t, "{what} over time", { what });
  const by = byLabel(block, flow, t);
  // Often a whole sentence, which does not read well after "by".
  if (block.by.startsWith("answer:")) return `${what}: ${by}`;
  return fill(t, "{what} by {by}", {
    what,
    by: isOwn(block.by) ? by : by.toLowerCase(),
  });
}

export function viewsOf({ measure, by }: DashboardBlock): DashboardView[] {
  if (measure === "health") return ["status"];
  if (measure === "meta_cost") return ["table"];
  if (!by) return ["number", "goal"];
  if (by === "day") return ["line", "columns", "table"];
  if (by === "hour") return ["columns", "table"];
  if (by === "weekday_hour") return ["hours"];
  return MEASURES[measure]?.isSum
    ? ["ranking", "pie", "table"]
    : ["ranking", "table"];
}

const isOwn = (by: string) => /^(field|answer):/.test(by);

const isAllowedBy = ({ measure, by }: DashboardBlock) => {
  const { by: allowed } = MEASURES[measure];
  if (!by) return true;
  return isOwn(by) ? allowed.includes("own") : allowed.includes(by);
};

/** Keeps the parts of a block that still go together after one was changed.
 *  Also for one that was saved through the API, which checks less. */
export function fitBlock(block: DashboardBlock): DashboardBlock {
  if (!MEASURES[block.measure]) return block;
  const by = isAllowedBy(block) ? block.by : undefined;
  const views = viewsOf({ ...block, by });
  const { field, goal, include_imported, ...rest } = block;
  const view = views.includes(block.view) ? block.view : views[0];
  return {
    ...rest,
    by,
    view,
    ...(MEASURES[block.measure].format === "field" && { field }),
    ...(view === "goal" && { goal }),
    ...(canIncludeImported(block) && include_imported && { include_imported }),
  };
}

export const canIncludeImported = ({ measure }: DashboardBlock) =>
  isAboutLeads(measure) && !["open_leads", "actions"].includes(measure);

const LONGEST_FOR_READING = 90;

/** Why a block has nothing to show, whatever the data is. */
export function blockProblem(
  block: DashboardBlock,
  flow: LeadFlow | null,
  days: number,
): string | null {
  const measure = MEASURES[block.measure];
  if (!measure) return "This block is not supported in this version.";
  if (block.measure === "health") return null;

  if (isAboutLeads(block.measure)) {
    if (!flow) {
      return needsFlow(block) ? "The sales stages are not set up yet." : null;
    }
    const fieldIds = [
      measure.format === "field" ? (block.field ?? "") : null,
      block.by?.startsWith("field:") ? block.by.slice(6) : null,
    ];
    if (fieldIds.some((id) => id !== null && !fieldOf(flow, id))) {
      return "The field this block uses was deleted. Edit the block to choose another one.";
    }
    if (measure.needs === "amount" && !dealAmountField(flow)) {
      return "The deal amount is not part of the sales process yet.";
    }
    const usesProducts = measure.needs === "products" || block.by === "product";
    if (usesProducts && !flow.fields.some((f) => f.type === "products")) {
      return "Products are not part of the sales process yet.";
    }
  }
  if (
    (block.measure === "meta_cost" ||
      (isMessages(block.measure) && block.by === "agent")) &&
    days > LONGEST_FOR_READING
  ) {
    return "Available for up to 90 days.";
  }
  return null;
}

export const newBlockId = () => crypto.randomUUID().slice(0, 8);
