import { useEffect } from "react";
import type { LucideIcon } from "lucide-react";
import BottomSheet from "@/components/BottomSheet";
import { useIsMobile } from "@/hooks/useIsMobile";
import { useTranslation } from "@/hooks/useTranslation";
import { isRtl } from "@/stores/uiSlice";

export type AddMenuGroup<T extends string> = {
  label: string;
  items: {
    id: T;
    label: string;
    hint?: string;
    icon: LucideIcon;
    tint?: string;
  }[];
};

const WIDTH = 262;
/** Enough to choose from, however low on the screen the button is. */
const MIN_HEIGHT = 408;
const EDGE = 12;
/** Past the middle of a small round button. */
const BESIDE = 26;

/** What can be added to a builder, beside the button that opened it. */
export default function AddMenu<T extends string>({
  title,
  groups,
  anchor,
  onPick,
  onClose,
}: {
  title: string;
  groups: AddMenuGroup<T>[];
  /** Where the button is on the screen. */
  anchor: DOMRect;
  onPick: (id: T) => void;
  onClose: () => void;
}) {
  const isMobile = useIsMobile();
  const { currentLanguage } = useTranslation();

  useEffect(() => {
    if (isMobile) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isMobile, onClose]);

  if (isMobile) {
    return (
      <BottomSheet title={title} onClose={onClose}>
        <div className="px-4 pb-5 pt-1">
          {groups.map(({ label, items }) => (
            <div key={label}>
              <div className="pb-2 pt-4 text-[11px] font-bold uppercase tracking-[0.06em] text-muted-foreground">
                {label}
              </div>
              <div className="grid grid-cols-2 gap-2">
                {items.map(({ id, icon: Icon, tint, label, hint }) => (
                  <button
                    key={id}
                    type="button"
                    className="flex min-h-[60px] items-center gap-[10px] rounded-xl border border-border bg-card px-3 py-[10px] text-start text-[14px] leading-tight text-foreground active:bg-muted"
                    onClick={() => onPick(id)}
                  >
                    <span
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-on-color"
                      style={{ background: tint ?? "var(--primary)" }}
                    >
                      <Icon className="h-4 w-4" />
                    </span>
                    <span className="min-w-0">
                      {label}
                      {hint && (
                        <span className="mt-[3px] block text-[12px] text-muted-foreground">
                          {hint}
                        </span>
                      )}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      </BottomSheet>
    );
  }

  const top = Math.max(
    EDGE,
    Math.min(anchor.top, window.innerHeight - MIN_HEIGHT - EDGE),
  );

  // A wide button has nothing beside it: the menu starts where it starts.
  const isWide = anchor.width > 2 * BESIDE;
  const left = !isWide
    ? anchor.left + BESIDE
    : isRtl(currentLanguage)
      ? anchor.right - WIDTH
      : anchor.left;

  return (
    <>
      <div className="fixed inset-0 z-[79]" onClick={onClose} />
      <div
        role="menu"
        aria-label={title}
        className="fixed z-[80] overflow-auto rounded-xl border border-border bg-popover p-[6px] shadow-lg"
        style={{
          width: WIDTH,
          top,
          maxHeight: window.innerHeight - top - EDGE,
          left: Math.max(EDGE, Math.min(left, window.innerWidth - WIDTH - 18)),
        }}
      >
        {groups.map(({ label, items }) => (
          <div key={label}>
            <div className="px-[9px] pb-[5px] pt-[9px] text-[10.5px] font-bold uppercase tracking-[0.06em] text-muted-foreground">
              {label}
            </div>
            {items.map(({ id, icon: Icon, tint, label, hint }) => (
              <button
                key={id}
                type="button"
                role="menuitem"
                className="flex w-full items-center gap-[10px] rounded-lg px-[9px] py-[7px] text-start text-[13.5px] text-foreground hover:bg-muted"
                onClick={() => onPick(id)}
              >
                <span
                  className="flex h-6 w-6 shrink-0 items-center justify-center rounded-[7px] text-on-color"
                  style={{ background: tint ?? "var(--primary)" }}
                >
                  <Icon className="h-[13px] w-[13px]" />
                </span>
                <span className="min-w-0">
                  {label}
                  {hint && (
                    <span className="block text-[12px] text-muted-foreground">
                      {hint}
                    </span>
                  )}
                </span>
              </button>
            ))}
          </div>
        ))}
      </div>
    </>
  );
}
