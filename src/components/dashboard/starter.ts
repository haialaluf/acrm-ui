import type { DashboardBlock, LeadFlow } from "@/supabase/client";
import { dealAmountField } from "@/utils/deals";
import { fitBlock, newBlockId } from "./catalog";

type Draft = Omit<DashboardBlock, "id">;

const number = (measure: string): Draft => ({
  measure,
  view: "number",
  size: 1,
});
const half = (
  measure: string,
  by: string,
  view: DashboardBlock["view"],
): Draft => ({ measure, by, view, size: 2 });

/** The choice filled in when a lead is lost, such as the reason. */
function lostReasonField(flow: LeadFlow) {
  const lost = flow.stages.filter((s) => s.phase === "lost");
  const lostIds = new Set(lost.map((s) => s.id));
  const asked = new Set([
    ...lost.flatMap((s) => s.requires),
    ...flow.outcomes
      .filter((o) => o.to_stage && lostIds.has(o.to_stage))
      .flatMap((o) => o.asks),
  ]);
  return flow.fields.find((f) => f.type === "select" && asked.has(f.id));
}

/** What an organization sees until it builds its own: whatever its sales
 *  process and channels can already fill. */
export function starterBlocks(
  flow: LeadFlow | null,
  hasLeads: boolean,
  hasMessages: boolean,
): DashboardBlock[] {
  const lostReason = flow && lostReasonField(flow);
  const hasProducts = flow?.fields.some((f) => f.type === "products");

  const numbers = [
    ...(flow
      ? [
          number("leads"),
          number("deals"),
          number(dealAmountField(flow) ? "revenue" : "open_leads"),
          number("conversion"),
        ]
      : []),
    ...(!flow && hasLeads ? [{ ...number("leads"), size: 2 as const }] : []),
    ...(!flow && hasMessages
      ? [number("received"), number("sent")].map((block) => ({
          ...block,
          size: hasLeads ? (1 as const) : (2 as const),
        }))
      : []),
  ];
  const charts = [
    ...(flow
      ? [
          half("leads", "day", "columns"),
          half("deals", "agent", "ranking"),
          ...(hasProducts ? [half("units", "product", "ranking")] : []),
          ...(lostReason
            ? [half("lost", `field:${lostReason.id}`, "pie")]
            : []),
          half("leads", "source", "pie"),
          half("leads", "weekday_hour", "hours"),
          half("actions", "outcome", "ranking"),
        ]
      : hasLeads
        ? [half("leads", "day", "columns"), half("leads", "source", "pie")]
        : []),
    ...(hasMessages
      ? [
          half("received", "day", "line"),
          ...(flow
            ? []
            : [
                half("sent", "channel", "ranking"),
                half("received", "weekday_hour", "hours"),
              ]),
        ]
      : []),
    { measure: "health", view: "status", size: 2 } as Draft,
  ];
  if (charts.length % 2) charts[charts.length - 1].size = 4;

  return [...numbers, ...charts].map((block, i) => ({
    ...block,
    id: `ready-${i}`,
  }));
}

/** Ready-made blocks to add, by what a business usually asks. */
export const READY_BLOCKS: { group: string; blocks: Draft[] }[] = [
  {
    group: "Deals",
    blocks: [
      number("revenue"),
      half("units", "product", "ranking"),
      half("revenue", "agent", "ranking"),
      half("deals", "weekday_hour", "hours"),
    ],
  },
  {
    group: "Leads",
    blocks: [
      half("leads", "day", "columns"),
      half("leads", "source", "pie"),
      half("conversion", "source", "ranking"),
      half("open_leads", "stage", "ranking"),
    ],
  },
  { group: "Team", blocks: [half("actions", "agent", "ranking")] },
  {
    group: "Messages",
    blocks: [
      number("sent"),
      half("received", "hour", "columns"),
      half("sent", "agent", "ranking"),
    ],
  },
  {
    group: "Accounts",
    blocks: [
      { measure: "health", view: "status", size: 2 },
      { measure: "meta_cost", view: "table", size: 2 },
    ],
  },
];

export const addedBlock = (block: Draft): DashboardBlock =>
  fitBlock({ ...block, id: newBlockId() });
