export function formatCallDuration(seconds: number): string {
  const rest = String(seconds % 60).padStart(2, "0");
  return `${Math.floor(seconds / 60)}:${rest}`;
}

export const CALL_STATUS_LABELS: Record<string, string> = {
  dialing: "Call",
  ringing: "Call",
  in_progress: "Call in progress",
  completed: "Call answered",
  busy: "Line was busy",
  no_answer: "Call not answered",
  failed: "Call failed",
  canceled: "Call canceled",
  not_connected: "Call didn't connect",
};

/** Long enough for a slow microphone; a call dials right after it. */
const CONNECT_WINDOW_MS = 60 * 1000;

/** Nothing reports a call that never got through, so its row stays at one of
 *  the first two steps. Until the window is over it may still be starting. */
export function withConnectionResult<
  T extends { status: string; created_at: string },
>(calls: T[]): T[] {
  return calls.flatMap((call) => {
    if (!["created", "dialing"].includes(call.status)) return [call];
    if (Date.now() - Date.parse(call.created_at) > CONNECT_WINDOW_MS) {
      return [{ ...call, status: "not_connected" }];
    }
    return call.status === "created" ? [] : [call];
  });
}
