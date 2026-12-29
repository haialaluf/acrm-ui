import type {
  LeadField,
  LeadFieldValue,
  LeadFlow,
  LeadPhase,
  LeadPipeline,
  LeadProduct,
  LeadProductLine,
} from "@/supabase/client";
import { fieldOf, uid } from "./leads";

/** A product line while it is being typed. */
export type LineDraft = {
  id: string;
  name: string;
  quantity: string;
  price: string;
};

/** A field's value while it is being edited. */
export type FieldDraft = string | LineDraft[];

export const toDraft = (
  value: LeadFieldValue | null | undefined,
): FieldDraft =>
  Array.isArray(value)
    ? value.map((line) => ({
        id: uid("l_"),
        name: line.name,
        quantity: String(line.quantity),
        price: String(line.price),
      }))
    : String(value ?? "");

const amountOf = (text: string) =>
  text.trim() ? Number(text.replaceAll(",", "")) : NaN;

const lineOf = ({ name, quantity, price }: LineDraft): LeadProductLine => ({
  name: name.trim(),
  quantity: amountOf(quantity),
  price: amountOf(price),
});

const isLineReady = (line: LineDraft) => {
  const { name, quantity, price } = lineOf(line);
  return !!name && quantity > 0 && price >= 0;
};

export const isBlank = (draft: FieldDraft | undefined) =>
  Array.isArray(draft) ? !draft.length : !draft?.trim();

/** Something was typed that cannot be saved as it is. */
export const isIncomplete = (draft: FieldDraft | undefined) =>
  Array.isArray(draft) && !draft.every(isLineReady);

/** What to save. Null clears the field. */
export const fromDraft = (
  draft: FieldDraft | undefined,
): LeadFieldValue | null => {
  if (isBlank(draft)) return null;
  return Array.isArray(draft) ? draft.map(lineOf) : draft!.trim();
};

export const isSameValue = (
  draft: FieldDraft | undefined,
  value: LeadFieldValue | null | undefined,
) =>
  JSON.stringify(fromDraft(draft)) ===
  JSON.stringify(fromDraft(toDraft(value)));

const roundMoney = (amount: number) => Math.round(amount * 100) / 100;

export const lineTotal = (line: LineDraft) => {
  const { quantity, price } = lineOf(line);
  return roundMoney(quantity * price) || 0;
};

export const draftTotal = (lines: LineDraft[]) =>
  roundMoney(lines.reduce((sum, line) => sum + lineTotal(line), 0));

const nameKey = (name: string) => name.trim().toLowerCase();

export const findProduct = (products: LeadProduct[], name: string) =>
  products.find((p) => nameKey(p.name) === nameKey(name));

export const findOption = (options: string[], name: string) =>
  options.find((option) => nameKey(option) === nameKey(name));

type ClosedLead = { pipeline: Pick<LeadPipeline, "fields" | "closed_at"> };

/** What a field held in every lead that has it, the latest deal first. */
const usedValues = (field: LeadField, leads: ClosedLead[]) =>
  leads
    .filter(({ pipeline }) => pipeline.fields[field.id])
    .sort((a, b) =>
      (b.pipeline.closed_at ?? "").localeCompare(a.pipeline.closed_at ?? ""),
    )
    .map(({ pipeline }) => pipeline.fields[field.id]);

/** The listed options and, about a deal, the others that were typed. */
export function knownOptions(field: LeadField, leads: ClosedLead[]): string[] {
  const listed = field.options ?? [];
  if (!field.deal) return listed;

  const known = new Map(listed.map((option) => [nameKey(option), option]));
  for (const value of usedValues(field, leads)) {
    const option = fieldValueText(value).trim();
    const key = nameKey(option);
    if (key && !known.has(key)) known.set(key, option);
  }
  return [...known.values()];
}

/** The listed products, then the others that were sold, the latest first and
 *  at the price they last went for. */
export function knownProducts(
  field: LeadField,
  leads: ClosedLead[],
): LeadProduct[] {
  const sold = usedValues(field, leads).flatMap((value) =>
    Array.isArray(value) ? value : [],
  );
  const known = new Map<string, LeadProduct>();
  for (const { name, price } of [...(field.products ?? []), ...sold]) {
    const key = nameKey(name);
    if (key && !known.has(key)) known.set(key, { name: name.trim(), price });
  }
  return [...known.values()];
}

/** Picking a product that is already listed adds one more of it. */
export function addProduct(lines: LineDraft[], product: LeadProduct) {
  const listed = lines.find((l) => l.name === product.name);
  if (listed) return stepQuantity(lines, listed.id, 1);
  return [
    ...lines,
    {
      id: uid("l_"),
      name: product.name,
      quantity: "1",
      price: product.price == null ? "" : String(product.price),
    },
  ];
}

