import { useEffect, useRef, useState, type ReactNode } from "react";
import dayjs from "dayjs";
import "dayjs/locale/he";
import {
  ArrowLeft,
  Bookmark,
  Check,
  Copy,
  Eye,
  Pause,
  Play,
  Plus,
  Trash2,
  VolumeX,
} from "lucide-react";
import SessionAiIcon from "./SessionAiIcon";
import ConfirmModal from "@/components/ConfirmModal";
import { Btn, Chip, IconBtn } from "@/components/leads/LeadBits";
import { useMomentPlayer } from "./useMomentPlayer";
import { useTranslation } from "@/hooks/useTranslation";
import { useContactAppointments } from "@/queries/useContactAppointments";
import type { ContactWithAddressesRow } from "@/supabase/client";
import { fill } from "@/utils/fill";
import type { SessionReport } from "./therapyStore";
import {
  useDeleteSessionReport,
  useSaveSessionReport,
} from "@/queries/useSessionReports";

/** A Hebrew line reads right to left whole: time, speaker and words. */
const HEBREW = /[\u0590-\u05FF]/;

const AUTOSAVE_DELAY_MS = 1000;

function reportText(report: SessionReport, t: (key: string) => string) {
  return report.sections
    .map((s) => {
      const body = [
        s.checked?.map((option) => t(option)).join(", "),
        (fieldRows(s.value) ?? [])
          .map((row) => `${t(row.label)}: ${row.text}`)
          .join("\n") || s.value,
      ]
        .filter(Boolean)
        .join("\n");
      return `${t(s.title)}\n${body || "—"}`;
    })
    .join("\n\n");
}

const toSeconds = (at: string) =>
  at.split(":").reduce((total, part) => total * 60 + Number(part), 0);

/** The line (1-based) being said at a moment. */
const lineAt = (transcript: SessionReport["transcript"], seconds: number) =>
  Math.max(
    1,
    transcript.filter((line) => toSeconds(line.at) <= seconds).length,
  );

type Section = SessionReport["sections"][number];

const isEmpty = (s: Section) =>
  !s.flagged &&
  !s.checked?.length &&
  (fieldRows(s.value)?.map((row) => row.text) ?? [s.value]).every(
    (text) => !text.trim(),
  );

