import type { ReactNode } from "react";
import PatientAsk from "@/components/therapy/PatientAskPanel";
import RecordSession from "@/components/therapy/RecordSession";
import SessionReportView, {
  BackToList,
} from "@/components/therapy/SessionReportView";
import { Btn } from "@/components/leads/LeadBits";
import Spinner from "@/components/Spinner";
import type { Citation } from "@/components/therapy/therapyStore";
import { useTranslation } from "@/hooks/useTranslation";
import { useReportLabels, useSessionReport } from "@/queries/useSessionReports";
import { fill } from "@/utils/fill";
import type { Person } from "@/utils/people";
import Empty from "./Empty";
import { useOpenPatientScreen, type PatientScreen } from "./patientScreen";
import type { CardTab } from "./PersonCard";
import type { PersonWork } from "./usePersonWork";

function Header({
  person,
  title,
  onBack,
}: {
  person: Person;
  title: string;
  onBack: () => void;
}) {
  const { translate: t } = useTranslation();
  return (
    <div className="flex items-center gap-[10px] min-h-[60px] px-[16px] py-[8px] border-b border-border shrink-0">
      <BackToList onClick={onBack} />
      <div className="min-w-0">
        <div className="text-[16px] font-semibold truncate">
          {person.contact.name || t("No name")}
        </div>
        <div className="text-[13px] text-muted-foreground truncate">
          {title}
        </div>
      </div>
    </div>
  );
}

function Report({
  person,
  screen,
  onBack,
  notify,
}: {
  person: Person;
  screen: Extract<PatientScreen, { kind: "report" }>;
  onBack: () => void;
  notify: PersonWork["notify"];
}) {
  const { translate: t } = useTranslation();
  const openScreen = useOpenPatientScreen();
  const { reportId } = screen;
  const report = useSessionReport(reportId);
  const { data: labels = [] } = useReportLabels(true);
  // Opened from another patient's link, or after it was deleted.
  const isTheirs = report.data?.contactId === person.id;

  if (!report.data || !isTheirs) {
    return (
      <>
        <Header person={person} title={t("Session report")} onBack={onBack} />
        {report.isPending ? (
          <div className="flex justify-center py-[64px]">
            <Spinner size={24} />
          </div>
        ) : report.isError ? (
          <Empty
            title={t("The report could not be opened")}
            body={t("Check your connection and try again.")}
          >
            <Btn onClick={() => void report.refetch()}>{t("Try again")}</Btn>
          </Empty>
        ) : (
          <Empty title={t("This report is no longer available.")} />
        )}
      </>
    );
  }

  function approved() {
    const left = labels.filter(
      (label) => label.status === "draft" && label.id !== reportId,
    );
    onBack();
    if (!left.length) return notify(t("The report was approved"));
    notify(
      `${t("The report was approved")} · ${
        left.length === 1
          ? t("One more is left")
          : fill(t, "{n} more are left", { n: left.length })
      }`,
      undefined,
      {
        label: t("Next report"),
        run: () =>
          openScreen(left[0].contact_id, {
            kind: "report",
            reportId: left[0].id,
          }),
      },
    );
  }

  return (
    <SessionReportView
      key={reportId}
      report={report.data}
      contact={person.contact}
      onBack={onBack}
      onClose={onBack}
      onApproved={approved}
      onDeleted={() => {
        onBack();
        notify(t("The report was deleted"));
      }}
      aiOpen={!!screen.ai}
      focusLine={screen.line}
      onToggleAi={() =>
        openScreen(
          person.id,
          { ...screen, ai: !screen.ai, line: undefined },
          { replace: true },
        )
      }
    />
  );
}

/** Recording a patient's session, its report, or asking about the patient, in
 *  the list's place. */
export default function PatientScreens({
  person,
  screen,
  onBack,
  onCardTab,
  notify,
}: {
  person: Person;
  screen: PatientScreen;
  onBack: () => void;
  onCardTab: (tab: CardTab) => void;
  notify: PersonWork["notify"];
}) {
  const { translate: t } = useTranslation();
  const openScreen = useOpenPatientScreen();

  const body: Record<PatientScreen["kind"], () => ReactNode> = {
    record: () => (
      <>
        <Header person={person} title={t("Record session")} onBack={onBack} />
        <RecordSession
          key={person.id}
          contact={person.contact}
          base="/people"
          onBack={onBack}
          onDone={(reportId) =>
            openScreen(
              person.id,
              { kind: "report", reportId },
              { replace: true },
            )
          }
        />
      </>
    ),
    report: () => (
      <Report
        person={person}
        screen={screen as Extract<PatientScreen, { kind: "report" }>}
        onBack={onBack}
        notify={notify}
      />
    ),
    ai: () => <AskAi person={person} onClose={onBack} onCardTab={onCardTab} />,
  };

  return (
    <div className="grow min-w-0 flex flex-col bg-background text-foreground">
      {body[screen.kind]()}
    </div>
  );
}

/** Patient AI, or Session AI when a report is open beside it. */
export function AskAi({
  person,
  reportId,
  onClose,
  onCardTab,
}: {
  person: Person;
  reportId?: string;
  onClose: () => void;
  onCardTab: (tab: CardTab) => void;
}) {
  const openScreen = useOpenPatientScreen();

  function openSource(citation: Citation) {
    if (citation.kind === "report" && citation.reportId) {
      return openScreen(person.id, {
        kind: "report",
        reportId: citation.reportId,
        line: citation.line,
        ai: citation.reportId === reportId,
      });
    }
    onCardTab(citation.kind === "file" ? "files" : "history");
  }

  return (
    <PatientAsk
      contactId={person.id}
      reportId={reportId}
      layout={reportId ? "stacked" : "split"}
      onClose={onClose}
      onCitation={openSource}
    />
  );
}
