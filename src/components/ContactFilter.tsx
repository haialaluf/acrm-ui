import { useMemo, useState, type ReactNode } from "react";
import { Collapse, ConfigProvider, Input } from "antd";
import { ChevronDown, Search, SlidersHorizontal, X } from "lucide-react";
import { useIsMobile } from "@/hooks/useIsMobile";
import { useTranslation } from "@/hooks/useTranslation";
import { useContactTags } from "@/queries/useContactTags";
import { useContactSources, useSourceLabel } from "@/queries/useContactSources";
import type { ListedContact } from "@/supabase/client";
import { datePickerTokens } from "@/components/antdTokens";
import BottomSheet from "@/components/BottomSheet";
import { RangeFilter, SinceFilter } from "@/components/DateFilters";
import SheetActions from "@/components/SheetActions";
import MultiSelect from "@/components/MultiSelect";
import {
  activeFilterCount,
  emptyContactFilter,
  type ContactFilterValue,
} from "@/utils/contactFilter";

// Map antd field/dropdown tokens onto the app's CSS variables so the inputs
// match the rest of the UI in both light and dark themes.
export const filterTheme = {
  components: {
    Select: {
      colorBorder: "var(--border)",
      hoverBorderColor: "var(--input)",
      activeBorderColor: "var(--primary)",
      colorBgContainer: "var(--background)",
      colorText: "var(--foreground)",
      colorTextPlaceholder: "var(--muted-foreground)",
      multipleItemBg: "var(--secondary)",
      colorBgElevated: "var(--popover)",
      optionActiveBg: "var(--accent)",
      optionSelectedBg: "var(--accent)",
      optionSelectedColor: "var(--accent-foreground)",
      borderRadius: 10,
    },
    DatePicker: datePickerTokens,
    Input: {
      colorBorder: "var(--border)",
      hoverBorderColor: "var(--input)",
      activeBorderColor: "var(--primary)",
      colorBgContainer: "var(--incoming-chat-bubble, var(--background))",
      colorText: "var(--foreground)",
      colorTextPlaceholder: "var(--muted-foreground)",
      borderRadius: 999,
    },
    Collapse: {
      headerBg: "var(--popover)",
      colorBorder: "var(--border)",
      colorText: "var(--foreground)",
      colorTextHeading: "var(--foreground)",
      contentBg: "transparent",
      borderRadiusLG: 10,
      headerPadding: "9px 12px",
      contentPadding: "14px",
    },
  },
};

/** The less used filters: everything beyond tags and source. Laid out by the
 *  caller's grid. */
export function MoreFilterFields({
  value,
  onChange,
  tagCounts,
  children,
}: {
  value: ContactFilterValue;
  onChange: (f: ContactFilterValue) => void;
  tagCounts: Record<string, number>;
  /** An extra field, placed second. */
  children?: ReactNode;
}) {
  const { translate: t } = useTranslation();
  const { data: tags } = useContactTags();
  const patch = (p: Partial<ContactFilterValue>) =>
    onChange({ ...value, ...p });

  return (
    <>
      <MultiSelect
        label={t("No tags")}
        value={value.excludeTags}
        onChange={(excludeTags) => patch({ excludeTags })}
        options={tags.map((tag) => ({
          label: tag,
          value: tag,
          count: tagCounts[tag] ?? 0,
          disabled: value.tags.includes(tag),
        }))}
      />

      {children}

      <RangeFilter
        label={t("Creation date")}
        from={value.dateFrom}
        to={value.dateTo}
        onChange={({ from, to }) => patch({ dateFrom: from, dateTo: to })}
      />

      <SinceFilter
        label={t("Received since")}
        value={value.recvSince}
        onChange={(recvSince) => patch({ recvSince })}
      />
      <SinceFilter
        label={t("Not received since")}
        value={value.notRecvSince}
        onChange={(notRecvSince) => patch({ notRecvSince })}
      />
      <SinceFilter
        label={t("Sent since")}
        value={value.sentSince}
        onChange={(sentSince) => patch({ sentSince })}
      />
      <SinceFilter
        label={t("Not sent since")}
        value={value.notSentSince}
        onChange={(notSentSince) => patch({ notSentSince })}
      />
    </>
  );
}

export function FilterCount({ count }: { count: number }) {
  return (
    <span className="inline-flex items-center justify-center rounded-full text-[11px] font-semibold text-primary-foreground bg-primary min-w-[18px] h-[18px] px-[5px]">
      {count}
    </span>
  );
}