export const stepQuantity = (lines: LineDraft[], id: string, by: 1 | -1) =>
  lines.map((line) =>
    line.id === id
      ? {
          ...line,
          quantity: String(Math.max(1, (amountOf(line.quantity) || 0) + by)),
        }
      : line,
  );

/** A field's value in words: products read as "2 × Cream, 1 × Pills". */
export const fieldValueText = (value: LeadFieldValue | null | undefined) =>
  Array.isArray(value)
    ? value.map((line) => `${line.quantity} × ${line.name}`).join(", ")
    : String(value ?? "");

export type DealFields = {
  products: LeadField | undefined;
  /** What the deal is worth: the sum of its products, when they are listed. */
  amount: LeadField | undefined;
  /** Asked when the deal is closed, without the products. */
  close: LeadField[];
  /** Followed up once it is closed. */
  after: LeadField[];
  /** The ones among `after` that move from one status to the next. */
  statuses: LeadField[];
  /** Every field above, by id. */
  ids: Set<string>;
};

/** The parts of a deal, or null for a business that does not record deals. */
export function dealFields(flow: LeadFlow | null | undefined) {
  if (!flow?.fields.some((f) => f.deal)) return null;

  const products = flow.fields.find((f) => f.type === "products");
  const amount = products?.total_field
    ? flow.fields.find((f) => f.id === products.total_field)
    : wonAmountField(flow);
  const after = flow.fields.filter((f) => f.deal === "after");
  return {
    products,
    amount,
    close: flow.fields.filter(
      (f) => f.deal === "close" && f !== products && f !== amount,
    ),
    after,
    statuses: after.filter((f) => f.type === "select" && f.options?.length),
    ids: new Set([
      ...flow.fields.filter((f) => f.deal).map((f) => f.id),
      ...(amount ? [amount.id] : []),
    ]),
  } satisfies DealFields;
}

/** The amount a lead is won with. */
export function wonAmountField(flow: LeadFlow) {
  const required = new Set(
    flow.stages.filter((s) => s.phase === "won").flatMap((s) => s.requires),
  );
  return flow.fields.find((f) => f.type === "money" && required.has(f.id));
}

/** What a deal is worth. Mirrors acrm-api `dashboard_flow_fields`, which also
 *  answers for a business that did not turn on the deal details. */
export function dealAmountField(flow: LeadFlow) {
  const total = flow.fields.find((f) => f.type === "products")?.total_field;
  if (total) return fieldOf(flow, total);

  const won = new Set(
    flow.stages.filter((s) => s.phase === "won").map((s) => s.id),
  );
  const asked = new Set(
    flow.outcomes
      .filter((o) => o.to_stage && won.has(o.to_stage))
      .flatMap((o) => o.asks),
  );
  return (
    wonAmountField(flow) ??
    flow.fields.find(
      (f) => f.type === "money" && (asked.has(f.id) || f.deal === "close"),
    )
  );
}

/**
 * What closing asks one person for: the required fields and whatever else is
 * worth recording about the deal. Listing the products gives their amount, so
 * the amount is not asked as well.
 */
export function closingFields(
  flow: LeadFlow,
  pipeline: Pick<LeadPipeline, "fields">,
  plan: { required: string[]; moving: boolean; to?: { phase: LeadPhase } },
) {
  const deal = dealFields(flow);
  if (!deal) return { required: plan.required, optional: [] };

  const { products, amount } = deal;
  const isWinning = plan.moving && plan.to?.phase === "won";
  const asksAmount =
    !!products && !!amount && plan.required.includes(amount.id);
  const required = plan.required.filter(
    (id) => !asksAmount || (id !== amount.id && id !== products.id),
  );
  if (asksAmount && isBlank(toDraft(pipeline.fields[amount.id]))) {
    required.unshift(products.id);
  }
  const offered = isWinning
    ? [...(products ? [products] : []), ...deal.close]
    : asksAmount
      ? [products]
      : [];
  return {
    required,
    optional: offered.map((f) => f.id).filter((id) => !required.includes(id)),
  };
}

/** How far along a status is. One that was typed is past the first option, and
 *  not known to be done. */
export function statusRank({ options = [] }: LeadField, value: string) {
  const at = options.indexOf(value);
  return at < 0 ? 0.5 : at;
}

/** The first option is what still has to be done, the last is all done. */
export function statusTone(field: LeadField, value: string) {
  if (!value) return "unset";
  const rank = statusRank(field, value);
  if (rank === 0) return "waiting";
  return rank === (field.options?.length ?? 0) - 1 ? "done" : "underway";
}
