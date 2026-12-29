import type { MessageRow } from "@/supabase/client";

/** What the contact chose, when the message is a tap on a button or a list. */
export function replyText(content: MessageRow["content"]) {
  if (content.type !== "data") return undefined;
  // WhatsApp sometimes delivers these without the choice itself.
  if (content.kind === "button") return content.data?.text;
  if (content.kind !== "interactive") return undefined;
  switch (content.data?.type) {
    case "button_reply":
      return content.data.button_reply?.title;
    case "list_reply":
      return content.data.list_reply?.title;
  }
}
