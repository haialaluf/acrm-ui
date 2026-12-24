import { useEffect, useState, type ReactNode } from "react";
import dayjs from "dayjs";
import {
  Bookmark,
  Check,
  CloudAlert,
  Lock,
  Mic,
  Monitor,
  Pause,
  Pencil,
  Play,
  Square,
  Users,
} from "lucide-react";
import { useNavigate } from "@tanstack/react-router";
import { Btn, Chip, Label } from "@/components/leads/LeadBits";
import { useOpenPatientScreen } from "@/components/people/patientScreen";
import Spinner from "@/components/Spinner";
import { useTranslation } from "@/hooks/useTranslation";
import type { ContactWithAddressesRow } from "@/supabase/client";
import useRecordingStore, {
  type PatientBase,
  type StartError,
  type WritingReport,
} from "@/stores/useRecordingStore";
import { fill } from "@/utils/fill";
import {
  canRecordOnlineSession,
  type RecordingMode,
  type SessionRecorder,
} from "./sessionRecorder";
import { useManualReport } from "./useManualReport";
import { formatClock, useRecorderState } from "./useRecorderState";

const BAR_COUNT = 28;

const START_ERRORS: Record<Exclude<StartError, "cancelled">, string> = {
  microphone: "Allow microphone access in the browser to record.",
  "online-unsupported": "Online sessions need Chrome or Edge on a computer.",
  "no-tab-audio":
    'The call\'s sound was not shared. Start again and turn on "Also share tab audio".',
  "no-region":
    "Choose where this clinic's patient data is stored (Settings → Organization) first.",
  server: "Could not start the recording. Please try again.",
};

type RecordingSetup = { mode: RecordingMode; language: string };

const SETUP_KEY = "recordingSetup";

/** How the last session was recorded, which is how the next one usually is. */
function lastSetup(canRecordOnline: boolean): RecordingSetup {
  try {
    const saved = JSON.parse(
      localStorage.getItem(SETUP_KEY) ?? "{}",
    ) as Partial<RecordingSetup>;
    return {
      mode: saved.mode === "online" && canRecordOnline ? "online" : "room",
      language: saved.language ?? "auto",
    };
  } catch {
    return { mode: "room", language: "auto" };
  }
}

function useLevels(recorder: SessionRecorder | null, paused: boolean) {
  const [levels, setLevels] = useState<number[]>(() =>
    Array.from({ length: BAR_COUNT }, () => 0.08),
  );
  useEffect(() => {
    if (!recorder || paused) return;
    const id = window.setInterval(() => {
      const level = recorder.level();
      setLevels((prev) => [...prev.slice(1), Math.max(0.08, level)]);
    }, 110);
    return () => window.clearInterval(id);
  }, [recorder, paused]);
  return levels;
}

function Centered({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="grow min-h-0 overflow-y-auto">
      <div className="min-h-full flex flex-col items-center justify-center gap-[18px] px-[24px] py-[24px] text-center text-foreground">
        <h2 className="text-[20px] font-semibold">{title}</h2>
        {children}
      </div>
    </div>
  );
}

