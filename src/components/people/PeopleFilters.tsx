import { useState } from "react";
import { ConfigProvider, Dropdown, Popover } from "antd";
import {
  ArrowDownUp,
  Check,
  ChevronDown,
  Clock,
  SlidersHorizontal,
} from "lucide-react";
import BottomSheet from "@/components/BottomSheet";
import {
  FilterCount,
  filterTheme,
  MoreFilterFields,
} from "@/components/ContactFilter";
import FilterTile from "@/components/FilterTile";
import { Chip } from "@/components/leads/LeadBits";
import SheetActions from "@/components/SheetActions";
import { useAssignees } from "@/hooks/useAssignees";
import { useIsMobile } from "@/hooks/useIsMobile";
import { useScrollEdgeFade } from "@/hooks/useScrollEdgeFade";
import { useTranslation } from "@/hooks/useTranslation";
import { useSourceLabel } from "@/queries/useContactSources";
import type { LeadField, LeadFlow } from "@/supabase/client";
import { activeFilterCount } from "@/utils/contactFilter";
import { dealFields, knownOptions } from "@/utils/deals";
import { stageOf } from "@/utils/leads";
import {
  filterFields,
  filterValue,
  lostFields,
  paymentOf,
  PAYMENTS,
  type Payment,
  type PeopleDimension,
  type PeopleFilter,
  type PeopleSort,
  type Person,
} from "@/utils/people";
import FilterSelect, { type FilterOption } from "./FilterSelect";

const SORT_LABELS: Record<PeopleSort, string> = {
  attention: "Needs attention first",
  newest: "Newest first",
  name: "A to Z",
};

const PAYMENT_LABELS: Record<Payment, string> = {
  due: "Payment due",
  paid: "All paid",
};

function countBy(people: Person[], valuesOf: (p: Person) => string[]) {
  const counts: Record<string, number> = {};
  for (const p of people) {
    for (const value of valuesOf(p)) counts[value] = (counts[value] ?? 0) + 1;
  }
  return counts;
}

