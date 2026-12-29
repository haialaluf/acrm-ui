export type DashboardView =
  | "number"
  | "goal"
  | "line"
  | "columns"
  | "ranking"
  | "pie"
  | "hours"
  | "table"
  | "status";

export type DashboardBlock = {
  id: string;
  measure: string;
  /** A fixed breakdown, or one of the organization's own: `field:<id>` for a
   *  field of the lead flow, `answer:<key>` for a form question. */
  by?: string;
  /** What `field_total` adds up. */
  field?: string;
  view: DashboardView;
  size: 1 | 2 | 4;
  title?: string;
  /** For 30 days, scaled to the period on screen. */
  goal?: number;
  include_imported?: boolean;
};

export type Dashboard = { id: string; blocks: DashboardBlock[] };
