import type { MessagePreviewData } from "./types";

/* Body lines WhatsApp shows before "Read more", from Meta's "Text truncation"
   rules for marketing messages:
   https://developers.facebook.com/documentation/business-messaging/whatsapp/marketing-messages/send-marketing-messages */
const MEDIA_HEADER_LINES = 3;
const NO_MEDIA_LINES = 4;
const LINK_WITHOUT_CTA_LINES = 5;
// Utility templates are exempt from those rules; only really long ones collapse.
const UTILITY_LINES = 12;

const LINK = /(?:https?:\/\/|www\.)\S+/i;

export function collapsedLines(data: MessagePreviewData): number {
  if (data.category === "UTILITY") return UTILITY_LINES;

  // Meta lists this rule as overriding the header-based ones. Quick replies are
  // not calls to action.
  const hasCta = data.buttons.some((b) => b.kind !== "QR");
  const text = data.body.replace(
    /\{\{(\d+)\}\}/g,
    (_, n: string) => data.bodyVars[Number(n) - 1] ?? "",
  );
  if (!hasCta && LINK.test(text)) return LINK_WITHOUT_CTA_LINES;

  const hasMedia = data.headerType !== "NONE" && data.headerType !== "TEXT";
  return hasMedia ? MEDIA_HEADER_LINES : NO_MEDIA_LINES;
}
