import { useState } from "react";
import { Check, Search } from "lucide-react";
import BottomSheet from "@/components/BottomSheet";
import SheetActions from "@/components/SheetActions";
import { useTranslation } from "@/hooks/useTranslation";

export type SheetOption = {
  value: string;
  label: string;
  count?: number;
  disabled?: boolean;
};

/** About where the options stop fitting on one screen. */
const SEARCH_FROM = 25;

/** Choosing several options on a phone. Each choice applies at once. */
export default function OptionsSheet({
  title,
  options,
  value,
  onChange,
  onClose,
}: {
  title: string;
  options: SheetOption[];
  value: string[];
  onChange: (value: string[]) => void;
  onClose: () => void;
}) {
  const { translate: t } = useTranslation();
  const [query, setQuery] = useState("");
  const hasSearch = options.length >= SEARCH_FROM;
  const wanted = query.trim().toLowerCase();
  const found = options.filter((o) => o.label.toLowerCase().includes(wanted));

  return (
    <BottomSheet
      isTall
      title={title}
      onClose={onClose}
      footer={
        <SheetActions
          canClear={value.length > 0}
          onClear={() => onChange([])}
          doneLabel={t("Done")}
          onDone={onClose}
        />
      }
    >
      {hasSearch && (
        <label className="sticky top-0 z-10 flex items-center gap-[10px] border-b border-border bg-card px-[18px]">
          <Search className="h-[18px] w-[18px] shrink-0 text-muted-foreground" />
          <input
            type="search"
            enterKeyHint="search"
            aria-label={t("Search")}
            placeholder={t("Search")}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="h-[48px] min-w-0 flex-1 bg-transparent text-[16px] outline-none"
          />
        </label>
      )}
      <div
        className={`flex flex-wrap content-start gap-[8px] p-[16px] ${hasSearch ? "min-h-[50dvh]" : ""}`}
      >
        {found.map((option) => {
          const checked = value.includes(option.value);
          return (
            <button
              key={option.value}
              type="button"
              role="checkbox"
              aria-checked={checked}
              disabled={option.disabled}
              onClick={() =>
                onChange(
                  checked
                    ? value.filter((v) => v !== option.value)
                    : [...value, option.value],
                )
              }
              className={`flex h-[44px] max-w-full items-center gap-[8px] rounded-full border px-[14px] text-[15px] disabled:opacity-40 ${
                checked
                  ? "border-primary bg-accent text-accent-foreground solid:bg-primary solid:text-primary-foreground"
                  : "border-border bg-background text-foreground active:bg-muted solid:border-input"
              }`}
            >
              {checked && <Check className="h-[16px] w-[16px] shrink-0" />}
              <span className="truncate">{option.label}</span>
              {option.count != null && (
                <span className="text-[13px] text-muted-foreground solid:text-inherit">
                  {option.count}
                </span>
              )}
            </button>
          );
        })}
        {!found.length && (
          <p className="w-full py-[24px] text-center text-[15px] text-muted-foreground">
            {t("No results")}
          </p>
        )}
      </div>
    </BottomSheet>
  );
}
