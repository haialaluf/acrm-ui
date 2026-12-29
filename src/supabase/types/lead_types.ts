import type { TemplateVariable } from "./automation_types";

export type LeadPhase = "new" | "open" | "won" | "lost";

export type LeadNextType = "call" | "whatsapp" | "followup" | "meeting";

export type LeadNextIn = "1h" | "1d" | "2d" | "3d" | "7d" | "ask" | "none";

export type LeadFieldType =
  | "text"
  | "long_text"
  | "number"
  | "money"
  | "select"
  | "date"
  | "products";

/** Something the business sells. Null when its price changes every time. */
export type LeadProduct = { name: string; price: number | null };

export type LeadProductLine = { name: string; quantity: number; price: number };

export type LeadFieldValue = string | number | LeadProductLine[];

export type LeadNext = { type: LeadNextType; at: string };

export type LeadStage = {
  id: string;
  name: string;
  phase: LeadPhase;
  hue: number | null;
  requires: string[];
};

export type LeadOutcomeTemplate = {
  id: string;
  name: string;
  variables?: TemplateVariable[];
  header_media?: string;
};

export type LeadOutcome = {
  id: string;
  label: string;
  icon: string;
  to_stage: string | null;
  counts_attempt: boolean;
  asks: string[];
  next_type: LeadNextType | null;
  next_in: LeadNextIn;
  template: LeadOutcomeTemplate | null;
};

export type LeadField = {
  id: string;
  label: string;
  type: LeadFieldType;
  options?: string[];
  form_keys?: string[];
  /** Part of the deal: asked when the lead is won, or kept up to date after. A
   *  choice kept after starts at its first option. */
  deal?: "close" | "after";
  /** What can be picked in a `products` field. */
  products?: LeadProduct[];
  /** The money field a `products` field adds up into. */
  total_field?: string;
};

export type LeadFlow = {
  max_attempts: number;
  stages: LeadStage[];
  outcomes: LeadOutcome[];
  fields: LeadField[];
  /** Winning a lead also asks where the customer lives. */
  asks_address?: boolean;
};

export type LeadPipeline = {
  stage: string | null;
  phase: LeadPhase;
  stage_since: string;
  closed_at: string | null;
  attempts: number;
  next: LeadNext | null;
  fields: Record<string, LeadFieldValue>;
  answers: Record<string, string>;
};

export type LeadChange = {
  pipeline: LeadPipeline;
  previous: LeadPipeline;
  /** The history row this change wrote, if it wrote one. */
  event_id?: string | null;
};

export type BulkLeadChange = {
  contact_id: string;
  leadgen_id: string;
  /** The contact had no lead, so this change opened one. */
  opened: boolean;
} & LeadChange;

export type BulkLeadResult = {
  changes: BulkLeadChange[];
  /** Contacts a next step could not apply to: no open lead. */
  skipped: string[];
};