/** Recording a session with one patient, from choosing how to the report. */
export default function RecordSession({
  contact,
  base,
  onDone,
  onBack,
}: {
  contact: ContactWithAddressesRow;
  base: PatientBase;
  onDone: (reportId: string) => void;
  onBack: () => void;
}) {
  const { translate: t } = useTranslation();
  const { phase, target, recorder, writing, watch, dismiss } =
    useRecordingStore();
  const openActive = useOpenPatientScreen(target?.base);
  const isMine = target?.contactId === contact.id;

  // The recording made here is followed until its report opens.
  const [followedId, setFollowedId] = useState<string | null>(null);
  if (isMine && recorder && recorder.id !== followedId) {
    setFollowedId(recorder.id);
  }
  useEffect(() => {
    watch(followedId);
    return () => watch(null);
  }, [followedId, watch]);

  const followed = writing.find((w) => w.recordingId === followedId);
  const readyId = followed?.reportId;
  useEffect(() => {
    if (!readyId || !followedId) return;
    dismiss(followedId);
    onDone(readyId);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per report
  }, [readyId, followedId]);

  if (followed) return <Writing report={followed} onBack={onBack} />;

  if (phase !== "idle" && !isMine) {
    return (
      <Centered title={t("Another session is being recorded")}>
        <p className="text-[14px] text-muted-foreground">
          {fill(
            t,
            "Finish the recording with {name} before starting a new one.",
            {
              name: target!.name,
            },
          )}
        </p>
        <Btn
          kind="primary"
          onClick={() => openActive(target!.contactId, { kind: "record" })}
        >
          {t("Back to the recording")}
        </Btn>
      </Centered>
    );
  }

  if (phase === "saving") return <Saving />;
  if (phase === "recording") return <Live />;
  return <Setup contact={contact} base={base} onDone={onDone} />;
}