interface ContactFilterProps {
  value: ContactFilterValue;
  onChange: (f: ContactFilterValue) => void;
  contacts: ListedContact[];
  className?: string;
}

export default function ContactFilter({
  value,
  onChange,
  contacts,
  className,
}: ContactFilterProps) {
  const { translate: t } = useTranslation();
  const { data: tags } = useContactTags();
  const { data: sources } = useContactSources();
  const sourceLabel = useSourceLabel();
  const isMobile = useIsMobile();
  const [open, setOpen] = useState(false);

  const count = activeFilterCount(value);

  function clearAll() {
    onChange({ ...emptyContactFilter(), search: value.search });
  }

  const tagCounts = useMemo(() => {
    const m: Record<string, number> = {};
    for (const c of contacts)
      for (const tg of c.tags ?? []) m[tg] = (m[tg] ?? 0) + 1;
    return m;
  }, [contacts]);

  const sourceCounts = useMemo(() => {
    const m: Record<string, number> = {};
    for (const c of contacts) m[c.source] = (m[c.source] ?? 0) + 1;
    return m;
  }, [contacts]);

  function patch(p: Partial<ContactFilterValue>) {
    onChange({ ...value, ...p });
  }

  const fields = (
    <div className="grid grid-cols-2 gap-[8px]">
      <MultiSelect
        label={t("With tags")}
        value={value.tags}
        onChange={(tags) => patch({ tags })}
        options={tags.map((tag) => ({
          label: tag,
          value: tag,
          count: tagCounts[tag] ?? 0,
          disabled: value.excludeTags.includes(tag),
        }))}
      />
      <MoreFilterFields value={value} onChange={onChange} tagCounts={tagCounts}>
        <MultiSelect
          label={t("Source")}
          value={value.sources}
          onChange={(sources) => patch({ sources })}
          options={sources.map((source) => ({
            label: sourceLabel(source),
            value: source,
            count: sourceCounts[source] ?? 0,
          }))}
        />
      </MoreFilterFields>
    </div>
  );
  const heading = (
    <span className="flex items-center gap-[8px] text-[14px]">
      <SlidersHorizontal
        className={`w-[15px] h-[15px] ${count ? "text-primary" : "text-muted-foreground"}`}
      />
      {t("Filters")}
      {count > 0 && <FilterCount count={count} />}
    </span>
  );

  return (
    <ConfigProvider theme={filterTheme}>
      <div className={className ?? "px-[20px]"}>
        <Input
          allowClear
          size="large"
          prefix={
            <Search className="text-muted-foreground w-[15px] h-[15px]" />
          }
          placeholder={t("Search by name, phone, email...")}
          value={value.search}
          onChange={(e) => patch({ search: e.target.value })}
        />
        <div className="mt-[8px]">
          {isMobile ? (
            <button
              type="button"
              aria-haspopup="dialog"
              onClick={() => setOpen(true)}
              className="flex h-[44px] w-full items-center rounded-[12px] border border-border bg-popover px-[14px]"
            >
              {heading}
            </button>
          ) : (
            <Collapse
              activeKey={open ? ["filters"] : []}
              onChange={(keys) => setOpen(keys.includes("filters"))}
              expandIconPlacement="end"
              expandIcon={({ isActive }) => (
                <ChevronDown
                  className="w-[15px] h-[15px] text-muted-foreground transition-transform"
                  style={{ transform: isActive ? "rotate(180deg)" : "none" }}
                />
              )}
              items={[
                {
                  key: "filters",
                  label: heading,
                  extra:
                    count > 0 ? (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          clearAll();
                        }}
                        className="inline-flex items-center gap-[4px] text-[13px] text-muted-foreground hover:text-foreground"
                      >
                        <X className="w-[13px] h-[13px]" />
                        {t("Clear all")}
                      </button>
                    ) : null,
                  children: fields,
                },
              ]}
            />
          )}
          {isMobile && open && (
            <BottomSheet
              isTall
              title={t("Filters")}
              onClose={() => setOpen(false)}
              footer={
                <SheetActions
                  canClear={count > 0}
                  onClear={clearAll}
                  doneLabel={t("Show results")}
                  onDone={() => setOpen(false)}
                />
              }
            >
              <div className="p-[16px]">{fields}</div>
            </BottomSheet>
          )}
        </div>
      </div>
    </ConfigProvider>
  );
}
