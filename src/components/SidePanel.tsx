import { useEffect, type ReactNode } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Maximize2,
  Minimize2,
  X,
} from "lucide-react";
import { IconBtn } from "@/components/leads/LeadBits";
import { useTranslation } from "@/hooks/useTranslation";
import { fill } from "@/utils/fill";

export type PanelPlace = {
  /** Counted from one. Null once the person has left the list. */
  position: number | null;
  total: number;
  previous: string | null;
  next: string | null;
};

/** Escape closes the panel, unless something in front of it is open. */
const OPEN_LAYERS =
  "dialog[open], .ant-dropdown:not(.ant-dropdown-hidden), .ant-popover:not(.ant-popover-hidden), .ant-select-dropdown:not(.ant-select-dropdown-hidden), .ant-picker-dropdown:not(.ant-picker-dropdown-hidden)";

/** What is open beside a list: closing it and moving along the list. Without
 *  `onClose` it belongs to what is open beside it, which has its own way back. */
export default function SidePanel({
  label,
  title,
  place = null,
  onGo,
  onClose,
  isWide = false,
  onWide,
  isFlush = false,
  children,
}: {
  label: string;
  /** For content that does not say itself what it is. */
  title?: string;
  place?: PanelPlace | null;
  onGo?: (id: string) => void;
  onClose?: () => void;
  /** Takes the room the list beside it leaves. */
  isWide?: boolean;
  /** Absent where there is no room to widen it. */
  onWide?: (isWide: boolean) => void;
  /** For content that brings its own bar. */
  isFlush?: boolean;
  children: ReactNode;
}) {
  const { translate: t } = useTranslation();

  useEffect(() => {
    if (!onClose) return;
    function onKeyDown(e: KeyboardEvent) {
      const isTyping =
        e.target instanceof Element &&
        !!e.target.closest("input, textarea, [contenteditable=true]");
      if (e.key !== "Escape" || e.defaultPrevented || isTyping) return;
      if (!document.querySelector(OPEN_LAYERS)) onClose!();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  return (
    <aside
      aria-label={label}
      className={`flex flex-col bg-background text-foreground border-border max-lg:absolute max-lg:inset-0 max-lg:z-30 lg:border-s ${
        isWide ? "grow min-w-0" : "shrink-0 lg:w-[min(450px,46%)]"
      }`}
    >
      <div
        className={
          onClose
            ? "flex items-center gap-[2px] h-[52px] px-[10px] shrink-0 solid:h-[60px] solid:mb-[16px] solid:border-b solid:border-tonal solid:bg-secondary"
            : // The first thing in the card keeps its distance from the edge.
              isFlush
              ? "hidden"
              : "h-[20px] shrink-0"
        }
      >
        {onClose && (
          <IconBtn onClick={onClose} title={t("Close")} aria-label={t("Close")}>
            <X className="w-[19px] h-[19px]" />
          </IconBtn>
        )}
        {onClose && onWide && (
          <IconBtn
            onClick={() => onWide(!isWide)}
            title={isWide ? t("Collapse") : t("Expand")}
            aria-label={isWide ? t("Collapse") : t("Expand")}
            aria-pressed={isWide}
          >
            {isWide ? (
              <Minimize2 className="w-[17px] h-[17px]" />
            ) : (
              <Maximize2 className="w-[17px] h-[17px]" />
            )}
          </IconBtn>
        )}
        <span className="grow min-w-0 ps-[6px] text-[16px] font-semibold truncate">
          {title}
        </span>
        {onClose && place && onGo && (
          <>
            {place.position && (
              <span className="text-[13px] text-muted-foreground me-[6px]">
                {fill(t, "{n} of {total}", {
                  n: place.position,
                  total: place.total,
                })}
              </span>
            )}
            <IconBtn
              title={t("Previous")}
              aria-label={t("Previous")}
              disabled={!place.previous}
              onClick={() => onGo(place.previous!)}
            >
              <ChevronLeft className="w-[19px] h-[19px]" />
            </IconBtn>
            <IconBtn
              title={t("Next")}
              aria-label={t("Next")}
              disabled={!place.next}
              onClick={() => onGo(place.next!)}
            >
              <ChevronRight className="w-[19px] h-[19px]" />
            </IconBtn>
          </>
        )}
      </div>
      {children}
    </aside>
  );
}