export default function SessionReportView({
  report: saved,
  contact,
  onBack,
  onClose,
  onApproved,
  onDeleted,
  aiOpen,
  onToggleAi,
  focusLine,
}: {
  report: SessionReport;
  contact: ContactWithAddressesRow;
  /** Shows a way back in the header. */
  onBack?: () => void;
  onClose: () => void;
  onApproved: () => void;
  onDeleted: () => void;
  aiOpen: boolean;
  onToggleAi: () => void;
  /** A transcript line (1-based) to open, e.g. from a Patient AI citation. */
  focusLine?: number;
}) {
  const { translate: t, currentLanguage } = useTranslation();
  const save = useSaveSessionReport();
  const remove = useDeleteSessionReport();
  const { data: appointments } = useContactAppointments(contact.id);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const player = useMomentPlayer(saved.id);
  const canListen = !!saved.hasAudio;
  const [report, setReport] = useState(saved);
  const [dirty, setDirty] = useState(false);
  const [view, setView] = useState<"report" | "transcript">(
    focusLine ? "transcript" : "report",
  );
  const [highlight, setHighlight] = useState<number[]>(
    focusLine ? [focusLine] : [],
  );
  const hasTranscript = report.transcript.length > 0;
  const isApproved = report.status === "approved";
  /** Sections with nothing in them wait at the end, unless the report is
   *  written by hand and everything starts out empty. */
  const [folded, setFolded] = useState(
    () =>
      new Set(
        saved.transcript.length
          ? saved.sections.flatMap((s, i) => (isEmpty(s) ? [i] : []))
          : [],
      ),
  );
  const [unfolded, setUnfolded] = useState<number | null>(null);

  const [shownLine, setShownLine] = useState(focusLine);
  if (shownLine !== focusLine) {
    setShownLine(focusLine);
    if (focusLine) openLines([focusLine]);
  }

  useEffect(() => {
    if (view !== "transcript" || !highlight.length) return;
    document
      .getElementById(`transcript-line-${highlight[0]}`)
      ?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [view, highlight]);

  useEffect(() => {
    if (unfolded === null) return;
    document
      .getElementById(sectionId(unfolded))
      ?.querySelector<HTMLElement>("textarea, button")
      ?.focus();
  }, [unfolded]);
  const [copied, setCopied] = useState(false);

  // Each pause in typing writes one new version of the document to S3,
  // rather than one per keystroke.
  useEffect(() => {
    if (!dirty) return;
    const timer = window.setTimeout(() => {
      setDirty(false);
      save.mutate(report);
    }, AUTOSAVE_DELAY_MS);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- save identity changes every render
  }, [report, dirty]);

  const pending = useRef<{ value: typeof report; dirty: boolean }>({
    value: report,
    dirty,
  });
  useEffect(() => {
    pending.current = { value: report, dirty };
  }, [report, dirty]);
  useEffect(
    () => () => {
      if (pending.current.dirty) save.mutate(pending.current.value);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps -- flush once, on leaving
    [],
  );

  function openLines(lines: number[]) {
    setHighlight(lines);
    setView("transcript");
  }

  function update(index: number, patch: Partial<Section>) {
    setReport({
      ...report,
      sections: report.sections.map((s, i) =>
        i === index ? { ...s, ...patch } : s,
      ),
    });
    setDirty(true);
  }

  function unfold(index: number) {
    setFolded(new Set([...folded].filter((i) => i !== index)));
    setUnfolded(index);
  }

  const toCheck = report.sections.flatMap((s, i) => (s.flagged ? [i] : []));

  function goToCheck(index = toCheck[0]) {
    setHighlight([]);
    setView("report");
    // The report may only be drawn after switching from the transcript.
    requestAnimationFrame(() =>
      document
        .getElementById(sectionId(index))
        ?.scrollIntoView({ block: "center", behavior: "smooth" }),
    );
  }

  function markChecked(index: number) {
    update(index, { flagged: false });
    const next = toCheck.find((i) => i > index) ?? toCheck[0];
    if (next !== index) goToCheck(next);
  }

  const session = appointments?.find((a) => a.id === report.appointmentId);
  const minutes = Math.round(report.durationSeconds / 60);
  const marks = (report.marks ?? []).map((seconds) =>
    lineAt(report.transcript, seconds),
  );
  const subtitle = [
    t(report.templateName),
    dayjs(session?.starts_at ?? report.createdAt)
      .locale(currentLanguage)
      .format("ddd D MMM, HH:mm"),
    hasTranscript &&
      (minutes < 1
        ? t("Less than a minute recorded")
        : `${minutes} ${t("min")}`),
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <div className="@container flex flex-col grow min-h-0 min-w-0 relative bg-background text-foreground">
      <div className="header gap-[10px]">
        {onBack && <BackToList onClick={onBack} />}
        <div className="grow min-w-0">
          <div className="flex items-center gap-[8px]">
            <div className="text-[16px] font-semibold truncate">
              {contact.name || t("No name")}
            </div>
            <span
              className={
                "text-[13px] font-semibold px-[10px] rounded-full whitespace-nowrap shrink-0 " +
                (isApproved
                  ? "bg-success/15 text-success-strong"
                  : "bg-muted text-muted-foreground")
              }
            >
              {isApproved ? t("Approved") : t("Draft")}
            </span>
          </div>
          <div className="text-[13px] leading-[17px] text-muted-foreground truncate">
            {subtitle}
          </div>
        </div>
        {hasTranscript && (
          <Btn
            aria-pressed={aiOpen}
            title={t("Ask about this session")}
            aria-label={t("Ask about this session")}
            className={`shrink-0 @max-[620px]:w-[36px] @max-[620px]:px-0 ${aiOpen ? "bg-accent" : ""}`}
            onClick={onToggleAi}
          >
            <SessionAiIcon className="w-[16px] h-[16px]" />
            <span className="@max-[620px]:hidden">
              {t("Ask about this session")}
            </span>
          </Btn>
        )}
      </div>

      <div className="grow min-h-0 overflow-y-auto">
        <div className="mx-auto w-full max-w-[720px] px-[20px] py-[16px] flex flex-col gap-[14px]">
          {hasTranscript && (
            <div className="self-start flex p-[3px] bg-muted rounded-full gap-[2px]">
              {(["report", "transcript"] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  aria-pressed={view === v}
                  className={
                    "min-w-[96px] text-[14px] px-[16px] py-[6px] rounded-full " +
                    (view === v
                      ? "bg-popover text-card-foreground shadow-sm"
                      : "text-muted-foreground")
                  }
                  onClick={() => {
                    setHighlight([]);
                    setView(v);
                  }}
                >
                  {v === "report" ? t("Summary") : t("Transcript")}
                </button>
              ))}
            </div>
          )}
          {player.failed && (
            <div className="text-[13px] text-destructive">
              {t("The recording couldn't be played. Please try again.")}
            </div>
          )}
          {view === "transcript" && hasTranscript ? (
            <>
              {!canListen && (
                <div className="flex items-center gap-[6px] text-[13px] text-muted-foreground">
                  <VolumeX className="w-[14px] h-[14px] shrink-0" />
                  {t(
                    "The recording was deleted. Only the transcript can be read.",
                  )}
                </div>
              )}
              {marks.length > 0 && (
                <div className="flex flex-wrap items-center gap-[8px] text-[13px] text-muted-foreground">
                  {t("Moments you marked")}
                  {[...new Set(marks)].map((line) => (
                    <Chip key={line} onClick={() => setHighlight([line])}>
                      <Bookmark className="w-[13px] h-[13px] text-primary" />
                      <span dir="ltr">{report.transcript[line - 1].at}</span>
                    </Chip>
                  ))}
                </div>
              )}
              {report.transcript.map((line, i) => (
                <div
                  key={i}
                  id={`transcript-line-${i + 1}`}
                  dir={HEBREW.test(line.text) ? "rtl" : undefined}
                  className={
                    "flex gap-[10px] text-[15px] rounded-[10px] -mx-[8px] px-[8px] py-[6px] " +
                    (player.playing?.key === `line-${i}`
                      ? "bg-warning/15"
                      : highlight.includes(i + 1)
                        ? "bg-accent"
                        : "")
                  }
                >
                  {canListen && (
                    <PlayButton
                      playing={player.playing?.key === `line-${i}`}
                      onClick={() => void player.play(`line-${i}`, line.at)}
                    />
                  )}
                  <span
                    className="text-[13px] text-muted-foreground tabular-nums w-[40px] shrink-0 pt-[2px]"
                    dir="ltr"
                  >
                    {line.at}
                  </span>
                  <div className="grow min-w-0">
                    <div className="text-[13px] text-muted-foreground">
                      {line.speaker === "therapist" ? t("You") : contact.name}
                    </div>
                    <div className="leading-[1.5]" dir="auto">
                      {line.text}
                    </div>
                  </div>
                  {marks.includes(i + 1) && (
                    <span
                      title={t("A moment you marked")}
                      className="shrink-0 text-primary pt-[2px]"
                    >
                      <Bookmark className="w-[16px] h-[16px] fill-current" />
                    </span>
                  )}
                </div>
              ))}
            </>
          ) : (
            <>
              {report.sections.map((s, i) =>
                folded.has(i) ? null : (
                  <ReportSection
                    key={i}
                    id={sectionId(i)}
                    section={s}
                    isApproved={isApproved}
                    onChange={(patch) => update(i, patch)}
                    onChecked={() => markChecked(i)}
                  >
                    {!!s.sources?.length && hasTranscript && (
                      <SourceMoments
                        id={`section-${i}`}
                        sources={s.sources}
                        transcript={report.transcript}
                        canListen={canListen}
                        player={player}
                        t={t}
                        onOpen={() => openLines(s.sources ?? [])}
                      />
                    )}
                  </ReportSection>
                ),
              )}
              {folded.size > 0 && (
                <div>
                  <h3 className="text-[14px] font-semibold mb-[8px]">
                    {t("Did not come up in the session")}
                  </h3>
                  <div className="flex flex-wrap gap-[8px]">
                    {[...folded].map((i) => (
                      <Chip key={i} onClick={() => unfold(i)}>
                        <Plus className="w-[13px] h-[13px]" />
                        {t(report.sections[i].title)}
                      </Chip>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      <div className="shrink-0 px-[16px] py-[12px] border-t border-border flex flex-wrap items-center gap-[8px]">
        <Btn
          title={t("Copy")}
          aria-label={t("Copy")}
          className="shrink-0 @max-[480px]:w-[36px] @max-[480px]:px-0"
          onClick={() => {
            void navigator.clipboard.writeText(reportText(report, t));
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          }}
        >
          {copied ? (
            <Check className="w-[15px] h-[15px]" />
          ) : (
            <Copy className="w-[15px] h-[15px]" />
          )}
          <span className="@max-[480px]:hidden">{t("Copy")}</span>
        </Btn>
        <IconBtn
          title={t("Delete")}
          aria-label={t("Delete")}
          disabled={remove.isPending}
          onClick={() => setConfirmDelete(true)}
        >
          <Trash2 className="w-[16px] h-[16px]" />
        </IconBtn>
        <span
          role="status"
          className={`text-[13px] whitespace-nowrap ${save.isError ? "text-destructive" : "text-muted-foreground"}`}
        >
          {save.isError
            ? t("Not saved")
            : dirty || save.isPending
              ? t("Saving…")
              : t("Saved")}
        </span>
        {isApproved ? (
          <Btn className="ms-auto" onClick={onClose}>
            {t("Close")}
          </Btn>
        ) : toCheck.length ? (
          <Btn kind="primary" className="ms-auto" onClick={() => goToCheck()}>
            <Eye className="w-[15px] h-[15px]" />
            {toCheck.length === 1
              ? t("One part left to check")
              : fill(t, "{n} parts left to check", { n: toCheck.length })}
          </Btn>
        ) : (
          <Btn
            kind="primary"
            className="ms-auto"
            disabled={save.isPending}
            onClick={() => {
              setDirty(false);
              save.mutate(
                { ...report, status: "approved" },
                { onSuccess: onApproved },
              );
            }}
          >
            <Check className="w-[15px] h-[15px]" />
            {t("Approve the report")}
          </Btn>
        )}
      </div>
      <ConfirmModal
        open={confirmDelete}
        title={t("Delete this report?")}
        body={t(
          "The report, its recording and its Session AI chats are deleted for good. This can't be undone.",
        )}
        confirmLabel={t("Delete")}
        loading={remove.isPending}
        onConfirm={() =>
          remove.mutate(report.id, {
            onSuccess: () => {
              // Leaving would otherwise save it again.
              pending.current.dirty = false;
              setDirty(false);
              onDeleted();
            },
            onSettled: () => setConfirmDelete(false),
          })
        }
        onCancel={() => setConfirmDelete(false)}
      />
    </div>
  );
}

const sectionId = (index: number) => `report-section-${index}`;

export function BackToList({ onClick }: { onClick: () => void }) {
  const { translate: t } = useTranslation();
  return (
    <button
      type="button"
      className="shrink-0 h-[36px] px-[8px] rounded-full inline-flex items-center gap-[6px] text-[14px] text-primary whitespace-nowrap hover:bg-muted"
      title={t("Back to the list")}
      aria-label={t("Back to the list")}
      onClick={onClick}
    >
      <ArrowLeft className="w-[20px] h-[20px]" />
      <span className="hidden xl:inline">{t("Back to the list")}</span>
    </button>
  );
}

const FIELD =
  "resize-none bg-transparent outline-none text-[15px] leading-[1.5] placeholder:text-muted-foreground field-sizing-content";

function ReportSection({
  id,
  section: s,
  isApproved,
  onChange,
  onChecked,
  children,
}: {
  id: string;
  section: Section;
  isApproved: boolean;
  onChange: (patch: Partial<Section>) => void;
  onChecked: () => void;
  children: ReactNode;
}) {
  const { translate: t } = useTranslation();
  const rows = fieldRows(s.value);

  return (
    <section
      id={id}
      className={
        "flex flex-col gap-[6px] " +
        (s.flagged
          ? "bg-warning/10 border border-warning/40 rounded-[14px] px-[14px] py-[12px]"
          : "pb-[14px] border-b border-border")
      }
    >
      <div className="flex items-center gap-[8px] min-h-[24px]">
        <h3 className="text-[14px] font-semibold" dir="auto">
          {t(s.title)}
        </h3>
        {s.flagged && (
          <Btn
            className="ms-auto !h-[30px] shrink-0 bg-background"
            title={t("Mark as checked")}
            onClick={onChecked}
          >
            <Check className="w-[14px] h-[14px]" />
            {t("I checked")}
          </Btn>
        )}
      </div>
      {s.flagged && s.check && (
        <div
          className="text-[13px] leading-[1.45] text-warning-strong"
          dir="auto"
        >
          {s.check}
        </div>
      )}
      {s.options ? (
        <div className="flex flex-col gap-[8px]">
          {s.options.map((option) => {
            const isOn = !!s.checked?.includes(option);
            return (
              <label
                key={option}
                className="flex items-start gap-[8px] text-[15px] cursor-pointer"
              >
                <input
                  type="checkbox"
                  className="mt-[4px] w-[16px] h-[16px] accent-primary shrink-0"
                  checked={isOn}
                  onChange={() =>
                    onChange({
                      // Choosing an answer is checking it.
                      flagged: false,
                      checked: isOn
                        ? (s.checked ?? []).filter((c) => c !== option)
                        : [...(s.checked ?? []), option],
                    })
                  }
                />
                {t(option)}
              </label>
            );
          })}
          {(s.value || !isApproved) && (
            <textarea
              className={FIELD}
              dir={s.value ? "auto" : undefined}
              rows={1}
              aria-label={t("Notes")}
              placeholder={t("Notes")}
              value={s.value}
              onChange={(e) => onChange({ value: e.target.value })}
            />
          )}
        </div>
      ) : rows ? (
        <FieldRows
          rows={rows}
          placeholder={t("Not discussed")}
          onChange={(value) => onChange({ value })}
        />
      ) : (
        <textarea
          className={FIELD}
          rows={1}
          aria-label={t(s.title)}
          placeholder={t("Write here")}
          dir={s.value ? "auto" : undefined}
          value={s.value}
          onChange={(e) => onChange({ value: e.target.value })}
        />
      )}
      {children}
    </section>
  );
}

type Moment = { line: number; at: string };

function PlayButton({
  playing,
  onClick,
}: {
  playing: boolean;
  onClick: () => void;
}) {
  const Icon = playing ? Pause : Play;
  return (
    <button
      type="button"
      className={
        "w-[22px] h-[22px] rounded-full flex items-center justify-center shrink-0 " +
        (playing
          ? "bg-primary text-primary-foreground"
          : "bg-accent text-primary")
      }
      onClick={onClick}
    >
      <Icon className="w-[11px] h-[11px] fill-current" />
    </button>
  );
}

type FieldRow = { label: string; text: string };

/** A sub-fields section is stored as "Field: value" lines. */
function fieldRows(value: string): FieldRow[] | null {
  const lines = value.split("\n");
  if (lines.length < 2) return null;
  const rows = lines.map((line) => /^([^:]{1,60}):[ \t]?(.*)$/.exec(line));
  return rows.every(Boolean)
    ? rows.map((m) => ({ label: m![1], text: m![2] }))
    : null;
}

function FieldRows({
  rows,
  placeholder,
  onChange,
}: {
  rows: FieldRow[];
  placeholder: string;
  onChange: (value: string) => void;
}) {
  const { translate: t } = useTranslation();
  return (
    <div className="flex flex-col gap-[8px]">
      {rows.map((row, j) => (
        <div key={j} className="flex flex-col">
          <div className="text-[13px] text-muted-foreground" dir="auto">
            {t(row.label)}
          </div>
          <textarea
            className={FIELD}
            rows={1}
            placeholder={placeholder}
            dir={row.text ? "auto" : undefined}
            value={row.text}
            onChange={(e) =>
              onChange(
                rows
                  .map(
                    (r, k) =>
                      `${r.label}: ${k === j ? e.target.value.replace(/\n/g, " ") : r.text}`,
                  )
                  .join("\n"),
              )
            }
          />
        </div>
      ))}
    </div>
  );
}

const MAX_MOMENTS = 3;

function SourceMoments({
  id,
  sources,
  transcript,
  canListen,
  player,
  t,
  onOpen,
}: {
  id: string;
  sources: number[];
  transcript: SessionReport["transcript"];
  canListen: boolean;
  player: ReturnType<typeof useMomentPlayer>;
  t: (key: string) => string;
  onOpen: () => void;
}) {
  const moments: Moment[] = [...sources]
    .sort((a, b) => a - b)
    .flatMap((line) =>
      transcript[line - 1] ? [{ line, at: transcript[line - 1].at }] : [],
    );
  if (!moments.length) return null;
  const keyOf = (m: Moment) => `${id}-${m.line}`;
  const playingHere = moments.find((m) => keyOf(m) === player.playing?.key);

  if (!canListen || moments.length === 1) {
    const [only] = moments;
    return (
      <div className="self-start flex items-center gap-[6px]">
        {canListen && (
          <PlayButton
            playing={!!playingHere}
            onClick={() => void player.play(keyOf(only), only.at)}
          />
        )}
        <button
          type="button"
          className="text-[13px] text-primary"
          onClick={onOpen}
        >
          {t("From the session")} · {only.at}
        </button>
        {playingHere && <ClipProgress value={player.playing!.progress} />}
      </div>
    );
  }

  const shown = moments.slice(0, MAX_MOMENTS);
  const more = moments.length - shown.length;
  return (
    <div className="self-start flex flex-wrap items-center gap-[6px]">
      <button
        type="button"
        className="text-[13px] text-primary"
        onClick={onOpen}
      >
        {t("From the session")}:
      </button>
      {shown.map((m) => (
        <span
          key={m.line}
          className="inline-flex items-center gap-[5px] ps-[3px] pe-[8px] py-[2px] rounded-full border border-border"
        >
          <PlayButton
            playing={player.playing?.key === keyOf(m)}
            onClick={() => void player.play(keyOf(m), m.at)}
          />
          <span className="text-[13px] text-primary tabular-nums" dir="ltr">
            {m.at}
          </span>
        </span>
      ))}
      {more > 0 && (
        <button
          type="button"
          className="text-[13px] text-primary px-[8px] py-[2px] rounded-full border border-dashed border-border"
          dir="ltr"
          onClick={onOpen}
        >
          +{more}
        </button>
      )}
      {playingHere && <ClipProgress value={player.playing!.progress} />}
    </div>
  );
}

function ClipProgress({ value }: { value: number }) {
  return (
    <span className="w-[60px] h-[4px] rounded-full bg-border overflow-hidden">
      <span
        className="block h-full bg-primary"
        style={{ width: `${Math.round(value * 100)}%` }}
      />
    </span>
  );
}
