import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import dayjs from "dayjs";
import { type Database, supabase } from "@/supabase/client";
import useBoundStore from "@/stores/useBoundStore";
import useRecordingStore from "@/stores/useRecordingStore";
import { queryKeys } from "./queryKeys";
import { throwFunctionError } from "./throwFunctionError";

export type SessionRecordingRow =
  Database["public"]["Tables"]["session_recordings"]["Row"];

/** Seconds without a new piece before a recording counts as stopped early. */
const STOPPED_AFTER_SECONDS = 90;

export type WaitingRecording = SessionRecordingRow & {
  state: "writing" | "failed" | "stopped" | "unwritten";
};

/** Why a recording has no report yet, or null when it isn't waiting on
 *  anything (still recording on some screen, or done). */
export function waitingState(
  r: SessionRecordingRow,
): WaitingRecording["state"] | null {
  if (r.report_id || r.status === "deleted") return null;
  if (
    r.transcript_status === "transcribing" ||
    r.transcript_status === "writing"
  ) {
    return "writing";
  }
  if (r.transcript_status === "failed") return "failed";
  if (r.status === "ready") return "unwritten";
  return dayjs().diff(r.updated_at, "second") > STOPPED_AFTER_SECONDS
    ? "stopped"
    : null;
}

/** Recordings that don't have a report yet: one patient's, or without a
 *  `contactId` the whole practice's. While one is being written, the list
 *  refreshes until its report appears. */
export function useWaitingRecordings(contactId?: string, enabled = true) {
  const orgId = useBoundStore((state) => state.ui.activeOrgId);
  // One paused for a while looks stopped to the server.
  const activeId = useRecordingStore((state) => state.recorder?.id);
  const queryClient = useQueryClient();
  const queryKey = contactId
    ? queryKeys.sessionRecordings.contact(orgId, contactId)
    : queryKeys.sessionRecordings.org(orgId);
  return useQuery({
    queryKey,
    queryFn: async () => {
      let query = supabase
        .from("session_recordings")
        .select()
        .eq("organization_id", orgId!)
        .is("report_id", null)
        .neq("status", "deleted")
        .order("created_at", { ascending: false });
      if (contactId) query = query.eq("contact_id", contactId);
      const { data } = await query.throwOnError();
      const rows = data ?? [];
      // One that is gone from here has its report now.
      const before = queryClient.getQueryData<WaitingRecording[]>(queryKey);
      if (before?.some((b) => !rows.some((r) => r.id === b.id))) {
        void queryClient.invalidateQueries({
          queryKey: queryKeys.sessionReports.labels(orgId),
        });
      }
      return rows.flatMap((r): WaitingRecording[] => {
        const state = waitingState(r);
        return state ? [{ ...r, state }] : [];
      });
    },
    select: (rows) => rows.filter((r) => r.id !== activeId),
    enabled: enabled && !!orgId,
    // Often while a report is being written; otherwise once a minute, so a
    // recording whose browser closed shows up as stopped early.
    refetchInterval: (query) =>
      query.state.data?.some((r) => r.state === "writing") ? 10_000 : 60_000,
  });
}

export function useDeleteRecording() {
  const queryClient = useQueryClient();
  const orgId = useBoundStore((state) => state.ui.activeOrgId);
  return useMutation({
    mutationFn: async (recordingId: string) => {
      const { error } = await supabase.functions.invoke(
        `patient-data/recordings/${recordingId}`,
        { method: "DELETE" },
      );
      if (error) await throwFunctionError(error);
    },
    onSuccess: () =>
      queryClient.invalidateQueries({
        queryKey: queryKeys.sessionRecordings.all(orgId),
      }),
  });
}
