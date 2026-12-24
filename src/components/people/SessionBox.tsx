import type { ReactNode } from "react";
import dayjs from "dayjs";
import { Check, FileText, Mic, Sparkles } from "lucide-react";
import WaitingRecordings from "@/components/contacts/WaitingRecordings";
import { Btn, useFormatWhen } from "@/components/leads/LeadBits";
import {
  formatClock,
  useRecorderState,
} from "@/components/therapy/useRecorderState";
import { useTranslation } from "@/hooks/useTranslation";
import { useWorkspace } from "@/hooks/useWorkspace";
import { useUpdateAppointment } from "@/queries/useAppointments";
import { useCaseSummary } from "@/queries/useCaseSummary";
import { useContactAppointments } from "@/queries/useContactAppointments";
import { useSessionReportRows } from "@/queries/useSessionReports";
import useRecordingStore, {
  recordingContactId,
} from "@/stores/useRecordingStore";
import { fill } from "@/utils/fill";
import type { Person } from "@/utils/people";
import BookSession from "./BookSession";
import { useOpenPatientScreen, type PatientScreen } from "./patientScreen";
import type { PersonWork } from "./usePersonWork";

const BOX = "rounded-2xl px-[16px] py-[14px] flex flex-col gap-[12px]";

function Strip({ text, children }: { text: ReactNode; children: ReactNode }) {
  return (
    <div className="rounded-2xl bg-muted ps-[16px] pe-[10px] py-[8px] min-h-[52px] flex items-center justify-between gap-[12px] flex-wrap">
      <span className="text-[14px]">{text}</span>
      {children}
    </div>
  );
}

/** What to look into today, while their session is being recorded. */
function ForToday({ contactId }: { contactId: string }) {
  const { translate: t } = useTranslation();
  const { data: summary } = useCaseSummary(contactId);
  const next = summary?.sections.find((s) => s.key === "next")?.text;
  if (!next) return null;
  return (
    <div className={`${BOX} bg-accent !gap-[4px]`}>
      <div className="text-[12px] text-muted-foreground">
        {t("To follow up today, from the patient summary")}
      </div>
      <p dir="auto" className="text-[15px] whitespace-pre-line">
        {next}
      </p>
    </div>
  );
}

function RecordingNow({ contactId }: { contactId: string }) {
  const { translate: t } = useTranslation();
  const openScreen = useOpenPatientScreen();
  const recorder = useRecordingStore((state) => state.recorder);
  const { seconds, paused } = useRecorderState(recorder);
  return (
    <div
      className={`${BOX} bg-destructive/10 !flex-row items-center justify-between flex-wrap`}
    >
      <div>
        <div className="text-[13px] text-destructive-strong">
          {paused ? t("The recording is paused") : t("Recording now")}
        </div>
        <div dir="ltr" className="text-[17px] font-semibold tabular-nums">
          {formatClock(seconds)}
        </div>
      </div>
      <Btn
        className="bg-background"
        onClick={() => openScreen(contactId, { kind: "record" })}
      >
        <Mic className="w-[15px] h-[15px]" />
        {t("Back to the recording")}
      </Btn>
    </div>
  );
}

/** A patient's next session and whatever is left to do about the last ones. */
export default function SessionBox({
  person,
  screen,
  notify,
}: {
  person: Person;
  screen: PatientScreen | null;
  notify: PersonWork["notify"];
}) {
  const { translate: t } = useTranslation();
  const formatWhen = useFormatWhen();
  const { money } = useWorkspace();
  const openScreen = useOpenPatientScreen();
  const { data: appointments } = useContactAppointments(person.id);
  const { data: reports } = useSessionReportRows(person.id);
  const updateAppointment = useUpdateAppointment();
  const isRecording = useRecordingStore(
    (state) => recordingContactId(state) === person.id,
  );
  const { contact, sessions } = person;

  if (screen?.kind === "record") return <ForToday contactId={person.id} />;

  const next = sessions?.next ?? null;
  const isToday = !!next && dayjs(next).isSame(dayjs(), "day");
  const nextAppointment = appointments?.find(
    (a) => a.status !== "cancelled" && a.starts_at === next,
  );
  const openId = screen?.kind === "report" ? screen.reportId : null;
  const drafts = (reports ?? []).filter(
    (r) => r.status === "draft" && r.id !== openId,
  );
  const unpaid = (appointments ?? []).filter(
    (a) =>
      a.status !== "cancelled" &&
      dayjs(a.starts_at).isBefore(dayjs()) &&
      !a.extra?.paid,
  );
  const owed = unpaid.length * (contact.extra?.session_price ?? 0);

  function setPaid(ids: string[], paid: boolean) {
    return Promise.all(
      ids.map((id) => updateAppointment.mutateAsync({ id, extra: { paid } })),
    );
  }

  async function payAll() {
    const ids = unpaid.map((a) => a.id);
    try {
      await setPaid(ids, true);
      notify(t("Marked as paid"), () => setPaid(ids, false));
    } catch {
      notify(t("That didn't work. Please try again."));
    }
  }

  const record = (
    <Btn
      kind={isToday ? "primary" : "outline"}
      className={isToday ? "" : "bg-background"}
      onClick={() => openScreen(person.id, { kind: "record" })}
    >
      <Mic className="w-[15px] h-[15px]" />
      {t("Record session")}
    </Btn>
  );

  return (
    <div className="flex flex-col gap-[10px]">
      {isRecording ? (
        <RecordingNow contactId={person.id} />
      ) : (
        <div className={`${BOX} bg-accent`}>
          <div>
            <div className="text-[12px] text-muted-foreground">
              {t("Next session")}
            </div>
            <div className="text-[17px] font-semibold">
              {next ? formatWhen(next) : t("Not booked")}
            </div>
          </div>
          <div className="flex flex-wrap gap-[8px]">
            {isToday && record}
            <BookSession
              contact={contact}
              appointment={nextAppointment}
              isPrimary={!next}
              onDone={(message) => notify(message)}
            />
            {!isToday && record}
            <Btn
              className="bg-background"
              onClick={() => openScreen(person.id, { kind: "ai" })}
            >
              <Sparkles className="w-[15px] h-[15px]" />
              {t("Ask AI")}
            </Btn>
          </div>
        </div>
      )}

      {drafts.length > 0 && (
        <Strip
          text={
            drafts.length === 1
              ? t("The report is ready and waits for your approval")
              : fill(t, "{n} reports wait for your approval", {
                  n: drafts.length,
                })
          }
        >
          <Btn
            className="bg-background"
            onClick={() =>
              openScreen(person.id, { kind: "report", reportId: drafts[0].id })
            }
          >
            <FileText className="w-[15px] h-[15px]" />
            {t("Review the report")}
          </Btn>
        </Strip>
      )}

      <WaitingRecordings
        contactId={person.id}
        onOpenReport={(reportId) =>
          openScreen(person.id, { kind: "report", reportId })
        }
      />

      {unpaid.length > 0 && (
        <Strip
          text={
            <>
              {unpaid.length === 1
                ? t("One session is not paid")
                : fill(t, "{n} sessions are not paid", { n: unpaid.length })}
              {owed > 0 && (
                <>
                  {" · "}
                  <b>{money(owed)}</b>
                </>
              )}
            </>
          }
        >
          <Btn
            className="bg-background"
            disabled={updateAppointment.isPending}
            onClick={() => void payAll()}
          >
            <Check className="w-[15px] h-[15px]" />
            {t("Mark as paid")}
          </Btn>
        </Strip>
      )}
    </div>
  );
}
