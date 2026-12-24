import { Calendar, FileText } from "lucide-react";
import { NextLine, useFormatWhen } from "@/components/leads/LeadBits";
import { useTranslation } from "@/hooks/useTranslation";
import useRecordingStore, {
  recordingContactId,
} from "@/stores/useRecordingStore";
import type { Person, ReportState } from "@/utils/people";

const REPORT_LABELS: Record<ReportState, string> = {
  draft: "Report waiting for approval",
  missing: "Session report missing",
  writing: "The report is being written…",
  done: "Approved",
};

/** What happens next with this person: a patient's session, or a lead's step. */
export default function PersonNext({ person }: { person: Person }) {
  const { translate: t } = useTranslation();
  const when = useFormatWhen();
  const { group, inCare, lead, stage, sessions, report } = person;
  const isRecording = useRecordingStore(
    (state) => recordingContactId(state) === person.id,
  );

  if (isRecording) {
    return (
      <span className="flex items-center gap-[6px] min-w-0 text-destructive-strong">
        <span className="w-[8px] h-[8px] shrink-0 rounded-full bg-destructive animate-pulse" />
        <span className="truncate">{t("Recording now")}</span>
      </span>
    );
  }

  if (inCare) {
    if (group === "no_report") {
      return (
        <span
          className={`flex items-center gap-[4px] min-w-0 ${report === "writing" ? "" : "text-success-strong"}`}
        >
          <FileText className="w-[13px] h-[13px] shrink-0" />
          <span className="truncate">{t(REPORT_LABELS[report!])}</span>
        </span>
      );
    }
    if (!sessions?.next) return <span>{t("No upcoming session")}</span>;
    return (
      <span
        className={`flex items-center gap-[4px] min-w-0 ${group === "session_today" ? "text-success-strong" : ""}`}
      >
        <Calendar className="w-[13px] h-[13px] shrink-0" />
        <span className="truncate">
          {t("Session")} · {when(sessions.next)}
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
