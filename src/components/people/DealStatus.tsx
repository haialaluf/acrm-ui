import { Dropdown } from "antd";
import { Check, ChevronDown } from "lucide-react";
import { useTranslation } from "@/hooks/useTranslation";
import { useWorkspace } from "@/hooks/useWorkspace";
import type { LeadField } from "@/supabase/client";
import { statusTone, type DealFields } from "@/utils/deals";
import { dealStatus, fieldText, type Person } from "@/utils/people";

const TONES = {
  unset: "ring-1 ring-inset ring-border text-muted-foreground",
  waiting: "bg-warning/15 text-warning-strong",
  underway: "ring-1 ring-inset ring-input text-foreground",
  done: "bg-success/15 text-success-strong",
};

/** Where a deal stands on something such as its payment. */
export function DealStatusPill({
  field,
  value,
}: {
  field: LeadField;
  value: string;
}) {
  const { translate: t } = useTranslation();
  return (
    <span
      className={`block w-fit max-w-full truncate rounded-full px-[10px] py-[3px] text-[13px] leading-[18px] font-medium ${TONES[statusTone(field, value)]}`}
    >
      {value || t("Not set")}
    </span>
  );
}

/** A deal in one line: its amount, and what is still waiting. */
export function DealLine({
  person,
  deal,
}: {
  person: Person;
  deal: DealFields;
}) {
  const { money } = useWorkspace();
  const waiting = deal.statuses.flatMap((field) => {
    const value = dealStatus(person, field);
    return statusTone(field, value) === "waiting" ? value : [];
  });
  return (
    <span className="flex gap-[6px] min-w-0">
      <span className="shrink-0">
        {deal.amount && fieldText(person, deal.amount, money)}
      </span>
      {waiting.length > 0 && (
        <span className="truncate text-warning-strong">
          {waiting.join(" · ")}
        </span>
      )}
    </span>
  );
}

/** The status, which opens the list of statuses to change it to. */
export default function DealStatus({
  field,
  value,
  onPick,
}: {
  field: LeadField;
  value: string;
  onPick: (value: string) => void;
}) {
  const { translate: t } = useTranslation();
  return (
    // The menu is a portal, but its clicks still bubble here through React.
    <div className="flex min-w-0" onClick={(e) => e.stopPropagation()}>
      <Dropdown
        trigger={["click"]}
        menu={{
          items: (field.options ?? []).map((option) => ({
            key: option,
            label: <DealStatusPill field={field} value={option} />,
            extra: option === value && <Check className="w-[15px] h-[15px]" />,
          })),
          onClick: ({ key }) => {
            if (key !== value) onPick(key);
          },
        }}
      >
        <button
          type="button"
          aria-label={`${field.label}: ${value || t("Not set")}`}
          className="group inline-flex items-center gap-[3px] min-w-0 max-w-full rounded-full"
        >
          <DealStatusPill field={field} value={value} />
          <ChevronDown className="w-[13px] h-[13px] shrink-0 text-muted-foreground group-hover:text-foreground" />
        </button>
      </Dropdown>
    </div>
  );
}
