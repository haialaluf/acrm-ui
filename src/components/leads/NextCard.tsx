import { useContext, useState, type ReactNode } from "react";
import { Popover } from "antd";
import { DatePicker } from "@/components/DatePicker";
import dayjs from "dayjs";
import { AlertCircle, Clock } from "lucide-react";
import { TickContext } from "@/contexts/useTick";
import { useTranslation } from "@/hooks/useTranslation";
import type { PipelineLead } from "@/queries/useLeads";
import type { LeadNext } from "@/supabase/client";
import {
  addFromNow,
  dueState,
  NEXT_IN_LABELS,
  NEXT_TYPE_LABELS,
  PICKABLE_NEXT_IN,
} from "@/utils/leads";
import { Btn, NEXT_TYPE_ICONS, useFormatWhen } from "./LeadBits";

/** Moves the next step without reporting anything. */
export function PostponeMenu({
  next,
  onPick,
  children,
}: {
  next: LeadNext | null;
  onPick: (next: LeadNext) => void;
  /** The button that opens it. */
  children?: ReactNode;
}) {
  const { translate: t } = useTranslation();
  const now = useContext(TickContext);
  const [isOpen, setIsOpen] = useState(false);

  function pick(at: string) {
    setIsOpen(false);
    onPick({ type: next?.type ?? "call", at });
  }

  return (
    <Popover
      trigger="click"
      placement="bottomLeft"
      color="var(--popover)"
      open={isOpen}
      onOpenChange={setIsOpen}
      content={
        <div className="flex flex-col w-[190px]">
          {PICKABLE_NEXT_IN.map((spec) => (
            <button
              key={spec}
              type="button"
              className="text-start text-[14px] rounded-lg px-[10px] py-[7px] hover:bg-accent"
              onClick={() =>
                pick(
                  addFromNow(
                    spec,
                    now,
                    next ? new Date(next.at).getHours() : undefined,
                  )!,
                )
              }
            >
              {t(NEXT_IN_LABELS[spec])}
            </button>
          ))}
          <DatePicker
            className="mt-[6px]"
            showTime={{ format: "HH:mm", minuteStep: 15 }}
            format="DD/MM/YYYY HH:mm"
            placeholder={t("Date and time")}
            minDate={dayjs()}
            onChange={(d) => d && pick(d.toISOString())}
          />
        </div>
      }
    >
      {children ?? (
        <Btn className="h-[30px] text-[13px] px-[12px] shrink-0">
          <Clock className="w-[13px] h-[13px]" />
          {next ? t("Postpone") : t("Set a time")}
        </Btn>
      )}
    </Popover>
  );
}

export default function NextCard({
  lead,
  onSnooze,
  children,
}: {
  lead: PipelineLead;
  onSnooze: (next: LeadNext) => void;
  children?: ReactNode;
}) {
  const { translate: t } = useTranslation();
  const now = useContext(TickContext);
  const when = useFormatWhen();
  const p = lead.pipeline;
  const due = dueState(p.next, now);
  const overdue = due === "overdue";
  const Icon = p.next ? NEXT_TYPE_ICONS[p.next.type] : AlertCircle;

  return (
    <div
      className={`rounded-2xl px-[16px] py-[14px] ${
        overdue
          ? "bg-destructive/10 solid:border-destructive"
          : "bg-accent solid:border-primary"
      } solid:border-2`}
    >
      <div className="flex items-center gap-[12px]">
        <span
          className={`w-[38px] h-[38px] rounded-full flex items-center justify-center shrink-0 bg-background ${
            overdue ? "solid:bg-destructive" : "solid:bg-primary"
          }`}
        >
          <Icon
            className={`w-[18px] h-[18px] ${overdue ? "text-destructive solid:text-on-color" : "text-primary solid:text-primary-foreground"}`}
          />
        </span>
        <div className="grow min-w-0">
          <div className="text-[12px] text-muted-foreground">
            {t("Next step")}
          </div>
          <div
            className={`text-[16px] font-semibold ${overdue ? "text-destructive" : ""}`}
          >
            {p.next
              ? `${t(NEXT_TYPE_LABELS[p.next.type])} · ${overdue ? t("Overdue") + ", " : ""}${when(p.next.at)}`
              : p.phase === "new" && !p.attempts
                ? t("First call - now")
                : t("No next step set")}
          </div>
        </div>
        <PostponeMenu next={p.next} onPick={onSnooze} />
      </div>
      {children}
    </div>
  );
}
