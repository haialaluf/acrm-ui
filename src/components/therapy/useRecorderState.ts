import { useSyncExternalStore } from "react";
import type { RecorderState, SessionRecorder } from "./sessionRecorder";

const IDLE_STATE: RecorderState = {
  seconds: 0,
  paused: false,
  uploaded: 0,
  waiting: 0,
  connectionProblem: false,
  callAudioLost: false,
};

export function useRecorderState(recorder: SessionRecorder | null) {
  return useSyncExternalStore(
    recorder?.subscribe ?? (() => () => {}),
    recorder?.getState ?? (() => IDLE_STATE),
  );
}

export const formatClock = (seconds: number) =>
  [Math.floor(seconds / 60), seconds % 60]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");
