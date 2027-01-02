import type { StatusTone } from "@/components/StatusBadge";
import type { ListedContact } from "@/supabase/client";
import { contactAddressRows } from "./ContactAddressUtils";

type Look = { label: string; tone: StatusTone };

const RESULTS: Record<string, Look> = {
  booked: { label: "Callback set", tone: "success" },
  no_answer: { label: "No answer", tone: "warning" },
  not_interested: { label: "Not interested", tone: "neutral" },
  call_later: { label: "No time agreed", tone: "primary" },
  unclear: { label: "No time agreed", tone: "primary" },
  wrong_person: { label: "Wrong person", tone: "neutral" },
  do_not_call: { label: "Asked not to be called", tone: "destructive" },
  failed: { label: "Call failed", tone: "destructive" },
};

const STATUSES: Record<string, Look> = {
  waiting: { label: "Waiting", tone: "neutral" },
  calling: { label: "In a call now", tone: "success" },
  canceled: { label: "Not called", tone: "neutral" },
};

/** What to say about one call, as an English i18n key. */
export function agentCallLook(call: {
  status: string;
  result: string | null;
}): Look {
  return (
    RESULTS[call.result ?? ""] ?? STATUSES[call.status] ?? STATUSES.waiting
  );
}

const BATCH_LOOKS: Record<string, Look> = {
  running: { label: "Calling now", tone: "warning" },
  paused: { label: "Paused", tone: "neutral" },
  stopped: { label: "Stopped", tone: "neutral" },
  finished: { label: "Finished", tone: "success" },
};

/** Outside the calling hours, a round that is under way waits for them. */
export function agentCallBatchLook(
  batch: { status: string; calls: { status: string }[] },
  isCallingTime = true,
): Look {
  const { status, calls } = batch;
  if (
    status === "running" &&
    !isCallingTime &&
    !calls.some((call) => call.status === "calling")
  ) {
    return STATUSES.waiting;
  }
  return BATCH_LOOKS[status] ?? BATCH_LOOKS.finished;
}

export function agentCallCounts(
  calls: { status: string; result: string | null }[],
) {
  const count = (test: (call: (typeof calls)[number]) => boolean) =>
    calls.filter(test).length;
  const withResult = (result: string) => count((c) => c.result === result);
  return {
    total: calls.length,
    finished: count((c) => c.status === "finished"),
    calling: count((c) => c.status === "calling"),
    waiting: count((c) => c.status === "waiting"),
    booked: withResult("booked"),
    answered: count(
      (c) => !!c.result && !["no_answer", "failed"].includes(c.result),
    ),
  };
}

const PREFIX = "calls-";

/** An agent call batch shares the broadcasts' address. Their own keys are
 *  base64 of a date, which never starts like this. */
export const agentCallBatchKey = (batchId: string) => `${PREFIX}${batchId}`;

export function agentCallBatchId(key: string): string | null {
  return key.startsWith(PREFIX) ? key.slice(PREFIX.length) : null;
}

/** The addresses of a contact that hold a phone number to dial. Some contacts
 *  hide theirs behind an id. */
export function callableAddresses(contact: ListedContact) {
  return contactAddressRows(contact, "whatsapp").filter(({ address, extra }) =>
    [address, (extra as { phone_number?: unknown } | null)?.phone_number].some(
      (value) => typeof value === "string" && /^\+?\d{7,15}$/.test(value),
    ),
  );
}
