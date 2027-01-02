import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/supabase/client";
import type { Database } from "@/supabase/types/database_types";
import useBoundStore from "@/stores/useBoundStore";
import { CONFIG_STALE_TIME } from "./cacheConfig";
import { queryKeys } from "./queryKeys";
import { throwFunctionError } from "./throwFunctionError";

type Tables = Database["public"]["Tables"];
export type AgentCallRow = Tables["agent_calls"]["Row"];
export type AgentCallBatchRow = Tables["agent_call_batches"]["Row"];

const LIVE_REFRESH_MS = 3000;
/** How soon the page notices that the calling hours opened or closed. */
const HOURS_REFRESH_MS = 60_000;

/** Calls that were already ringing when a batch was paused or stopped still
 *  end and bring a result. */
function isMoving(batch: {
  status: string;
  finished_at: string | null;
  calls: { status: string }[];
}) {
  return (
    !batch.finished_at &&
    (batch.status !== "paused" ||
      batch.calls.some((call) => call.status === "calling"))
  );
}

/** The voice agent that calls for this workspace; null when it has none. */
export function useVoiceAgent() {
  const orgId = useBoundStore((state) => state.ui.activeOrgId);

  const { data } = useQuery({
    queryKey: queryKeys.agentCalls.agent(orgId),
    queryFn: async () => {
      const { data } = await supabase
        .from("voice_agents")
        .select("name, caller_id")
        .eq("organization_id", orgId!)
        .maybeSingle()
        .throwOnError();
      return data;
    },
    staleTime: CONFIG_STALE_TIME,
    enabled: !!orgId,
  });

  return data ?? null;
}

export function useAgentCallSettings() {
  const { data } = useQuery({
    queryKey: queryKeys.agentCalls.settings(),
    queryFn: async () => {
      const { data, error } = await supabase.functions.invoke<{
        simultaneous_calls: number;
        calling_from: string;
        calling_until: string;
        is_calling_time: boolean;
      }>("agent-calls/settings", { method: "GET" });
      if (error) await throwFunctionError(error);
      return data!;
    },
    staleTime: HOURS_REFRESH_MS,
    refetchInterval: HOURS_REFRESH_MS,
  });
  return data;
}

/** Newest first. */
export function useAgentCallBatches() {
  const orgId = useBoundStore((state) => state.ui.activeOrgId);

  return useQuery({
    queryKey: queryKeys.agentCalls.batches(orgId),
    queryFn: async () => {
      const { data } = await supabase
        .from("agent_call_batches")
        .select("*, calls:agent_calls(status, result)")
        .eq("organization_id", orgId!)
        .order("created_at", { ascending: false })
        .limit(100)
        .throwOnError();
      return data;
    },
    enabled: !!orgId,
    refetchInterval: (query) =>
      query.state.data?.some(isMoving) ? LIVE_REFRESH_MS : false,
  });
}

export type AgentCallBatch = NonNullable<
  ReturnType<typeof useAgentCallBatches>["data"]
>[number];

/** One batch and everyone in it, in the order they are called. */
export function useAgentCallBatch(batchId: string) {
  const orgId = useBoundStore((state) => state.ui.activeOrgId);

  return useQuery({
    queryKey: queryKeys.agentCalls.batch(orgId, batchId),
    queryFn: async () => {
      const { data } = await supabase
        .from("agent_call_batches")
        .select(
          "*, calls:agent_calls(*, contact:contacts!agent_calls_contact_id_fkey(name))",
        )
        .eq("organization_id", orgId!)
        .eq("id", batchId)
        .order("position", { referencedTable: "agent_calls" })
        .maybeSingle()
        .throwOnError();
      return data;
    },
    enabled: !!orgId,
    refetchInterval: (query) =>
      query.state.data && isMoving(query.state.data) ? LIVE_REFRESH_MS : false,
  });
}

/** Calls that took place with one person, newest first. */
export function useContactAgentCalls(contactId: string) {
  const orgId = useBoundStore((state) => state.ui.activeOrgId);

  return useQuery({
    queryKey: queryKeys.agentCalls.contact(orgId, contactId),
    queryFn: async () => {
      const { data } = await supabase
        .from("agent_calls")
        .select()
        .eq("organization_id", orgId!)
        .eq("contact_id", contactId)
        .not("started_at", "is", null)
        .order("started_at", { ascending: false })
        .limit(50)
        .throwOnError();
      return data;
    },
    enabled: !!orgId && !!contactId,
    refetchInterval: (query) =>
      query.state.data?.some((call) => call.status === "calling")
        ? LIVE_REFRESH_MS
        : false,
  });
}

/** By contact: what to know before calling them again. */
export function useAgentCallNotes() {
  const orgId = useBoundStore((state) => state.ui.activeOrgId);

  return useQuery({
    queryKey: queryKeys.agentCalls.notes(orgId),
    queryFn: async () => {
      const { data } = await supabase
        .from("agent_calls")
        .select("contact_id, result")
        .eq("organization_id", orgId!)
        .or(`result.eq.do_not_call,callback_at.gt.${new Date().toISOString()}`)
        .throwOnError();
      const notes = new Map<string, "do_not_call" | "has_callback">();
      for (const { contact_id, result } of data) {
        if (result === "do_not_call") notes.set(contact_id, "do_not_call");
        else if (!notes.has(contact_id)) notes.set(contact_id, "has_callback");
      }
      return notes;
    },
    enabled: !!orgId,
  });
}

export function useStartAgentCalls() {
  const orgId = useBoundStore((state) => state.ui.activeOrgId);
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (
      recipients: { contact_id: string; address: string }[],
    ) => {
      const { data, error } = await supabase.functions.invoke<{
        batch_id: string;
      }>("agent-calls/batches", {
        body: { organization_id: orgId, recipients },
      });
      if (error) await throwFunctionError(error);
      return data!.batch_id;
    },
    onSettled: () =>
      queryClient.invalidateQueries({
        queryKey: queryKeys.agentCalls.all(orgId),
      }),
  });
}

export function useMoveAgentCallBatch(batchId: string) {
  const orgId = useBoundStore((state) => state.ui.activeOrgId);
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (action: "pause" | "resume" | "stop") => {
      const { error } = await supabase.functions.invoke(
        `agent-calls/batches/${batchId}`,
        { body: { action } },
      );
      if (error) await throwFunctionError(error);
    },
    onSettled: () =>
      queryClient.invalidateQueries({
        queryKey: queryKeys.agentCalls.all(orgId),
      }),
  });
}

export async function fetchAgentCallRecording(callId: string): Promise<Blob> {
  const { data, error } = await supabase.functions.invoke<Blob>(
    `agent-calls/recordings/${callId}`,
    { method: "GET" },
  );
  if (error) await throwFunctionError(error);
  return new Blob([data!], { type: "audio/mpeg" });
}
