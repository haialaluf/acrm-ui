import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/supabase/client";
import type { Database } from "@/supabase/types/database_types";
import useBoundStore from "@/stores/useBoundStore";
import { CONFIG_STALE_TIME } from "./cacheConfig";
import { queryKeys } from "./queryKeys";
import { throwFunctionError } from "./throwFunctionError";

export type CallRow = Database["public"]["Tables"]["calls"]["Row"];

/** The number this organization calls from; null when calling is off. */
export function useVoiceLine() {
  const orgId = useBoundStore((state) => state.ui.activeOrgId);

  const { data } = useQuery({
    queryKey: queryKeys.calls.line(orgId),
    queryFn: async () => {
      const { data } = await supabase
        .from("voice_lines")
        .select("caller_id, record_calls")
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

/** Whether browser calls are turned on for this organization. */
export function useCanCall() {
  return !!useVoiceLine();
}

export function useSetCallRecording() {
  const orgId = useBoundStore((state) => state.ui.activeOrgId);
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (record: boolean) => {
      await supabase
        .from("voice_lines")
        .update({ record_calls: record })
        .eq("organization_id", orgId!)
        .select("organization_id")
        .single()
        .throwOnError();
    },
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: queryKeys.calls.line(orgId) }),
  });
}

/** Twilio finishes a recording some seconds after the call does. */
const RECORDING_POLL_MS = 5000;
const RECORDING_WAIT_MS = 2 * 60 * 1000;

function isAwaitingRecording(call: CallRow) {
  return (
    call.recorded &&
    !call.recording_sid &&
    call.status === "completed" &&
    Date.now() - Date.parse(call.updated_at) < RECORDING_WAIT_MS
  );
}

/** Calls that reached the phone network, newest first. */
export function useContactCalls(contactId: string) {
  const orgId = useBoundStore((state) => state.ui.activeOrgId);

  return useQuery({
    queryKey: queryKeys.calls.contact(orgId, contactId),
    queryFn: async () => {
      const { data } = await supabase
        .from("calls")
        .select()
        .eq("organization_id", orgId!)
        .eq("contact_id", contactId)
        .neq("status", "created")
        .order("created_at", { ascending: false })
        .limit(50)
        .throwOnError();
      return data ?? [];
    },
    enabled: !!orgId && !!contactId,
    refetchInterval: (query) =>
      query.state.data?.some(isAwaitingRecording) ? RECORDING_POLL_MS : false,
  });
}

/** The whole workspace's latest calls that reached the phone network. */
export function useRecentCalls() {
  const orgId = useBoundStore((state) => state.ui.activeOrgId);

  return useQuery({
    queryKey: queryKeys.calls.recent(orgId),
    queryFn: async () => {
      const { data } = await supabase
        .from("calls")
        .select(
          "*, contact:contacts!calls_contact_id_fkey(name, addresses:contacts_addresses(address, extra, service))",
        )
        .eq("organization_id", orgId!)
        .neq("status", "created")
        .order("created_at", { ascending: false })
        .limit(50)
        .throwOnError();
      return data ?? [];
    },
    enabled: !!orgId,
  });
}

/** Who to call: a saved contact, or a number typed on the keypad. */
export type CallRecipient =
  | { contactId: string; address: string }
  | { phone: string };

export async function requestCall(
  organizationId: string,
  recipient: CallRecipient,
) {
  const { data, error } = await supabase.functions.invoke<{
    call_id: string;
    contact_id: string;
    contact_name: string | null;
    recorded: boolean;
    token: string;
  }>("voice/calls", {
    body: {
      organization_id: organizationId,
      ...("phone" in recipient
        ? { phone: recipient.phone }
        : { contact_id: recipient.contactId, address: recipient.address }),
    },
  });
  if (error) await throwFunctionError(error);
  return data!;
}

export async function fetchCallRecording(callId: string): Promise<Blob> {
  const { data, error } = await supabase.functions.invoke<Blob>(
    `voice/recordings/${callId}`,
    { method: "GET" },
  );
  if (error) await throwFunctionError(error);
  return new Blob([data!], { type: "audio/mpeg" });
}
