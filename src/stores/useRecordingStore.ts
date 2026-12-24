import { create } from "zustand";
import {
  RecorderStartError,
  reportProgress,
  SessionRecorder,
  type RecordingMode,
} from "@/components/therapy/sessionRecorder";
import {
  emptySections,
  type ReportTemplate,
} from "@/components/therapy/templates";
import { saveSessionReport } from "@/queries/useSessionReports";

export type PatientBase = "/people" | "/contacts";

export type RecordingTarget = {
  organizationId: string;
  contactId: string;
  name: string;
  appointmentId: string | null;
  template: ReportTemplate;
  mode: RecordingMode;
  language: string;
  /** The pages it was started from, to go back to. */
  base: PatientBase;
};

export type StartError = RecorderStartError["reason"] | "no-region";

/** A finished recording on its way to becoming a report. */
export type WritingReport = {
  recordingId: string;
  target: RecordingTarget;
  seconds: number;
  status: "transcribing" | "writing" | "failed" | "done";
  reportId: string | null;
};

type RecordingState = {
  phase: "idle" | "starting" | "recording" | "saving";
  target: RecordingTarget | null;
  recorder: SessionRecorder | null;
  marks: number;
  startError: StartError | null;
  hasSaveError: boolean;
  writing: WritingReport[];
  /** The recording whose own page is open, so its report needs no notice. */
  watchedId: string | null;
  start: (target: RecordingTarget) => Promise<void>;
  mark: () => void;
  stop: () => Promise<void>;
  /** Turns the microphone off. What was already saved stays on the server. */
  release: () => void;
  writeByHand: (recordingId: string) => Promise<void>;
  dismiss: (recordingId: string) => void;
  watch: (recordingId: string | null) => void;
  clearStartError: () => void;
};

/** Whose session is being recorded right now. */
export const recordingContactId = ({ phase, target }: RecordingState) =>
  phase === "recording" || phase === "saving" ? target!.contactId : null;

const PROGRESS_EVERY_MS = 4000;

const IDLE = {
  phase: "idle" as const,
  target: null,
  recorder: null,
  marks: 0,
  hasSaveError: false,
};

/** The session being recorded. Kept outside the pages, so moving between them
 *  does not stop it. There is one microphone, so one recording at a time. */
const useRecordingStore = create<RecordingState>()((set, get) => {
  const update = (recordingId: string, patch: Partial<WritingReport>) =>
    set(({ writing }) => ({
      writing: writing.map((w) =>
        w.recordingId === recordingId ? { ...w, ...patch } : w,
      ),
    }));

  const find = (recordingId: string) =>
    get().writing.find((w) => w.recordingId === recordingId);

  async function follow(recordingId: string) {
    while (find(recordingId)) {
      const progress = await reportProgress(recordingId).catch(() => null);
      if (progress?.status === "done") {
        return update(recordingId, {
          status: "done",
          reportId: progress.reportId,
        });
      }
      if (progress) update(recordingId, { status: progress.status });
      if (progress?.status === "failed") return;
      await new Promise((r) => setTimeout(r, PROGRESS_EVERY_MS));
    }
  }

  return {
    ...IDLE,
    startError: null,
    writing: [],
    watchedId: null,

    start: async (target) => {
      if (get().phase !== "idle") return;
      set({ ...IDLE, phase: "starting", target, startError: null });
      try {
        const recorder = await SessionRecorder.start({
          contactId: target.contactId,
          appointmentId: target.appointmentId,
          mode: target.mode,
          language: target.language,
          templateId: target.template.id,
        });
        // Signed out while the browser was asking for the microphone.
        if (get().target !== target) return recorder.release();
        set({ phase: "recording", recorder });
      } catch (err) {
        if (get().target !== target) return;
        const reason =
          err instanceof RecorderStartError ? err.reason : "server";
        const isRegionMissing = (err as Error).message.startsWith(
          "Choose where",
        );
        set({ ...IDLE, startError: isRegionMissing ? "no-region" : reason });
      }
    },

    mark: () => {
      const { recorder } = get();
      recorder?.mark();
      set({ marks: recorder?.marks.length ?? 0 });
    },

    stop: async () => {
      const { recorder, target } = get();
      if (!recorder || !target) return;
      set({ phase: "saving", hasSaveError: false });
      try {
        const { transcribing } = await recorder.stop(target.template.id);
        if (get().recorder !== recorder) return;
        const recordingId = recorder.id;
        const finished: WritingReport = {
          recordingId,
          target,
          seconds: recorder.state.seconds,
          status: "transcribing",
          reportId: null,
        };
        set(({ writing }) => ({ ...IDLE, writing: [...writing, finished] }));
        if (transcribing) await follow(recordingId);
        else await get().writeByHand(recordingId);
      } catch {
        if (get().recorder === recorder) set({ hasSaveError: true });
      }
    },

    release: () => {
      get().recorder?.release();
      set({ ...IDLE, writing: [], watchedId: null, startError: null });
    },

    writeByHand: async (recordingId) => {
      const recording = find(recordingId);
      if (!recording) return;
      const { target, seconds } = recording;
      try {
        const report = await saveSessionReport({
          contactId: target.contactId,
          appointmentId: target.appointmentId,
          recordingId,
          templateId: target.template.id,
          templateName: target.template.name,
          durationSeconds: Math.max(seconds, 1),
          status: "draft",
          sections: emptySections(target.template),
          transcript: [],
        });
        update(recordingId, { status: "done", reportId: report.id });
      } catch {
        update(recordingId, { status: "failed" });
      }
    },

    dismiss: (recordingId) =>
      set(({ writing }) => ({
        writing: writing.filter((w) => w.recordingId !== recordingId),
      })),

    watch: (watchedId) => set({ watchedId }),
    clearStartError: () => set({ startError: null }),
  };
});

export default useRecordingStore;
