import { Calendar, FileText } from "lucide-react";
import { NextLine, useFormatWhen } from "@/components/leads/LeadBits";
import { useTranslation } from "@/hooks/useTranslation";
import type { Person } from "@/utils/people";

/** What happens next with this person: a patient's session, or a lead's step. */
export default function PersonNext({ person }: { person: Person }) {
  const { translate: t } = useTranslation();
  const when = useFormatWhen();
  const { group, inCare, lead, stage, sessions } = person;

  if (inCare) {
    const highlight = group === "session_today" || group === "no_report";
    const Icon = group === "no_report" ? FileText : Calendar;
    if (group !== "no_report" && !sessions?.next) {
      return <span>{t("No upcoming session")}</span>;
    }
    return (
      <span
        className={`flex items-center gap-[4px] min-w-0 ${highlight ? "text-success-strong" : ""}`}
      >
        <Icon className="w-[13px] h-[13px] shrink-0" />
        <span className="truncate">
          {group === "no_report"
            ? t("Session report missing")
            : `${t("Session")} · ${when(sessions!.next!)}`}
        </span>
      </span>
    );
  }

  if (!lead || !stage) return null;
  return (
    <span className="flex min-w-0 truncate">
      <NextLine pipeline={lead.pipeline} createdTime={lead.created_time} />
    </span>
  );
}
