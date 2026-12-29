import { useEffect, useRef, useState, type RefObject } from "react";
import { createPortal } from "react-dom";
import { AsYouType, parsePhoneNumberFromString } from "libphonenumber-js";
import { Delete, Phone, X } from "lucide-react";
import { useTranslation } from "@/hooks/useTranslation";
import useBoundStore from "@/stores/useBoundStore";
import useCallStore from "@/stores/useCallStore";
import { formatPhoneNumber } from "@/utils/FormatUtils";
import RecentCalls from "./RecentCalls";

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "+", "0"];
/** Matches what the voice function accepts from the keypad. */
const COUNTRIES = ["IL", "SE"];
const PANEL_WIDTH = 320;
const GAP = 16;
/** Room for the call bar, which sits at the top of the screen. */
const CALL_BAR_HEIGHT = 92;

/** Under its button on a computer; null on a phone, where it is a sheet. */
function underButton(anchor: HTMLElement | null) {
  if (!anchor || window.innerWidth < 768) return null;
  const button = anchor.getBoundingClientRect();
  const isRtl = document.documentElement.dir === "rtl";
  const start = isRtl ? window.innerWidth - button.right : button.left;
  return {
    top: button.bottom + 8,
    insetInlineStart: Math.min(start, window.innerWidth - PANEL_WIDTH - GAP),
  };
}

