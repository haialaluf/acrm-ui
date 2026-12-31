import { useState, type ReactNode } from "react";
import dayjs, { type Dayjs } from "dayjs";
import { DatePicker, RangePicker } from "@/components/DatePicker";
import BottomSheet from "@/components/BottomSheet";
import DaysCalendar from "@/components/DaysCalendar";
import FilterTile from "@/components/FilterTile";
import SheetActions from "@/components/SheetActions";
import { useIsMobile } from "@/hooks/useIsMobile";
import { useTranslation } from "@/hooks/useTranslation";

type Range = { from: number | null; to: number | null };

const daysAgo = (days: number) => dayjs().subtract(days, "day").startOf("day");
const endOfToday = () => dayjs().endOf("day");

const RANGES: { label: string; value: () => [Dayjs, Dayjs] }[] = [
  {
    label: "Last 24 hours",
    value: () => [dayjs().subtract(24, "hour"), dayjs()],
  },
  { label: "Today", value: () => [daysAgo(0), endOfToday()] },
  { label: "Last 7 days", value: () => [daysAgo(6), endOfToday()] },
  { label: "Last 30 days", value: () => [daysAgo(29), endOfToday()] },
  { label: "Last 90 days", value: () => [daysAgo(89), endOfToday()] },
  {
    label: "This year",
    value: () => [dayjs().startOf("year"), endOfToday()],
  },
];

// Whole days back, so "not since 30 days" finds whoever had no message in the
// last 30 days, or never had one.
const SINCE: { label: string; short: string; value: () => Dayjs }[] = [
  { label: "Last 24 hours", short: "24 hours", value: () => daysAgo(1) },
  { label: "Last 7 days", short: "7 days", value: () => daysAgo(7) },
  { label: "Last 30 days", short: "30 days", value: () => daysAgo(30) },
  { label: "Last 90 days", short: "90 days", value: () => daysAgo(90) },
];

const isMidnight = (d: Dayjs) => d.isSame(d.startOf("day"));

/** Inclusive epoch millis. A day picked by hand ends at its last moment, while
 *  a preset that carries a time ("last 24 hours") keeps it. */
function toEpochs(range: [Dayjs | null, Dayjs | null] | null): Range {
  const [start, end] = range ?? [null, null];
  return {
    from: start?.valueOf() ?? null,
    to: (end && isMidnight(end) ? end.endOf("day") : end)?.valueOf() ?? null,
  };
}

function toDayjs({ from, to }: Range): [Dayjs, Dayjs] | null {
  if (from == null && to == null) return null;
  return [
    from != null ? dayjs(from) : (null as never),
    to != null ? dayjs(to) : (null as never),
  ];
}

/** The preset a range came from. "Last 24 hours" moves with the clock, so it is
 *  known by starting in the middle of a day. */
function presetOf({ from, to }: Range): string | undefined {
  if (from == null || to == null) return undefined;
  if (!isMidnight(dayjs(from))) return RANGES[0].label;
  return RANGES.slice(1).find(({ value }) => {
    const [start, end] = value();
    return start.valueOf() === from && end.valueOf() === to;
  })?.label;
}

const isFuture = (d: Dayjs) => d && d.isAfter(endOfToday());

/** A caption above a control, shared by every filter so they line up. */
export function FilterField({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="min-w-0">
      <span className="text-[12px] text-muted-foreground block mb-[4px]">
        {label}
      </span>
      {children}
    </div>
  );
}

const showDay = (day: number) => dayjs(day).format("DD/MM/YY");

