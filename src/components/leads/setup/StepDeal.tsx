import { Trash2 } from "lucide-react";
import { inputClass } from "@/components/automations/Fields";
import Checkbox from "@/components/Checkbox";
import Switch from "@/components/Switch";
import { useTranslation } from "@/hooks/useTranslation";
import { CURRENCY_SYMBOLS, useWorkspace } from "@/hooks/useWorkspace";
import type { LeadField, LeadFlow, LeadProduct } from "@/supabase/client";
import { dealFields } from "@/utils/deals";
import { uid } from "@/utils/leads";
import {
  isRequiredToWin,
  removeFields,
  requireToWin,
  startDeals,
  stopDeals,
} from "./dealSetup";
import {
  AddRow,
  Card,
  FieldRow,
  SectionTitle,
  type SetFlow,
} from "./SetupSteps";

function CardTitle({ title, hint }: { title: string; hint: string }) {
  return (
    <div className="px-[16px] py-[12px] border-b border-border">
      <div className="text-[15px] font-semibold">{title}</div>
      <div className="text-[13px] text-muted-foreground">{hint}</div>
    </div>
  );
}

function Products({
  products,
  onChange,
}: {
  products: LeadProduct[];
  onChange: (products: LeadProduct[]) => void;
}) {
  const { translate: t } = useTranslation();
  const { currency } = useWorkspace();
  const update = (at: number, patch: Partial<LeadProduct>) =>
    onChange(products.map((p, i) => (i === at ? { ...p, ...patch } : p)));

  return (
    <>
      {products.map((product, i) => (
        <div
          key={i}
          className="flex items-center gap-[10px] px-[14px] py-[10px] border-b border-border"
        >
          <input
            value={product.name}
            onChange={(e) => update(i, { name: e.target.value })}
            placeholder={t("Product name")}
            aria-label={t("Product name")}
            className={inputClass + " grow min-w-0"}
          />
          <span className="shrink-0 text-muted-foreground">
            {CURRENCY_SYMBOLS[currency]}
          </span>
          <input
            type="number"
            min={0}
            step="any"
            value={product.price ?? ""}
            onChange={(e) =>
              update(i, {
                price: e.target.value === "" ? null : Number(e.target.value),
              })
            }
            placeholder={t("Changes")}
            aria-label={`${t("Price")}: ${product.name}`}
            className={inputClass + " !w-[110px] shrink-0"}
          />
          <button
            type="button"
            title={t("Delete")}
            aria-label={`${t("Delete")}: ${product.name}`}
            onClick={() => onChange(products.filter((_, at) => at !== i))}
            className="p-[6px] rounded-full shrink-0 text-muted-foreground hover:bg-muted"
          >
            <Trash2 className="w-[15px] h-[15px]" />
          </button>
        </div>
      ))}
      <AddRow
        label={t("Add a product")}
        onClick={() => onChange([...products, { name: "", price: null }])}
      />
    </>
  );
}

/** What is recorded when someone buys, and what is followed up afterwards. */
export default function StepDeal({
  flow,
  setFlow,
}: {
  flow: LeadFlow;
  setFlow: SetFlow;
}) {
  const { translate: t } = useTranslation();
  const deal = dealFields(flow);
  const update = (id: string, patch: Partial<LeadField>) =>
    setFlow({
      ...flow,
      fields: flow.fields.map((f) => (f.id === id ? { ...f, ...patch } : f)),
    });
  const add = (when: "close" | "after") =>
    setFlow({
      ...flow,
      fields: [
        ...flow.fields,
        { id: uid("f_"), label: "", type: "text", deal: when },
      ],
    });
  const row = (field: LeadField, children?: React.ReactNode) => (
    <FieldRow
      key={field.id}
      field={field}
      onChange={(patch) => update(field.id, patch)}
      onRemove={() => setFlow(removeFields(flow, [field.id]))}
    >
      {children}
    </FieldRow>
  );

  return (
    <div>
      <SectionTitle
        title={t("Deal")}
        sub={t(
          "What is recorded when someone buys: what they bought, how they pay, and what is left to do until it is paid and delivered.",
        )}
      />
      <div className="flex flex-col gap-[14px]">
        <Card className="flex items-center gap-[12px] px-[16px] py-[14px]">
          <Switch
            checked={!!deal}
            onCheckedChange={(isOn) =>
              setFlow(isOn ? startDeals(flow, t) : stopDeals(flow))
            }
          />
          <span className="text-[15px]">
            {t("Record the details of every deal")}
          </span>
        </Card>

        {deal && (
          <>
            {deal.products && (
              <Card>
                <CardTitle
                  title={t("Products")}
                  hint={t(
                    "Not a must: a new product can be typed while closing a deal, and it is offered from then on. The price here is only a starting point, and can be changed in every deal.",
                  )}
                />
                <Products
                  products={deal.products.products ?? []}
                  onChange={(products) =>
                    update(deal.products!.id, { products })
                  }
                />
              </Card>
            )}

            <Card>
              <CardTitle
                title={t("Asked when closing")}
                hint={t(
                  "Keep it short, so closing a deal stays quick. In a choice, a missing option can be typed while closing.",
                )}
              />
              {deal.close.map((field) => {
                const isRequired = isRequiredToWin(flow, field.id);
                return row(
                  field,
                  <label
                    className={`flex items-center gap-[8px] text-[13px] cursor-pointer w-fit ${field.type === "select" ? "" : "min-h-[34px]"}`}
                  >
                    <Checkbox
                      checked={isRequired}
                      onChange={() =>
                        setFlow(requireToWin(flow, field.id, !isRequired))
                      }
                    />
                    {t("Required")}
                  </label>,
                );
              })}
              <AddRow label={t("Add field")} onClick={() => add("close")} />
              <label className="flex items-center gap-[12px] px-[16px] py-[12px] border-t border-border text-[14px]">
                <Switch
                  checked={!!flow.asks_address}
                  onCheckedChange={(asks_address) =>
                    setFlow({ ...flow, asks_address })
                  }
                />
                {t("Also ask for the customer's address")}
              </label>
            </Card>

            <Card>
              <CardTitle
                title={t("Followed up after closing")}
                hint={t(
                  "In a choice, the first option is what is still left to do and the last is done. Every new deal starts at the first. Other statuses can be typed while working.",
                )}
              />
              {deal.after.map((field) => row(field))}
              <AddRow label={t("Add field")} onClick={() => add("after")} />
            </Card>
          </>
        )}
      </div>
    </div>
  );
}