export default function Keypad({
  callerId,
  anchor,
  onClose,
}: {
  callerId: string;
  anchor: RefObject<HTMLElement | null>;
  onClose: () => void;
}) {
  const { translate: t } = useTranslation();
  const organizationId = useBoundStore((state) => state.ui.activeOrgId);
  const start = useCallStore((state) => state.start);
  const isBusy = useCallStore(
    (state) => state.phase !== "idle" && state.phase !== "ended",
  );
  const hasCallBar = useCallStore((state) => state.phase !== "idle");
  const [tab, setTab] = useState<"keypad" | "recent">("keypad");
  const [value, setValue] = useState("");
  const [position, setPosition] = useState(() => underButton(anchor.current));
  const input = useRef<HTMLInputElement>(null);

  // A local number is read as one from the business number's own country.
  const country = parsePhoneNumberFromString(callerId)?.country;
  const parsed = parsePhoneNumberFromString(value, country);
  const isValid = !!parsed?.isValid();
  const isAllowed = COUNTRIES.includes(parsed?.country ?? "");

  useEffect(() => {
    const place = () => setPosition(underButton(anchor.current));
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("resize", place);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("keydown", onKey);
    };
  }, [anchor, onClose]);

  useEffect(() => {
    if (tab === "keypad") input.current?.focus();
  }, [tab]);

  const change = (next: (value: string) => string) =>
    setValue((current) =>
      next(current)
        .replace(/[^\d+]/g, "")
        .slice(0, 16),
    );

  const call = () => {
    if (!isValid || !isAllowed || isBusy || !organizationId) return;
    void start({
      organizationId,
      phone: parsed!.number,
      name: `\u2066${parsed!.formatInternational()}\u2069`,
    });
    onClose();
  };

  const top = Math.max(
    position?.top ?? 0,
    hasCallBar ? CALL_BAR_HEIGHT + GAP : 0,
  );

  const keyClass =
    "w-[68px] h-[68px] rounded-full inline-flex items-center justify-center bg-accent text-accent-foreground text-[25px] active:bg-primary active:text-primary-foreground";

  return createPortal(
    <>
      {!position && (
        <div className="fixed inset-0 z-[80] bg-black/40" onClick={onClose} />
      )}
      <div
        role="dialog"
        aria-label={t("Keypad")}
        style={
          position
            ? {
                insetInlineStart: position.insetInlineStart,
                top,
                width: PANEL_WIDTH,
                maxHeight: `calc(100dvh - ${top + GAP}px)`,
              }
            : undefined
        }
        className={
          "fixed z-[81] max-h-[100dvh] overflow-y-auto bg-popover text-foreground border border-border shadow-xl px-[20px] pt-[12px] flex flex-col gap-[12px] " +
          (position
            ? "rounded-2xl pb-[20px]"
            : "inset-x-0 bottom-0 rounded-t-3xl pb-[calc(24px+env(safe-area-inset-bottom))]")
        }
      >
        <div className="flex items-center gap-[8px]">
          <div
            role="tablist"
            className="grow flex p-[3px] rounded-full bg-accent"
          >
            {(["keypad", "recent"] as const).map((key) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={tab === key}
                onClick={() => setTab(key)}
                className={
                  "grow basis-0 h-[38px] rounded-full text-[15px] font-semibold " +
                  (tab === key
                    ? "bg-popover text-foreground shadow-sm solid:bg-primary solid:text-primary-foreground"
                    : "text-accent-foreground")
                }
              >
                {key === "keypad" ? t("Keypad") : t("Recent")}
              </button>
            ))}
          </div>
          <button
            type="button"
            aria-label={t("Close")}
            title={t("Close")}
            onClick={onClose}
            className="w-[40px] h-[40px] me-[-10px] rounded-full inline-flex items-center justify-center text-muted-foreground hover:bg-muted"
          >
            <X className="w-[18px] h-[18px]" />
          </button>
        </div>

        {/* One height for both tabs, so switching doesn't move the panel. */}
        <div role="tabpanel" className="h-[500px] shrink-0 overflow-y-auto">
          {tab === "recent" ? (
            <RecentCalls onClose={onClose} />
          ) : (
            <div className="flex flex-col items-center gap-[12px]">
              {/* Typing and pasting work; inputMode keeps the phone's own keyboard
            from covering the keys. */}
              <input
                ref={input}
                type="tel"
                inputMode="none"
                autoComplete="off"
                dir="ltr"
                aria-label={t("Phone number")}
                placeholder={t("Enter a number")}
                value={new AsYouType(country).input(value)}
                onChange={(event) => change(() => event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") call();
                }}
                className="w-full h-[44px] border-0 bg-transparent text-center! text-[25px] font-semibold tabular-nums outline-none placeholder:font-normal placeholder:text-[20px] placeholder:text-muted-foreground"
              />

              <div dir="ltr" className="grid grid-cols-3 gap-[12px]">
                {KEYS.map((key) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => change((current) => current + key)}
                    className={keyClass}
                  >
                    {key}
                  </button>
                ))}
                <button
                  type="button"
                  aria-label={t("Delete last digit")}
                  title={t("Delete last digit")}
                  disabled={!value}
                  onClick={() => change((current) => current.slice(0, -1))}
                  className="w-[68px] h-[68px] rounded-full inline-flex items-center justify-center text-muted-foreground disabled:opacity-40"
                >
                  <Delete className="w-[24px] h-[24px]" />
                </button>
              </div>

              <button
                type="button"
                aria-label={t("Call")}
                title={t("Call")}
                disabled={!isValid || !isAllowed || isBusy}
                onClick={call}
                className="w-[68px] h-[68px] rounded-full inline-flex items-center justify-center bg-primary text-primary-foreground disabled:opacity-40"
              >
                <Phone className="w-[26px] h-[26px]" />
              </button>

              <div className="min-h-[34px] text-[12px] leading-[17px] text-center text-muted-foreground">
                {isValid && !isAllowed
                  ? t("Only Israeli and Swedish numbers can be called.")
                  : t("A new number is saved as a contact.")}
              </div>
            </div>
          )}
        </div>

        <div className="text-[13px] text-center text-muted-foreground">
          {t("Calling from")}{" "}
          <bdi dir="ltr" className="font-semibold text-foreground">
            {formatPhoneNumber(callerId)}
          </bdi>
        </div>
      </div>
    </>,
    document.body,
  );
}
