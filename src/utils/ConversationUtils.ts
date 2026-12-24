import useBoundStore from "@/stores/useBoundStore";
import { inChunks } from "@/utils/groups";
import { uuidv7 } from "@/utils/uuid";
import {
  type AIAgentExtra,
  type ConversationInsert,
  type ConversationRow,
  NO_DEFAULT_AGENT,
  type OrganizationExtra,
  supabase,
} from "@/supabase/client";

/** Separator between the organization address and the counterpart address in a
 *  thread key. Neither a WhatsApp address (digits) nor an Instagram username
 *  can contain it, and it survives a URL hash untouched. */
const THREAD_SEPARATOR = "~";

/**
 * The UI's unit of conversation.
 *
 * The DB may hold several `conversations` rows for the same counterpart - a row
 * can be closed and a new one opened, and `before_insert_on_messages` always
 * attaches new messages to the newest `active` row - but the sidebar shows one
 * entry per counterpart. Rows therefore collapse onto
 * `organization_address ~ contact_address`, matching what `updateConvExtra` and
 * `saveDraft` below already do (they update *every* row for the pair).
 *
 * Conversations with neither a contact nor a group address (the `local`
 * agent-chat ones) fall back to their row id so they never merge with each
 * other. Email always uses the row id: every email is its own conversation
 * (one subject, one header chain), so two emails with the same contact are
 * two threads. Kept in sync with `public.conversations_page`, which builds the
 * same key server-side.
 */
export function threadKey(conv: ConversationRow | ConversationInsert): string {
  const counterpart =
    conv.service === "email"
      ? conv.id
      : (conv.contact_address ?? conv.group_address ?? conv.id);

  return `${conv.organization_address}${THREAD_SEPARATOR}${counterpart}`;
}

/** The thread with a contact on a channel, for linking to it from outside the
 *  inbox (no conversation row in hand). Not for email - see `threadKey`. */
export function contactThreadKey(
  organizationAddress: string,
  contactAddress: string,
): string {
  return `${organizationAddress}${THREAD_SEPARATOR}${contactAddress}`;
}

/** Splits a thread key back into its two halves. The counterpart may itself be
 *  a conversation id (see `threadKey`), which callers detect by shape. */
export function parseThreadKey(key: string) {
  const index = key.indexOf(THREAD_SEPARATOR);

  if (index === -1) {
    return { organizationAddress: key, counterpart: "" };
  }

  return {
    organizationAddress: key.slice(0, index),
    counterpart: key.slice(index + THREAD_SEPARATOR.length),
  };
}

/**
 * The conversation row new messages must be written to: the newest `active`
 * row, mirroring the lookup in `before_insert_on_messages`. Falls back to the
 * newest row of any status so a thread whose rows are all closed can still be
 * rendered (and its history read).
 */
export function primaryConversation(convs: ConversationRow[]) {
  const byNewest = [...convs].sort(
    (a, b) => +new Date(b.created_at || 0) - +new Date(a.created_at || 0),
  );

  return byNewest.find((c) => c.status === "active") ?? byNewest[0];
}

export const PAUSED_CONV_WINDOW = 12 * 60 * 60 * 1000;

const MAX_PAUSE_MINUTES = 30 * 24 * 60;

/**
 * How long the agent stays silent after a human's reply, in ms. Mirrors
 * `pauseWindowMs` in the API's `_shared/conversations.ts` - `extra` is jsonb
 * and can hold anything, so anything out of range falls back to the default.
 * 0 is a valid choice: the agent never pauses.
 */
export function pauseWindowMs(
  agentExtra: AIAgentExtra | null | undefined,
): number {
  const minutes = agentExtra?.pause_after_human_reply_minutes;

  return typeof minutes === "number" &&
    minutes >= 0 &&
    minutes <= MAX_PAUSE_MINUTES
    ? minutes * 60 * 1000
    : PAUSED_CONV_WINDOW;
}

export function assistantState(
  conversation: ConversationRow | undefined,
  orgExtra: OrganizationExtra | null | undefined,
  windowMs: number = PAUSED_CONV_WINDOW,
): "off" | "paused" | "active" {
  const convAgentId = conversation?.extra?.default_agent_id;

  if (convAgentId === NO_DEFAULT_AGENT) return "off";

  if (orgExtra?.default_agent_id === NO_DEFAULT_AGENT && !convAgentId) {
    return "off";
  }

  const paused = conversation?.extra?.paused;

  return paused && +new Date(paused) > +new Date() - windowMs
    ? "paused"
    : "active";
}

/**
 * How long a paused thread has left before its agent answers again, in ms.
 * 0 when the thread is not paused, or the window has already run out - the
 * same boundary `assistantState` uses to stop calling it "paused".
 */
export function pauseRemainingMs(
  conversation: ConversationRow | undefined,
  windowMs: number = PAUSED_CONV_WINDOW,
): number {
  const paused = conversation?.extra?.paused;
  if (!paused) return 0;

  return Math.max(0, +new Date(paused) + windowMs - Date.now());
}

