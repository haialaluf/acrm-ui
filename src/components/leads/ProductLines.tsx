import { Minus, Plus, X } from "lucide-react";
import { useTranslation } from "@/hooks/useTranslation";
import { CURRENCY_SYMBOLS, useWorkspace } from "@/hooks/useWorkspace";
import { useProducts } from "@/queries/useProducts";
import type { LeadField } from "@/supabase/client";
import {
  addProduct,
  draftTotal,
  lineTotal,
  stepQuantity,
  type LineDraft,
} from "@/utils/deals";
import ProductPicker from "./ProductPicker";

const STEP =
  "w-[30px] h-full inline-flex items-center justify-center shrink-0 text-muted-foreground hover:bg-muted disabled:opacity-30";
const BOX =
  "h-[36px] rounded-[10px] border bg-background flex items-center overflow-hidden";

/** What was bought: a tap adds a product, and the amount adds itself up. */
export default function ProductLines({
  field,
  lines,
  onChange,
  invalid,
}: {
  field: LeadField;
  lines: LineDraft[];
  onChange: (lines: LineDraft[]) => void;
  invalid?: boolean;
}) {
  const { translate: t } = useTranslation();
  const { money, currency } = useWorkspace();
  const products = useProducts(field);
  const update = (id: string, patch: Partial<LineDraft>) =>
    onChange(lines.map((l) => (l.id === id ? { ...l, ...patch } : l)));
  const border = (isMissing: boolean) =>
    invalid && isMissing ? "border-destructive" : "border-border";

  return (
    <div className="flex flex-col gap-[10px]">
      <ProductPicker
        products={products}
        onPick={(product) => onChange(addProduct(lines, product))}
      />

      {lines.length > 0 && (
        <div className="rounded-xl border border-border">
          {lines.map((line) => {
            const { name } = line;
            return (
              <div
                key={line.id}
                className="flex flex-wrap items-center gap-x-[8px] gap-y-[6px] ps-[12px] pe-[4px] py-[8px] border-b border-border"
              >
                <div className="flex items-center basis-full min-w-0">
                  <span className="grow min-w-0 truncate text-[15px] font-medium">
                    {line.name}
                  </span>
                  <button
                    type="button"
                    title={t("Remove")}
                    aria-label={`${t("Remove")}: ${name}`}
                    onClick={() =>
                      onChange(lines.filter((l) => l.id !== line.id))
                    }
                    className="w-[32px] h-[32px] shrink-0 inline-flex items-center justify-center rounded-full text-muted-foreground hover:bg-muted"
                  >
                    <X className="w-[15px] h-[15px]" />
                  </button>
                </div>
                <div className={`${BOX} ${border(!(+line.quantity > 0))}`}>
                  <button
                    type="button"
                    aria-label={`${t("One less")}: ${name}`}
                    disabled={!(+line.quantity > 1)}
                    onClick={() => onChange(stepQuantity(lines, line.id, -1))}
                    className={STEP}
                  >
                    <Minus className="w-[13px] h-[13px]" />
                  </button>
                  <input
                    value={line.quantity}
                    onChange={(e) =>
                      update(line.id, { quantity: e.target.value })
                    }
                    inputMode="decimal"
                    aria-label={`${t("Quantity")}: ${name}`}
                    className="w-[34px] text-center text-[15px] outline-none bg-transparent"
                  />
                  <button
                    type="button"
                    aria-label={`${t("One more")}: ${name}`}
                    onClick={() => onChange(stepQuantity(lines, line.id, 1))}
                    className={STEP}
                  >
                    <Plus className="w-[13px] h-[13px]" />
                  </button>
                </div>
                <span className="text-muted-foreground">×</span>
                <label
                  className={`${BOX} gap-[4px] px-[10px] grow basis-[76px] max-w-[104px] ${border(!line.price.trim())}`}
                >
                  <span className="text-muted-foreground">
                    {CURRENCY_SYMBOLS[currency]}
                  </span>
                  <input
                    autoFocus={!line.price}
                    value={line.price}
                    onChange={(e) => update(line.id, { price: e.target.value })}
                    inputMode="decimal"
                    placeholder="0"
                    aria-label={`${t("Price")}: ${name}`}
                    className="grow min-w-0 text-[15px] outline-none bg-transparent"
                  />
                </label>
                <span className="ms-auto pe-[8px] text-[15px] tabular-nums">
                  {money(lineTotal(line))}
                </span>
              </div>
            );
          })}
          <div className="flex items-center justify-between px-[12px] py-[10px]">
            <span className="text-[14px] text-muted-foreground">
              {t("Total")}
            </span>
            <span className="text-[17px] font-semibold tabular-nums">
              {money(draftTotal(lines))}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
