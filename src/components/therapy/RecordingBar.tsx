import { useEffect, useEffectEvent } from "react";
import { useLocation } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { FileText, X } from "lucide-react";
import { Btn } from "@/components/leads/LeadBits";
import { useOpenPatientScreen } from "@/components/people/patientScreen";
import { useTranslation } from "@/hooks/useTranslation";
import { queryKeys } from "@/queries/queryKeys";
import useBoundStore from "@/stores/useBoundStore";
import useRecordingStore, {
  type RecordingTarget,
  type WritingReport,
} from "@/stores/useRecordingStore";
import { fill } from "@/utils/fill";
import { RecordingPill } from "./RecordSession";
import { formatClock, useRecorderState } from "./useRecorderState";

function useOpenTarget(target: RecordingTarget | null) {
  const setActiveOrg = useBoundStore((state) => state.ui.setActiveOrg);
  const open = useOpenPatientScreen(target?.base);
  return (screen: Parameters<typeof open>[1]) => {
    if (!target) return;
    setActiveOrg(target.organizationId);
    open(target.contactId, screen);
  };
}

function ReadyNotice({
  report,
  onDismiss,
}: {
  report: WritingReport;
  onDismiss: () => void;
}) {
  const { translate: t } = useTranslation();
  const open = useOpenTarget(report.target);
  const { reportId } = report;

  return (
    <div
      role="status"
      className="pointer-events-auto flex items-center gap-[12px] rounded-2xl ps-[16px] pe-[6px] py-[7px] min-h-[44px] max-w-full bg-foreground text-background text-[14px] shadow-xl"
    >
      <FileText className="w-[16px] h-[16px] shrink-0" />
      <span className="min-w-0">
        {fill(
          t,
          reportId
            ? "The report for {name} is ready"
            : "The report for {name} couldn't be written",
          { name: report.target.name },
        )}
      </span>
      <button
        type="button"
        className="rounded-full shrink-0 h-[30px] px-[12px] bg-background/15 hover:bg-background/25"
        onClick={() => {
          onDismiss();
          open(reportId ? { kind: "report", reportId } : null);
        }}
      >
        {t("Open it")}
      </button>
      <button
        type="button"
        title={t("Close")}
        aria-label={t("Close")}
        className="rounded-full shrink-0 w-[30px] h-[30px] inline-flex items-center justify-center hover:bg-background/15"
        onClick={onDismiss}
      >
        <X className="w-[16px] h-[16px]" />
      </button>
    </div>
  );
}

/** Shows, on every page, the session being recorded and the reports that
 *  became ready since. */
export default function RecordingBar() {
  const { translate: t } = useTranslation();
  const queryClient = useQueryClient();
  const { pathname } = useLocation();
  const { phase, target, recorder, writing, watchedId, dismiss } =
    useRecordingStore();
  const { seconds, paused } = useRecorderState(recorder);
  const open = useOpenTarget(target);
  const isActive = phase === "recording" || phase === "saving";
  const isOnItsPage =
    pathname === `${target?.base}/${target?.contactId}/record`;

  useEffect(() => {
    if (!isActive) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [isActive]);

  const refresh = useEffectEvent(() => {
    const orgId = (target ?? writing.at(-1)?.target)?.organizationId;
    if (!orgId) return;
    void queryClient.invalidateQueries({
      queryKey: queryKeys.sessionRecordings.all(orgId),
    });
    void queryClient.invalidateQueries({
      queryKey: queryKeys.sessionReports.org(orgId),
      predicate: ({ queryKey }) => queryKey[2] !== "detail",
    });
  });
  const progress = writing.map((w) => `${w.recordingId}:${w.status}`).join();
  useEffect(() => refresh(), [isActive, progress]);

  // Opening the report some other way says the same as the notice.
  const openedId = /\/reports\/([^/]+)$/.exec(pathname)?.[1];
  const opened = writing.find((w) => w.reportId && w.reportId === openedId);
  useEffect(() => {
    if (opened) dismiss(opened.recordingId);
  }, [opened, dismiss]);

  const notices = writing.filter(
    (w) =>
      (w.status === "done" || w.status === "failed") &&
      w.recordingId !== watchedId &&
      w !== opened,
  );

  return (
    <>
      {isActive && !isOnItsPage && (
        <div className="shrink-0 flex items-center gap-[12px] min-h-[48px] px-[16px] py-[6px] bg-destructive/10 border-b border-destructive/25 text-foreground">
          <RecordingPill isPaused={paused} />
          <span className="min-w-0 truncate text-[14px]">
            {target!.name} ·{" "}
            <span dir="ltr" className="font-semibold tabular-nums">
              {formatClock(seconds)}
            </span>
          </span>
          <Btn
            className="ms-auto shrink-0"
            onClick={() => open({ kind: "record" })}
          >
            {t("Back to the recording")}
          </Btn>
        </div>
      )}
      {notices.length > 0 && (
        <div className="pointer-events-none fixed z-[90] bottom-[22px] inset-x-0 flex flex-col items-center gap-[8px] px-[12px]">
          {notices.map((report) => (
            <ReadyNotice
              key={report.recordingId}
              report={report}
              onDismiss={() => dismiss(report.recordingId)}
            />
          ))}
        </div>
      )}
    </>
  );
}
