import { useEffect, type ReactNode } from "react";
import { X, type LucideIcon } from "lucide-react";
import { useTranslation } from "@/hooks/useTranslation";

export type Starter = {
  id: string;
  title: string;
  description: string;
  /** A small drawing of what comes out of it. */
  art: ReactNode;
  kind?: { icon: LucideIcon; label: string };
};

/** Ready-made things to start from, over the page that offers them. */
export default function StarterGallery({
  title,
  subtitle,
  starters,
  onPick,
  onClose,
}: {
  title: string;
  subtitle?: string;
  starters: Starter[];
  onPick: (id: string) => void;
  onClose: () => void;
}) {
  const { translate: t } = useTranslation();

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-foreground/40 p-8 max-md:items-end max-md:p-0 max-md:pt-6"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="flex max-h-full w-full max-w-[980px] flex-col overflow-hidden rounded-[18px] bg-background shadow-lg max-md:sheet-slide-up max-md:h-full max-md:rounded-b-none max-md:rounded-t-[20px]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-border px-7 pb-4 pt-6 max-md:px-4 max-md:pt-5">
          <div>
            <h2 className="m-0 text-xl font-semibold text-card-foreground">
              {title}
            </h2>
            {subtitle && (
              <p className="mt-[5px] text-[13.5px] text-muted-foreground">
                {subtitle}
              </p>
            )}
          </div>
          <button
            type="button"
            aria-label={t("Close")}
            className="shrink-0 rounded-lg border border-border bg-card p-[6px] hover:bg-muted max-md:rounded-full max-md:border-0 max-md:bg-muted max-md:p-2"
            onClick={onClose}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid min-h-0 auto-rows-max grid-cols-1 content-start gap-4 overflow-auto overscroll-contain px-7 pb-7 pt-[22px] max-md:gap-3 max-md:px-4 max-md:pb-[calc(20px+env(safe-area-inset-bottom))] max-md:pt-4 sm:grid-cols-2 lg:grid-cols-3">
          {starters.map(({ id, title, description, art, kind }) => (
            <button
              key={id}
              type="button"
              // A phone gets a row instead of a tile: six tiles with a
              // 104px art header each is a long scroll to see six names.
              className="flex flex-col overflow-hidden rounded-[13px] border border-border bg-card text-start transition-all hover:-translate-y-px hover:border-primary hover:shadow-md max-md:flex-row max-md:active:bg-muted"
              onClick={() => onPick(id)}
            >
              <div className="flex h-[104px] shrink-0 items-center justify-center border-b border-border bg-muted max-md:h-auto max-md:w-[72px] max-md:border-b-0 max-md:border-e">
                {art}
              </div>
              <div className="min-w-0 px-[15px] pb-4 pt-[14px] max-md:px-[14px] max-md:py-3">
                {kind && (
                  <div className="mb-2 flex items-center gap-[6px] text-[11px] uppercase tracking-[0.05em] text-muted-foreground">
                    <kind.icon className="h-3 w-3" />
                    {kind.label}
                  </div>
                )}
                <div className="text-[14.5px] font-semibold text-card-foreground">
                  {title}
                </div>
                <div className="mt-[5px] text-[12.5px] leading-relaxed text-muted-foreground max-md:line-clamp-3 max-md:text-[13px]">
                  {description}
                </div>
              </div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
