export function formatCallDuration(seconds: number): string {
  const rest = String(seconds % 60).padStart(2, "0");
  return `${Math.floor(seconds / 60)}:${rest}`;
}

export const CALL_STATUS_LABELS: Record<string, string> = {
  dialing: "Call",
  ringing: "Call",
  in_progress: "Call in progress",
  completed: "Call",
  busy: "Line was busy",
  no_answer: "Call not answered",
  failed: "Call failed",
  canceled: "Call canceled",
};
