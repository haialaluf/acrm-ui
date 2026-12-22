import { useCallback } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { MessagePreviewData } from "@/components/messagePreview/types";

// The live message preview is shared through the React Query cache: the editor
// writes with setQueryData, the preview reads with useQuery. Same cache, no
// common parent - so the form (Left Panel) and the preview (Center Panel on
// desktop) stay decoupled. The query never fetches; it's pure client state.
const MESSAGE_PREVIEW_KEY = ["messagePreview"] as const;

/** Read the live message-preview payload (re-renders on every update). */
export function useMessagePreview() {
  return useQuery<MessagePreviewData | null>({
    queryKey: MESSAGE_PREVIEW_KEY,
    queryFn: () => null,
    initialData: null,
    staleTime: Infinity,
    gcTime: Infinity,
  }).data;
}

/** Stable setter to push the live message-preview payload from the editor. */
export function useSetMessagePreview() {
  const queryClient = useQueryClient();
  return useCallback(
    (data: MessagePreviewData | null) =>
      queryClient.setQueryData(MESSAGE_PREVIEW_KEY, data),
    [queryClient],
  );
}

// The reverse direction: the rendered preview is the only place that knows
// whether the body wraps past WhatsApp's line limit, and the editor's length
// hint has to agree with it.
const BODY_COLLAPSIBLE_KEY = ["messagePreview", "bodyCollapsible"] as const;

/** Whether the live preview cuts the body behind "Read more". */
export function useBodyCollapsible() {
  return useQuery<boolean>({
    queryKey: BODY_COLLAPSIBLE_KEY,
    queryFn: () => false,
    initialData: false,
    staleTime: Infinity,
    gcTime: Infinity,
  }).data;
}

/** Stable setter for the live preview to report whether it cuts the body. */
export function useSetBodyCollapsible() {
  const queryClient = useQueryClient();
  return useCallback(
    (collapsible: boolean) =>
      queryClient.setQueryData(BODY_COLLAPSIBLE_KEY, collapsible),
    [queryClient],
  );
}