/** A date filter on a phone: quick choices and a calendar, all on one screen. */
function DateTile({
  label,
  summary,
  from,
  to,
  presets,
  onPick,
  onClear,
}: Range & {
  label: string;
  summary?: string;
  presets: { label: string; isOn: boolean; onClick: () => void }[];
  onPick: (day: Dayjs) => void;
  onClear: () => void;
}) {
  const { translate: t } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);
  const close = () => setIsOpen(false);

  return (
    <>
      <FilterTile
        label={label}
        value={summary}
        isOn={!!summary}
        onClick={() => setIsOpen(true)}
      />
      {isOpen && (
        <BottomSheet
          isTall
          title={summary ? `${label}: ${summary}` : label}
          onClose={close}
          footer={
            <SheetActions
              canClear={!!summary}
              onClear={onClear}
              doneLabel={t("Done")}
              onDone={close}
            />
          }
        >
          <div className="px-[16px] pt-[10px] pb-[6px]">
            <div
              className={`grid gap-[8px] ${presets.length > 4 ? "grid-cols-3" : "grid-cols-4"}`}
            >
              {presets.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  aria-pressed={preset.isOn}
                  onClick={preset.onClick}
                  className={`h-[40px] min-w-0 rounded-[12px] border px-[4px] text-[14px] leading-tight ${
                    preset.isOn
                      ? "border-primary bg-accent text-accent-foreground solid:bg-primary solid:text-primary-foreground"
                      : "border-border bg-background text-foreground active:bg-muted solid:border-input"
                  }`}
                >
                  {t(preset.label)}
                </button>
              ))}
            </div>
            <DaysCalendar
              // Shows the month of a quick choice.
              key={presets.find((p) => p.isOn)?.label}
              from={from}
              to={to}
              onPick={onPick}
            />
          </div>
        </BottomSheet>
      )}
    </>
  );
}

/** Between two days. */
export function RangeFilter({
  label,
  from,
  to,
  onChange,
}: Range & { label: string; onChange: (range: Range) => void }) {
  const { translate: t } = useTranslation();
  const isMobile = useIsMobile();

  if (!isMobile) {
    return (
      <FilterField label={label}>
        <RangePicker
          format="DD/MM/YY"
          allowEmpty={[true, true]}
          placeholder={[t("From"), t("To")]}
          value={toDayjs({ from, to })}
          presets={RANGES.map((p) => ({ label: t(p.label), value: p.value }))}
          disabledDate={isFuture}
          onChange={(range) => onChange(toEpochs(range))}
          style={{ width: "100%" }}
        />
      </FilterField>
    );
  }

  const chosen = presetOf({ from, to });
  const days =
    from != null && to != null && !dayjs(from).isSame(to, "day")
      ? `${showDay(from)} - ${showDay(to)}`
      : from != null && to != null
        ? showDay(from)
        : from != null
          ? `${t("From")} ${showDay(from)}`
          : to != null
            ? `${t("To")} ${showDay(to)}`
            : undefined;

  return (
    <DateTile
      label={label}
      summary={chosen ? t(chosen) : days}
      from={from}
      to={to}
      presets={RANGES.map((preset) => {
        const isOn = preset.label === chosen;
        return {
          label: preset.label,
          isOn,
          onClick: () => onChange(toEpochs(isOn ? null : preset.value())),
        };
      })}
      onPick={(day) => {
        // The second tap ends the range, unless it falls before the first.
        const isEnd = from != null && to == null && day.valueOf() >= from;
        onChange(
          isEnd
            ? { from, to: day.endOf("day").valueOf() }
            : { from: day.valueOf(), to: null },
        );
      }}
      onClear={() => onChange({ from: null, to: null })}
    />
  );
}

/** Since a day: whoever had a message from it on, or whoever had none. */
export function SinceFilter({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number | null;
  onChange: (since: number | null) => void;
}) {
  const { translate: t } = useTranslation();
  const isMobile = useIsMobile();

  if (!isMobile) {
    return (
      <FilterField label={label}>
        <DatePicker
          format="DD/MM/YY"
          allowClear
          showToday={false}
          placeholder={t("Date")}
          value={value != null ? dayjs(value) : null}
          presets={SINCE.map((p) => ({ label: t(p.label), value: p.value }))}
          disabledDate={isFuture}
          onChange={(d) => onChange(d ? d.startOf("day").valueOf() : null)}
          style={{ width: "100%" }}
        />
      </FilterField>
    );
  }

  const chosen = SINCE.find((p) => p.value().valueOf() === value);
  return (
    <DateTile
      label={label}
      summary={
        chosen ? t(chosen.label) : value != null ? showDay(value) : undefined
      }
      from={value}
      to={null}
      presets={SINCE.map((preset) => ({
        label: preset.short,
        isOn: preset === chosen,
        onClick: () =>
          onChange(preset === chosen ? null : preset.value().valueOf()),
      }))}
      onPick={(day) => onChange(day.valueOf())}
      onClear={() => onChange(null)}
    />
  );
}