function Setup({
  contact,
  base,
  onDone,
}: {
  contact: ContactWithAddressesRow;
  base: PatientBase;
  onDone: (reportId: string) => void;
}) {
  const { translate: t } = useTranslation();
  const navigate = useNavigate();
  const { phase, startError, start, clearStartError } = useRecordingStore();
  const manual = useManualReport(contact.id);
  const { templates, defaultTemplate, currentAppointment } = manual;
  const [canRecordOnline] = useState(canRecordOnlineSession);
  const [setup, setSetup] = useState(() => lastSetup(canRecordOnline));
  const [templateId, setTemplateId] = useState("");
  const [hasConsent, setHasConsent] = useState(false);
  const [isConsentMissing, setIsConsentMissing] = useState(false);
  const template =
    templates.find(({ id }) => id === templateId) ?? defaultTemplate;
  const name = contact.name || t("No name");

  useEffect(() => clearStartError, [clearStartError]);

  function begin() {
    if (!hasConsent) return setIsConsentMissing(true);
    if (!template) return;
    try {
      localStorage.setItem(SETUP_KEY, JSON.stringify(setup));
    } catch {
      // Only remembered for next time.
    }
    void start({
      ...setup,
      organizationId: contact.organization_id,
      contactId: contact.id,
      name,
      appointmentId: currentAppointment?.id ?? null,
      template,
      base,
    });
  }

  const modes = [
    {
      id: "room" as const,
      Icon: Users,
      title: t("In the room"),
      description: t("Your microphone hears you and the patient"),
      isOff: false,
    },
    {
      id: "online" as const,
      Icon: Monitor,
      title: t("Online session"),
      description: t("A call in a browser tab: Google Meet, Zoom, Teams…"),
      isOff: !canRecordOnline,
    },
  ];

  return (
    <div className="grow min-h-0 overflow-y-auto text-foreground">
      <div className="mx-auto w-full max-w-[560px] px-[20px] py-[24px] flex flex-col gap-[20px]">
        <div>
          <h2 className="text-[20px] font-semibold">{t("Record session")}</h2>
          <div className="text-[14px] text-muted-foreground">
            {currentAppointment
              ? `${t("Session")} · ${dayjs(currentAppointment.starts_at).format("HH:mm")}`
              : fill(
                  t,
                  "No session is booked for now. The recording is kept with {name}.",
                  { name },
                )}
          </div>
        </div>

        <div className="flex flex-col gap-[8px]">
          <div className="grid grid-cols-2 gap-[8px]">
            {modes.map(({ id, Icon, title, description, isOff }) => (
              <button
                key={id}
                type="button"
                disabled={isOff}
                aria-pressed={setup.mode === id}
                className={`flex flex-col gap-[4px] p-[14px] rounded-[14px] border text-start disabled:opacity-50 ${
                  setup.mode === id
                    ? "border-primary bg-accent text-accent-foreground"
                    : "border-border enabled:hover:bg-muted"
                }`}
                onClick={() => setSetup({ ...setup, mode: id })}
              >
                <Icon className="w-[18px] h-[18px] text-primary" />
                <span className="text-[15px] font-semibold">{title}</span>
                <span className="text-[13px] text-muted-foreground">
                  {description}
                </span>
              </button>
            ))}
          </div>
          {!canRecordOnline && (
            <div className="text-[13px] text-muted-foreground">
              {t("Online sessions need Chrome or Edge on a computer.")}
            </div>
          )}
          {setup.mode === "online" && (
            <div className="text-[13px] bg-muted rounded-[12px] px-[14px] py-[10px]">
              {t(
                'Open the call in this browser first. After you press Start, pick the call\'s tab and turn on "Also share tab audio". Headphones give the clearest recording.',
              )}
            </div>
          )}
        </div>

        <div>
          <div className="flex items-center justify-between">
            <Label>{t("Report template")}</Label>
            <button
              type="button"
              className="inline-flex items-center gap-[5px] text-[13px] text-primary"
              onClick={() =>
                void navigate({ to: "/settings/report-templates" })
              }
            >
              <Pencil className="w-[13px] h-[13px]" />
              {t("Edit templates")}
            </button>
          </div>
          <div className="flex flex-wrap gap-[8px]">
            {templates.map((option) => (
              <Chip
                key={option.id}
                active={option.id === template?.id}
                onClick={() => setTemplateId(option.id)}
              >
                {t(option.name)}
              </Chip>
            ))}
          </div>
          {template && (
            <div className="mt-[8px] text-[13px] text-muted-foreground">
              {[
                template.description && t(template.description),
                `${template.sections.length} ${t("sections")}`,
              ]
                .filter(Boolean)
                .join(" · ")}
            </div>
          )}
        </div>

        <label className="flex items-center justify-between gap-[12px]">
          <span className="text-[14px]">{t("Language of the session")}</span>
          <select
            className="!w-auto"
            value={setup.language}
            onChange={(e) => setSetup({ ...setup, language: e.target.value })}
          >
            <option value="auto">{t("Detect automatically")}</option>
            <option value="he">עברית</option>
            <option value="en">English</option>
            <option value="sv">Svenska</option>
          </select>
        </label>

        <label
          className={`flex items-start gap-[10px] rounded-[14px] border px-[14px] py-[12px] cursor-pointer ${
            isConsentMissing
              ? "border-destructive bg-destructive/6"
              : "border-border"
          }`}
        >
          <input
            type="checkbox"
            className="mt-[3px] w-[16px] h-[16px] accent-primary shrink-0"
            checked={hasConsent}
            onChange={(e) => {
              setHasConsent(e.target.checked);
              setIsConsentMissing(false);
            }}
          />
          <span className="text-[14px]">
            {t("The patient agreed to have this session recorded")}
            {isConsentMissing && (
              <span role="alert" className="block text-[13px] text-destructive">
                {t("Tick this to start")}
              </span>
            )}
          </span>
        </label>

        <div className="flex flex-col gap-[10px]">
          {startError && startError !== "cancelled" && (
            <p role="alert" className="text-[13px] text-destructive">
              {t(START_ERRORS[startError])}
            </p>
          )}
          <button
            type="button"
            disabled={!template || phase === "starting"}
            className="h-[48px] rounded-full bg-destructive text-white text-[16px] font-medium flex items-center justify-center gap-[8px] disabled:opacity-50"
            onClick={begin}
          >
            <Mic className="w-[18px] h-[18px]" />
            {phase === "starting" ? t("Starting…") : t("Start recording")}
          </button>
          <div className="flex items-center gap-[6px] text-[13px] text-muted-foreground">
            <Lock className="w-[13px] h-[13px] shrink-0" />
            {t("Audio is deleted when the report is approved, or after 7 days")}
          </div>
        </div>

        <div>
          <button
            type="button"
            disabled={!template || manual.isWriting || phase === "starting"}
            className="text-[14px] text-primary hover:underline disabled:opacity-50"
            onClick={() =>
              void manual
                .write(currentAppointment?.id ?? null, template)
                .then((report) => onDone(report.id))
                .catch(() => {})
            }
          >
            {t("No recording? Write the report yourself")}
          </button>
          {manual.hasFailed && (
            <p role="alert" className="text-[13px] text-destructive">
              {t("That didn't work. Please try again.")}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

function Live() {
  const { translate: t } = useTranslation();
  const { recorder, target, marks, mark, stop } = useRecordingStore();
  const state = useRecorderState(recorder);
  const levels = useLevels(recorder, state.paused);
  const { mode, template } = target!;

  const round =
    "w-[56px] h-[56px] rounded-full border border-border bg-popover flex items-center justify-center hover:bg-muted";
  const control = "flex flex-col items-center gap-[6px] text-[13px]";

  return (
    <div className="grow min-h-0 overflow-y-auto text-foreground">
      <div className="min-h-full mx-auto w-full max-w-[560px] px-[20px] py-[24px] flex flex-col items-center justify-center gap-[22px]">
        <div className="flex items-center gap-[8px]">
          <RecordingPill isPaused={state.paused} />
          <span className="text-[13px] text-muted-foreground">
            {mode === "online" ? t("Online session") : t("In the room")} ·{" "}
            {t(template.name)}
          </span>
        </div>
        <div
          dir="ltr"
          className="text-[60px] leading-none font-light tabular-nums tracking-tight"
        >
          {formatClock(state.seconds)}
        </div>
        <div aria-hidden className="flex items-center gap-[3px] h-[64px]">
          {levels.map((level, i) => (
            <span
              key={i}
              className="w-[5px] rounded-full bg-primary transition-[height] duration-100"
              style={{
                height: `${Math.round(8 + level * 56)}px`,
                opacity: state.paused ? 0.3 : 0.45 + level * 0.55,
              }}
            />
          ))}
        </div>

        <div className="flex items-start gap-[26px]">
          <button
            type="button"
            className={control}
            onClick={() =>
              state.paused ? recorder?.resume() : recorder?.pause()
            }
          >
            <span className={round}>
              {state.paused ? (
                <Play className="w-[20px] h-[20px]" />
              ) : (
                <Pause className="w-[20px] h-[20px]" />
              )}
            </span>
            {state.paused ? t("Resume") : t("Pause")}
          </button>
          <button type="button" className={control} onClick={() => void stop()}>
            <span className="w-[72px] h-[72px] -mt-[8px] rounded-full bg-destructive text-white flex items-center justify-center shadow-lg">
              <Square className="w-[24px] h-[24px] fill-current" />
            </span>
            {t("Finish and write")}
          </button>
          <button type="button" className={control} onClick={mark}>
            <span className={round}>
              <Bookmark className="w-[20px] h-[20px]" />
            </span>
            {t("Mark moment")}
            {marks > 0 && ` (${marks})`}
          </button>
        </div>

        <div className="flex flex-col gap-[8px] text-[13px] text-muted-foreground">
          {state.connectionProblem ? (
            <Fact Icon={CloudAlert} className="text-warning-strong">
              {t(
                "Connection problem. Keep recording: the audio is kept here and sent when the connection is back.",
              )}
            </Fact>
          ) : (
            <Fact Icon={Check}>
              {t("Saved to the clinic's secure storage as you go")}
            </Fact>
          )}
          {state.callAudioLost && (
            <Fact Icon={Monitor} className="text-destructive">
              {t(
                "The call tab stopped sharing. Only your microphone is being recorded now.",
              )}
            </Fact>
          )}
          <Fact Icon={Check}>
            {t("You can go to another page, the recording continues")}
          </Fact>
          {marks > 0 && (
            <Fact Icon={Bookmark}>
              {t("Marked moments show up in the transcript")}
            </Fact>
          )}
        </div>
      </div>
    </div>
  );
}

function Fact({
  Icon,
  className = "",
  children,
}: {
  Icon: typeof Check;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={`flex items-start gap-[8px] ${className}`}>
      <Icon className="w-[15px] h-[15px] mt-[2px] shrink-0" />
      {children}
    </div>
  );
}

export function RecordingPill({ isPaused }: { isPaused: boolean }) {
  const { translate: t } = useTranslation();
  return (
    <span className="inline-flex items-center gap-[6px] h-[24px] px-[10px] rounded-full bg-destructive/12 text-destructive-strong text-[13px] font-semibold whitespace-nowrap">
      <span
        className={`w-[8px] h-[8px] rounded-full bg-destructive ${isPaused ? "" : "animate-pulse"}`}
      />
      {isPaused ? t("Paused") : t("Recording")}
    </span>
  );
}

function Saving() {
  const { translate: t } = useTranslation();
  const { recorder, hasSaveError, stop } = useRecordingStore();
  const { waiting } = useRecorderState(recorder);

  return (
    <Centered
      title={hasSaveError ? t("Not saved yet") : t("Saving the recording")}
    >
      {!hasSaveError && <Spinner size={28} />}
      <p className="text-[14px] text-muted-foreground">
        {hasSaveError
          ? t("Could not save the recording. Please try again.")
          : waiting > 0
            ? t("Uploading the last {{1}} parts…").replace(
                "{{1}}",
                String(waiting),
              )
            : t("Putting the recording together…")}
      </p>
      {hasSaveError && (
        <Btn kind="primary" onClick={() => void stop()}>
          {t("Try again")}
        </Btn>
      )}
    </Centered>
  );
}

function Writing({
  report: { recordingId, status },
  onBack,
}: {
  report: WritingReport;
  onBack: () => void;
}) {
  const { translate: t } = useTranslation();
  const writeByHand = useRecordingStore((state) => state.writeByHand);
  const [isBusy, setIsBusy] = useState(false);

  if (status === "failed") {
    return (
      <Centered title={t("The report couldn't be written")}>
        <p className="text-[14px] text-muted-foreground max-w-[340px]">
          {t(
            "The recording is saved. You can write the report yourself from the template.",
          )}
        </p>
        <div className="flex gap-[8px]">
          <Btn
            kind="primary"
            disabled={isBusy}
            onClick={() => {
              setIsBusy(true);
              void writeByHand(recordingId).finally(() => setIsBusy(false));
            }}
          >
            {t("Write it myself")}
          </Btn>
          <Btn onClick={onBack}>{t("Back")}</Btn>
        </div>
      </Centered>
    );
  }

  const steps = [
    t("The recording is saved"),
    t("Turning the session into text"),
    t("Writing the report"),
  ];
  const current = status === "transcribing" ? 1 : 2;

  return (
    <Centered title={t("Preparing the report")}>
      <ol className="flex flex-col gap-[12px] text-[15px] text-start">
        {steps.map((step, i) => (
          <li
            key={step}
            className={`flex items-center gap-[10px] ${i > current ? "text-muted-foreground" : ""}`}
          >
            <span className="w-[18px] h-[18px] shrink-0 flex items-center justify-center">
              {i < current ? (
                <Check className="w-[18px] h-[18px] text-success-strong" />
              ) : i === current ? (
                <Spinner size={18} />
              ) : (
                <span className="w-[8px] h-[8px] rounded-full bg-border" />
              )}
            </span>
            {step}
          </li>
        ))}
      </ol>
      <p className="text-[14px] text-muted-foreground max-w-[340px]">
        {t(
          "This takes a minute or two. You can go on working, we will tell you when the report is ready.",
        )}
      </p>
      <Btn onClick={onBack}>{t("Back to the list")}</Btn>
    </Centered>
  );
}
