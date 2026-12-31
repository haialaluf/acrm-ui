import { useState } from "react";
import dayjs, { type Dayjs } from "dayjs";
import {
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  type LucideIcon,
} from "lucide-react";
import { useTranslation } from "@/hooks/useTranslation";

const WEEKS = 6;

/** Past days to choose from by touch. Made of buttons alone: a text field would
 *  make iOS zoom in and open the keyboard. */
export default function DaysCalendar({
  from,
  to,
  onPick,
}: {
  from: number | null;
  to: number | null;
  onPick: (day: Dayjs) => void;
}) {
  const { translate: t, currentLanguage } = useTranslation();
  const today = dayjs();
  const [month, setMonth] = useState(() =>
    dayjs(to ?? from ?? undefined).startOf("month"),
  );

  const first = month
    .locale(currentLanguage === "pt" ? "pt-br" : currentLanguage)
    .startOf("week");
  const days = Array.from({ length: WEEKS * 7 }, (_, i) => first.add(i, "day"));
  const format = (day: Dayjs, options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(currentLanguage, options).format(day.toDate());

  const start = from != null ? dayjs(from) : null;
  const end = to != null ? dayjs(to) : start;

  /** The single chevrons are mirrored for everyone in global.css. */
  const mirrored = (Icon: LucideIcon) =>
    Icon === ChevronsLeft || Icon === ChevronsRight ? "rtl:-scale-x-100" : "";

  const step = (label: string, Icon: LucideIcon, by: number) => {
    const target = month.add(by, "month");
    return (
      <button
        type="button"
        aria-label={t(label)}
        disabled={target.isAfter(today, "month")}
        onClick={() => setMonth(target)}
        className="flex h-[44px] w-[44px] items-center justify-center rounded-full active:bg-muted disabled:opacity-25"
      >
        <Icon className={`h-[20px] w-[20px] ${mirrored(Icon)}`} />
      </button>
    );
  };

  return (
    <div className="select-none">
      <div className="flex items-center">
        {step("Previous year", ChevronsLeft, -12)}
        {step("Previous month", ChevronLeft, -1)}
        <span
          aria-live="polite"
          className="min-w-0 flex-1 truncate text-center text-[16px] font-semibold"
        >
          {format(month, { month: "long", year: "numeric" })}
        </span>
        {step("Next month", ChevronRight, 1)}
        {step("Next year", ChevronsRight, 12)}
      </div>
      <div className="grid grid-cols-7">
        {days.slice(0, 7).map((day) => (
          <span
            key={day.day()}
            className="h-[20px] text-center text-[13px] text-muted-foreground"
          >
            {format(day, { weekday: "narrow" })}
          </span>
        ))}
        {days.map((day) => {
          const isStart = !!start?.isSame(day, "day");
          const isEnd = !!end?.isSame(day, "day");
          const isInside =
            !!start &&
            !!end &&
            !day.isBefore(start, "day") &&
            !day.isAfter(end, "day");
          const isEdge = isStart || isEnd;
          if (!day.isSame(month, "month")) {
            return <span key={day.valueOf()} className="sheet-day" />;
          }
          return (
            <button
              key={day.valueOf()}
              type="button"
              aria-label={format(day, { dateStyle: "full" })}
              aria-pressed={isInside}
              disabled={day.isAfter(today, "day")}
              onClick={() => onPick(day.startOf("day"))}
              className={`sheet-day flex items-center justify-center text-[16px] disabled:opacity-30 ${
                isInside ? "bg-accent text-accent-foreground" : ""
              } ${isStart ? "rounded-s-[12px]" : ""} ${isEnd ? "rounded-e-[12px]" : ""}`}
            >
              <span
                className={`flex h-full w-full items-center justify-center rounded-[12px] ${
                  isEdge
                    ? "bg-primary font-semibold text-primary-foreground"
                    : day.isSame(today, "day")
                      ? "border border-primary"
                      : "active:bg-muted"
                }`}
              >
                {day.date()}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
