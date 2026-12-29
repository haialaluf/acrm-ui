import { useState } from "react";
import { AutoComplete, ConfigProvider } from "antd";
import { Plus } from "lucide-react";
import { selectTokens } from "@/components/antdTokens";
import { useTranslation } from "@/hooks/useTranslation";
import { useWorkspace } from "@/hooks/useWorkspace";
import type { LeadProduct } from "@/supabase/client";
import { findProduct } from "@/utils/deals";
import { Chip } from "./LeadBits";

/** As many as can be told apart at a glance. The rest are found by typing. */
const MAX_CHIPS = 6;

/** Picks a product by a tap or by typing. A name nobody sold before is added
 *  as it is, the way a new tag is. */
export default function ProductPicker({
  products,
  onPick,
}: {
  products: LeadProduct[];
  onPick: (product: LeadProduct) => void;
}) {
  const { translate: t } = useTranslation();
  const { money } = useWorkspace();
  const [search, setSearch] = useState("");
  const typed = search.trim();
  const matches = products.filter((p) =>
    p.name.toLowerCase().includes(typed.toLowerCase()),
  );
  const pick = (name: string) => {
    onPick(findProduct(products, name) ?? { name, price: null });
    setSearch("");
  };

  return (
    <div className="flex flex-col gap-[8px]">
      {products.length > 0 && (
        <div className="flex flex-wrap gap-[6px]">
          {products.slice(0, MAX_CHIPS).map((product) => (
            <Chip key={product.name} onClick={() => onPick(product)}>
              <Plus className="w-[13px] h-[13px]" />
              {product.name}
              {product.price != null && (
                <span className="text-muted-foreground">
                  {money(product.price)}
                </span>
              )}
            </Chip>
          ))}
        </div>
      )}
      <ConfigProvider theme={{ components: { Select: selectTokens } }}>
        <AutoComplete
          value={search}
          onSearch={setSearch}
          onSelect={pick}
          onBlur={() => typed && pick(typed)}
          filterOption={false}
          defaultActiveFirstOption
          placeholder={t("Search or add a new product")}
          aria-label={t("Add a product")}
          className="w-full"
          style={{ height: 38 }}
          options={[
            ...matches.map(({ name, price }) => ({
              value: name,
              label: price == null ? name : `${name} · ${money(price)}`,
            })),
            ...(typed && !findProduct(products, typed)
              ? [
                  {
                    value: typed,
                    label: (
                      <span className="flex items-center gap-[6px] min-w-0">
                        <Plus className="w-[13px] h-[13px] shrink-0" />
                        <span className="truncate">{typed}</span>
                        <span className="shrink-0 text-muted-foreground">
                          {t("New product")}
                        </span>
                      </span>
                    ),
                  },
                ]
              : []),
          ]}
        />
      </ConfigProvider>
    </div>
  );
}
