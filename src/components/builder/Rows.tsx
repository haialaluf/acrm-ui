import type { ReactNode } from "react";
import { ChevronDown, ChevronUp, Plus, Trash2 } from "lucide-react";
import { useTranslation } from "@/hooks/useTranslation";

export function Card({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`rounded-2xl border border-border bg-background ${className}`}
    >
      {children}
    </div>
  );
}

export function AddRow({
  label,
  onClick,
  className = "",
}: {
  label: string;
  onClick: () => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex items-center gap-[6px] px-[16px] py-[11px] text-[13px] w-full text-primary ${className}`}
    >
      <Plus className="w-[14px] h-[14px]" />
      {label}
    </button>
  );
}

/** Moves a row one place. A direction with nowhere to go has no handler. */
export function MoveButtons({
  name,
  onUp,
  onDown,
  className = "",
}: {
  name: string;
  onUp?: () => void;
  onDown?: () => void;
  className?: string;
}) {
  const { translate: t } = useTranslation();
  const directions = [
    { label: t("Move up"), Icon: ChevronUp, onMove: onUp },
    { label: t("Move down"), Icon: ChevronDown, onMove: onDown },
  ];

  return (
    <div className={`flex flex-col ${className}`}>
      {directions.map(({ label, Icon, onMove }) => (
        <button
          key={label}
          type="button"
          title={label}
          aria-label={`${label}: ${name}`}
          disabled={!onMove}
          onClick={(e) => {
            e.stopPropagation();
            onMove?.();
          }}
          className="px-[5px] py-[2px] pointer-coarse:px-[10px] pointer-coarse:py-[8px] rounded-[5px] text-muted-foreground enabled:hover:bg-accent disabled:opacity-30"
        >
          <Icon className="w-[13px] h-[13px]" />
        </button>
      ))}
    </div>
  );
}

export function RemoveButton({
  name,
  onClick,
  disabledReason,
}: {
  name: string;
  onClick: () => void;
  /** Given only when it cannot be removed. */
  disabledReason?: string;
}) {
  const { translate: t } = useTranslation();
  return (
    <button
      type="button"
      title={disabledReason ?? t("Delete")}
      aria-label={`${t("Delete")}: ${name}`}
      disabled={!!disabledReason}
      onClick={onClick}
      className="p-[6px] rounded-full shrink-0 text-muted-foreground enabled:hover:bg-muted disabled:opacity-30"
    >
      <Trash2 className="w-[15px] h-[15px]" />
    </button>
  );
}
