import { useState } from "react";
import dayjs from "dayjs";
import { Moon, Sun } from "lucide-react";
import { useTranslation } from "@/hooks/useTranslation";
import WhatsAppBubble from "./WhatsAppBubble";
import WhatsAppChatSurface from "./WhatsAppChatSurface";
import WhatsAppPhoneFrame from "./WhatsAppPhoneFrame";
import { EMPTY_PREVIEW, type MessagePreviewData } from "./types";

function isEmptyMessage(d: MessagePreviewData) {
  const hasText = d.headerType === "TEXT" && !!d.headerText;
  const hasMedia =
    d.headerType === "IMAGE" ||
    d.headerType === "VIDEO" ||
    d.headerType === "DOCUMENT";
  return (
    !hasText && !hasMedia && !d.body && !d.footer && d.buttons.length === 0
  );
}

/**
 * Reusable, presentational WhatsApp message preview.
 * - `variant="phone"` (default): full device shell - used on the editor stage.
 * - `variant="bubble"`: just the chat surface + bubble - reuse in reviews.
 * Pass `data` directly, or use `LiveMessagePreview` to source it from the
 * shared `useMessagePreview` cache.
 */
export default function WhatsAppPreview({
  data,
  variant = "phone",
  businessName = "",
  time,
  onCollapsible,
}: {
  data: MessagePreviewData | null;
  variant?: "phone" | "bubble";
  businessName?: string;
  time?: string;
  /** Told whether WhatsApp would cut the body behind "Read more". */
  onCollapsible?: (collapsible: boolean) => void;
}) {
  const { translate: t } = useTranslation();
  const [dark, setDark] = useState(false);

  const d = data ?? EMPTY_PREVIEW;
  const clock = time ?? dayjs().format("H:mm");

  const inner = isEmptyMessage(d) ? (
    <div className="wa-empty">
      {t(
        "Your message will appear here, exactly as the customer sees it in WhatsApp.",
      )}
    </div>
  ) : (
    <WhatsAppBubble
      data={d}
      time={clock}
      showIcons
      onCollapsible={onCollapsible}
    />
  );

  const surface = (
    <WhatsAppChatSurface dark={dark} rtl={d.rtl}>
      {inner}
    </WhatsAppChatSurface>
  );

  if (variant === "bubble") return surface;

  return (
    <div className="wa-stage">
      <div className="wa-stage-inner">
        <WhatsAppPhoneFrame
          businessName={businessName}
          time={clock}
          dark={dark}
          rtl={d.rtl}
        >
          {surface}
        </WhatsAppPhoneFrame>

        <button
          type="button"
          className="wa-theme-toggle"
          onClick={() => setDark((v) => !v)}
        >
          {dark ? <Sun size={14} /> : <Moon size={14} />}
          {dark ? t("Light WhatsApp") : t("Dark WhatsApp")}
        </button>

        <div className="stage-cap">
          {t("Live preview - this is how your message looks in WhatsApp")}
        </div>
      </div>
    </div>
  );
}