export default function PeopleFilters({
  filter,
  onChange,
  onClear,
  isFiltered,
  people,
  matching,
  assigneeIdOf,
  flow,
  isTherapy,
  todayCount,
  sort,
  onSort,
  isCompact,
}: {
  filter: PeopleFilter;
  onChange: (patch: Partial<PeopleFilter>) => void;
  onClear: () => void;
  isFiltered: boolean;
  people: Person[];
  /** People passing every filter except the ones named. */
  matching: (...skip: PeopleDimension[]) => Person[];
  assigneeIdOf: (contact: Person["contact"]) => string;
  flow: LeadFlow | null;
  isTherapy: boolean;
  /** Null where nothing can be due: a company without stages. */
  todayCount: number | null;
  sort: PeopleSort;
  /** Absent on the board, which has an order of its own. */
  onSort?: (sort: PeopleSort) => void;
  /** On one line that scrolls, where there is no room for more. */
  isCompact: boolean;
}) {
  const { translate: t } = useTranslation();
  const sourceLabel = useSourceLabel();
  const isMobile = useIsMobile();
  const [isOpen, setIsOpen] = useState(false);
  const fade = useScrollEdgeFade<HTMLDivElement>();
  const { isAdmin, me, team, aiAgents, fallback } = useAssignees();

  const optionsOf = (
    dimension: PeopleDimension,
    valuesOf: (p: Person) => string[],
    label: (value: string) => string = (value) => value,
  ): FilterOption[] => {
    const counts = countBy(matching(dimension), valuesOf);
    return Object.keys(countBy(people, valuesOf))
      .map((value) => ({
        value,
        label: label(value),
        count: counts[value] ?? 0,
      }))
      .sort((a, b) => a.label.localeCompare(b.label));
  };

  const assigneeNames = new Map(
    [...team, ...aiAgents, ...(fallback ? [fallback] : [])].map((a) => [
      a.id,
      a.name,
    ]),
  );
  const isMine =
    filter.assignedTo.length === 1 && filter.assignedTo[0] === me?.id;

  const lost = lostFields(flow);
  const deal = dealFields(flow);
  const phase = stageOf(flow, filter.stage)?.phase;
  const fields = filterFields(flow).filter(
    (f) =>
      filter.fields[f.id]?.length ||
      (lost.has(f.id)
        ? phase === "lost"
        : !deal?.ids.has(f.id) || phase === "won"),
  );
  /** What is left to do about closed deals, such as collecting a payment. */
  const waiting = (phase === "won" ? (deal?.statuses ?? []) : []).map(
    (field) => {
      const option = field.options![0];
      const chosen = filter.fields[field.id] ?? [];
      return {
        id: field.id,
        option,
        isOn: chosen.length === 1 && chosen[0] === option,
        count: matching(`field:${field.id}`).filter(
          (p) => filterValue(p, field) === option,
        ).length,
      };
    },
  );

  const fieldSelect = (field: LeadField) => {
    const counts = countBy(matching(`field:${field.id}`), (p) => [
      filterValue(p, field),
    ]);
    return (
      <FilterSelect
        key={field.id}
        label={field.label}
        options={knownOptions(
          field,
          people.flatMap((p) => p.deals),
        ).map((option) => ({
          value: option,
          label: option,
          count: counts[option] ?? 0,
        }))}
        value={filter.fields[field.id] ?? []}
        onChange={(chosen) =>
          onChange({ fields: { ...filter.fields, [field.id]: chosen } })
        }
      />
    );
  };
  const dealFilters = fields.filter((f) => deal?.ids.has(f.id));

  // Nothing is due on a closed deal, beyond what is waiting there.
  const showsToday =
    todayCount != null && (todayCount > 0 || filter.today || !waiting.length);

  const moreCount =
    activeFilterCount({ ...filter, tags: [], sources: [] }) +
    (filter.waitingReply ? 1 : 0) +
    dealFilters.filter(
      (f) =>
        filter.fields[f.id]?.length &&
        !waiting.some(({ id, isOn }) => isOn && id === f.id),
    ).length;

  const todayChip = showsToday && (
    <Chip
      active={filter.today}
      onClick={() => onChange({ today: !filter.today })}
      count={todayCount}
    >
      <Clock className="w-[14px] h-[14px] shrink-0" />
      <span className="truncate">{t("Needs attention today")}</span>
    </Chip>
  );
  const assignedSelect = (
    <FilterSelect
      label={t("Assigned to")}
      options={optionsOf(
        "assignedTo",
        (p) => [assigneeIdOf(p.contact)],
        (id) => assigneeNames.get(id) ?? t("No one"),
      )}
      value={filter.assignedTo}
      onChange={(assignedTo) => onChange({ assignedTo })}
    />
  );
  const listSelects = (
    <>
      {isTherapy && (
        <FilterSelect
          label={t("Payment")}
          options={PAYMENTS.map((payment) => ({
            value: payment,
            label: t(PAYMENT_LABELS[payment]),
            count: matching("payments").filter((p) => paymentOf(p) === payment)
              .length,
          }))}
          value={filter.payments}
          onChange={(payments) => onChange({ payments: payments as Payment[] })}
        />
      )}

      {fields.filter((f) => !deal?.ids.has(f.id)).map(fieldSelect)}

      <FilterSelect
        label={t("Source")}
        options={optionsOf("sources", (p) => [p.contact.source], sourceLabel)}
        value={filter.sources}
        onChange={(sources) => onChange({ sources })}
      />
      <FilterSelect
        label={t("Tags")}
        options={optionsOf("tags", (p) => p.contact.tags ?? [])}
        value={filter.tags}
        onChange={(tags) => onChange({ tags })}
      />
    </>
  );
  const sortMenu = {
    items: (Object.keys(SORT_LABELS) as PeopleSort[])
      .filter((key) => key !== "attention" || todayCount != null)
      .map((key) => ({
        key,
        label: t(SORT_LABELS[key]),
        extra: key === sort && <Check className="w-[15px] h-[15px]" />,
      })),
    onClick: ({ key }: { key: string }) => onSort?.(key as PeopleSort),
  };

  if (isMobile) {
    const chosenCount =
      activeFilterCount(filter) +
      (filter.waitingReply ? 1 : 0) +
      (filter.assignedTo.length ? 1 : 0) +
      (filter.payments.length ? 1 : 0) +
      fields.filter((f) => filter.fields[f.id]?.length).length;

    return (
      <div className="shrink-0 flex items-center gap-[8px] mx-[20px] py-[10px]">
        <button
          type="button"
          aria-haspopup="dialog"
          onClick={() => setIsOpen(true)}
          className={`inline-flex h-[40px] shrink-0 items-center gap-[8px] rounded-full border bg-background px-[14px] text-[15px] active:bg-muted ${
            chosenCount ? "border-primary" : "border-border solid:border-input"
          }`}
        >
          <SlidersHorizontal className="h-[16px] w-[16px]" />
          {t("Filters")}
          {chosenCount > 0 && <FilterCount count={chosenCount} />}
        </button>
        <div className="min-w-0 [&>button]:h-[40px]">{todayChip}</div>
        {onSort && (
          <Dropdown trigger={["click"]} menu={sortMenu}>
            <button
              type="button"
              aria-label={`${t("Sort")}: ${t(SORT_LABELS[sort])}`}
              className="ms-auto flex h-[40px] w-[40px] shrink-0 items-center justify-center text-muted-foreground"
            >
              <ArrowDownUp className="h-[18px] w-[18px]" />
            </button>
          </Dropdown>
        )}
        {isOpen && (
          <BottomSheet
            isTall
            title={t("Filters")}
            onClose={() => setIsOpen(false)}
            footer={
              <SheetActions
                canClear={isFiltered}
                onClear={onClear}
                doneLabel={`${t("Show results")} (${matching().length.toLocaleString()})`}
                onDone={() => setIsOpen(false)}
              />
            }
          >
            <div className="grid grid-cols-2 gap-[8px] p-[16px]">
              {isAdmin && me && (
                <>
                  <FilterTile
                    isToggle
                    label={t("Assigned to me")}
                    isOn={isMine}
                    onClick={() =>
                      onChange({ assignedTo: isMine ? [] : [me.id] })
                    }
                  />
                  {assignedSelect}
                </>
              )}
              <FilterTile
                isToggle
                label={t("Waiting for a reply")}
                isOn={filter.waitingReply}
                onClick={() => onChange({ waitingReply: !filter.waitingReply })}
              />
              {listSelects}
              {dealFilters.map(fieldSelect)}
              <MoreFilterFields
                value={filter}
                onChange={onChange}
                tagCounts={countBy(
                  matching("more"),
                  (p) => p.contact.tags ?? [],
                )}
              />
            </div>
          </BottomSheet>
        )}
      </div>
    );
  }

  const moreFields = (
    <div className="flex flex-col gap-[14px]">
      <div className="flex flex-wrap gap-[8px]">
        <Chip
          active={filter.waitingReply}
          onClick={() => onChange({ waitingReply: !filter.waitingReply })}
          count={matching("more").filter((p) => p.waitingReply).length}
        >
          {t("Waiting for a reply")}
        </Chip>
        {dealFilters.map(fieldSelect)}
      </div>
      <div className="grid grid-cols-2 gap-[8px]">
        <MoreFilterFields
          value={filter}
          onChange={onChange}
          tagCounts={countBy(matching("more"), (p) => p.contact.tags ?? [])}
        />
      </div>
    </div>
  );

  return (
    <ConfigProvider theme={filterTheme}>
      <div
        {...fade}
        className={`shrink-0 flex items-center gap-[8px] mx-[20px] py-[10px] ${
          isCompact ? "overflow-x-auto scrollbar-hide" : "flex-wrap"
        }`}
      >
        {todayChip}

        {waiting.map(({ id, option, isOn, count }) => (
          <Chip
            key={id}
            active={isOn}
            onClick={() =>
              onChange({
                fields: { ...filter.fields, [id]: isOn ? [] : [option] },
              })
            }
            count={count}
          >
            {option}
          </Chip>
        ))}

        {isAdmin && me && (
          <>
            <Chip
              active={isMine}
              onClick={() => onChange({ assignedTo: isMine ? [] : [me.id] })}
              count={
                matching("assignedTo").filter(
                  (p) => assigneeIdOf(p.contact) === me.id,
                ).length
              }
            >
              {t("Assigned to me")}
            </Chip>
            {assignedSelect}
          </>
        )}

        {listSelects}

        <Popover
          trigger="click"
          placement="bottom"
          color="var(--popover)"
          content={
            <ConfigProvider theme={filterTheme}>
              <div className="w-[min(420px,calc(100vw-56px))]">
                {moreFields}
              </div>
            </ConfigProvider>
          }
        >
          <span>
            <Chip active={moreCount > 0} count={moreCount || undefined}>
              {t("More filters")}
              <ChevronDown className="w-[13px] h-[13px] text-muted-foreground solid:text-current" />
            </Chip>
          </span>
        </Popover>

        {isFiltered && (
          <button
            type="button"
            onClick={onClear}
            className="shrink-0 h-[32px] px-[6px] text-[14px] text-primary hover:underline"
          >
            {t("Clear all")}
          </button>
        )}

        {onSort && (
          <Dropdown trigger={["click"]} menu={sortMenu}>
            <button
              type="button"
              title={t("Sort")}
              className="ms-auto md:pe-0 shrink-0 whitespace-nowrap inline-flex items-center gap-[6px] h-[32px] px-[10px] text-[14px] text-muted-foreground hover:text-foreground"
            >
              <ArrowDownUp className="w-[14px] h-[14px]" />
              {t(SORT_LABELS[sort])}
            </button>
          </Dropdown>
        )}
      </div>
    </ConfigProvider>
  );
}