export function organizationDefaultAgent<
  T extends { id: string; created_at: string; extra: { mode?: string } | null },
>(aiAgents: T[], orgExtra: OrganizationExtra | null | undefined) {
  if (orgExtra?.default_agent_id === NO_DEFAULT_AGENT) return undefined;

  const selectable = aiAgents.filter((a) => a.extra?.mode !== "inactive");

  return (
    selectable.find((a) => a.id === orgExtra?.default_agent_id) ??
    [...selectable].sort(
      (a, b) => +new Date(a.created_at) - +new Date(b.created_at),
    )[0]
  );
}

function pushConversationToStore(record: ConversationInsert) {
  // TODO: optimistic insert lacks some fields that the store considers as present - cabra 2024/07/28
  useBoundStore.getState().chat.pushConversations([record as ConversationRow]);
}

export async function pushConversationToDb(record: ConversationInsert) {
  const insertQuery = await supabase.from("conversations").insert(record);

  if (insertQuery.error) {
    throw insertQuery.error;
  }
}

/** Optimistically creates a conversation. Returns the record so callers can
 *  use both its id (to send on) and its thread key (to navigate to). */
export function startConversation(conv: ConversationInsert) {
  const record: ConversationInsert = {
    ...conv,
    id: uuidv7(),
  };

  pushConversationToStore(record);

  return record;
}

const LOOKUP_CHUNK_SIZE = 200;
const LOOKUP_ROW_LIMIT = 1000;

/**
 * Loads into the store the active conversation of every counterpart that has
 * one. The store alone only knows the chats the sidebar has paged to, and
 * starting a second conversation for anyone else hides what their current one
 * carries: a paused agent, or a chat assigned to a person.
 */
export async function loadActiveConversations({
  organizationId,
  organizationAddress,
  service,
  contactAddresses,
}: {
  organizationId: string;
  organizationAddress: string;
  service: ConversationRow["service"];
  contactAddresses: string[];
}) {
  const loadChunk = async (addresses: string[]): Promise<ConversationRow[]> => {
    const { data } = await supabase
      .from("conversations")
      .select()
      .eq("organization_id", organizationId)
      .eq("organization_address", organizationAddress)
      .eq("service", service)
      .eq("status", "active")
      .in("contact_address", addresses)
      .order("created_at", { ascending: false })
      .limit(LOOKUP_ROW_LIMIT)
      .throwOnError();

    if (data.length < LOOKUP_ROW_LIMIT) return data;

    // Newest first, so whoever is on a full page has their newest row there.
    const found = new Set(data.map((conv) => conv.contact_address));
    const missing = addresses.filter((address) => !found.has(address));

    return missing.length ? [...data, ...(await loadChunk(missing))] : data;
  };

  const pages = await Promise.all(
    [...inChunks(contactAddresses, LOOKUP_CHUNK_SIZE)].map(loadChunk),
  );

  useBoundStore.getState().chat.pushConversations(pages.flat());
}

/** The conversation the server would attach a new message from this
 *  counterpart to, from the store. */
export function activeConversation(
  organizationAddress: string,
  contactAddress: string,
) {
  const { threads, conversations } = useBoundStore.getState().chat;
  const thread = threads.get(
    contactThreadKey(organizationAddress, contactAddress),
  );
  const conv = thread && conversations.get(thread.primaryConvId);

  return conv?.status === "active" ? conv : undefined;
}

/** Conversation ids of the thread a row belongs to, from the store. */
export function threadConvIds(conversation: ConversationRow) {
  const key = threadKey(conversation);

  return (
    useBoundStore.getState().chat.threads.get(key)?.convIds ?? [conversation.id]
  );
}

/**
 * Pin / archive / pause applies to the whole thread, so it is written to every
 * conversation row of that counterpart. Targeting the rows by id (rather than
 * by organization_address + contact_address, as this used to) also covers the
 * `local` agent chats, whose contact_address is null and which therefore never
 * matched the old equality filter.
 */
export const updateConvExtra = async (
  conversation: ConversationRow,
  extra: {
    pinned?: string | null;
    archived?: string | null;
    paused?: string | null;
    default_agent_id?: string | null;
  },
) => {
  const { error } = await supabase
    .from("conversations")
    .update({ extra })
    .in("id", threadConvIds(conversation));

  if (error) {
    throw error;
  }
};

export async function saveDraft(
  conv: ConversationRow,
  text: string | null,
  sendAsContact?: boolean,
) {
  let origin = "human";

  if (sendAsContact !== undefined) {
    origin = sendAsContact ? "human-as-contact" : "human-as-organization";
  }

  const payload = {
    extra: {
      draft: text
        ? {
            text,
            timestamp: new Date().toISOString(),
            origin,
          }
        : null,
    },
  };

  const { error } = await supabase
    .from("conversations")
    .update(payload)
    .in("id", threadConvIds(conv));

  if (error) {
    throw error;
  }
}
