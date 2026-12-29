import type { LeadField, LeadFlow } from "@/supabase/client";
import { wonAmountField } from "@/utils/deals";
import { uid } from "@/utils/leads";

/** Takes fields out of the flow and out of every place that asks for them. */
export function removeFields(flow: LeadFlow, ids: string[]): LeadFlow {
  const gone = new Set(ids);
  const kept = (list: string[]) => list.filter((id) => !gone.has(id));
  return {
    ...flow,
    fields: flow.fields.filter((f) => !gone.has(f.id)),
    stages: flow.stages.map((s) => ({ ...s, requires: kept(s.requires) })),
    outcomes: flow.outcomes.map((o) => ({ ...o, asks: kept(o.asks) })),
  };
}

export const isRequiredToWin = (flow: LeadFlow, fieldId: string) =>
  flow.stages.some((s) => s.phase === "won" && s.requires.includes(fieldId));

export const requireToWin = (
  flow: LeadFlow,
  fieldId: string,
  isRequired: boolean,
): LeadFlow => ({
  ...flow,
  stages: flow.stages.map((s) =>
    s.phase === "won"
      ? {
          ...s,
          requires: [
            ...s.requires.filter((id) => id !== fieldId),
            ...(isRequired ? [fieldId] : []),
          ],
        }
      : s,
  ),
});

/** Starts recording deals, with everything a shop that ships usually follows. */
export function startDeals(
  flow: LeadFlow,
  t: (text: string) => string,
): LeadFlow {
  const free = (id: string) =>
    flow.fields.some((f) => f.id === id) ? uid("f_") : id;
  const amount: LeadField = wonAmountField(flow) ?? {
    id: free("deal_amount"),
    label: t("Deal amount"),
    type: "money",
  };
  const paymentMethod = free("payment_method");
  const added: LeadField[] = [
    {
      id: free("products"),
      label: t("Products"),
      type: "products",
      deal: "close",
      products: [],
      total_field: amount.id,
    },
    ...(flow.fields.includes(amount) ? [] : [amount]),
    {
      id: paymentMethod,
      label: t("Payment method"),
      type: "select",
      options: [t("Credit card"), t("Cash"), t("Bit"), t("Bank transfer")],
      deal: "close",
    },
    {
      id: free("deal_description"),
      label: t("Description"),
      type: "long_text",
      deal: "close",
    },
    {
      id: free("payment_status"),
      label: t("Payment"),
      type: "select",
      options: [t("Waiting for payment"), t("Paid")],
      deal: "after",
    },
    {
      id: free("delivery_status"),
      label: t("Delivery"),
      type: "select",
      options: [t("Not sent yet"), t("On its way"), t("Handed over")],
      deal: "after",
    },
    {
      id: free("delivery_company"),
      label: t("Delivery company"),
      type: "text",
      deal: "after",
    },
    {
      id: free("delivery_fee"),
      label: t("Delivery fee"),
      type: "money",
      deal: "after",
    },
    {
      id: free("invoice_number"),
      label: t("Invoice number"),
      type: "text",
      deal: "after",
    },
    {
      id: free("deal_notes"),
      label: t("Payment and delivery notes"),
      type: "long_text",
      deal: "after",
    },
  ];
  return requireToWin(
    requireToWin(
      { ...flow, asks_address: true, fields: [...flow.fields, ...added] },
      amount.id,
      true,
    ),
    paymentMethod,
    true,
  );
}

export const stopDeals = (flow: LeadFlow): LeadFlow => ({
  ...removeFields(
    flow,
    flow.fields.flatMap((f) => (f.deal ? f.id : [])),
  ),
  asks_address: undefined,
});
