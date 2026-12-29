import type { ReactNode } from "react";
import Checkbox from "@/components/Checkbox";
import { columnWidth } from "@/components/table/useTableColumns";
import { useTranslation } from "@/hooks/useTranslation";

/** One line of a page's list: what it is, then the columns. */
export default function ListRow({
  name,
  badge,
  subtitle,
  aside,
  dense,
  isTable,
  selected,
  active,
  onToggle,
  onOpen,
  disabledReason,
  children,
}: {
  name: string;
  badge?: ReactNode;
  subtitle: ReactNode;
  /** The picture or icon before the name. */
  aside: ReactNode;
  dense?: boolean;
  /** Under a row of titles, whose widths the name and the cells follow. */
  isTable?: boolean;
  /** Ticked. */
  selected?: boolean;
  /** Open beside the list. */
  active?: boolean;
  /** Draws the checkbox. Without `onOpen` the whole row ticks it. */
  onToggle?: () => void;
  onOpen?: () => void;
  disabledReason?: string;
  /** Column cells, laid out after the name. */
  children?: ReactNode;
}) {
  const { translate: t } = useTranslation();
  const disabled = !!disabledReason;
  const activate = onOpen ?? onToggle;
  const interactive = !disabled && !!activate;
  // Reachable by keyboard; its click bubbles to the row.
  const NameTag = interactive && onOpen ? "button" : "div";
  const gap = dense ? "gap-[10px]" : "gap-[15px]";

  return (
    <div
      title={disabledReason ?? name}
      aria-disabled={disabled || undefined}
      onClick={interactive ? activate : undefined}
      className={
        `flex items-center h-full rounded-xl px-[10px] ${isTable ? "" : gap} ` +
        (disabled
          ? "cursor-not-allowed opacity-50 "
          : interactive
            ? "cursor-pointer "
            : "") +
        (active
          ? "bg-accent solid:bg-tonal solid:shadow-[inset_5px_0_0_var(--primary)] solid:rtl:shadow-[inset_-5px_0_0_var(--primary)] "
          : selected
            ? "bg-primary/8 "
            : interactive
              ? "hover:bg-accent "
              : "")
      }
    >
      {onToggle && (
        <span className={`shrink-0 flex ${isTable ? "me-[10px]" : ""}`}>
          <Checkbox
            checked={!!selected}
            label={`${t("Select")}: ${name}`}
            onChange={disabled ? () => {} : onToggle}
          />
        </span>
      )}
      <div
        style={isTable ? columnWidth("name") : undefined}
        className={`flex items-center min-w-0 ${gap} ${isTable ? "shrink-0 pe-[10px]" : "grow basis-0"}`}
      >
        {aside}
        <div className="flex flex-col justify-center grow min-w-0">
          <div className="@container flex items-center gap-[8px] min-w-0">
            <NameTag
              dir="auto"
              className={`truncate text-start text-foreground solid:font-semibold ${dense ? "text-[14px]" : "text-[16px]"}`}
            >
              {name}
            </NameTag>
            {badge}
          </div>
          <div
            className={`mt-[2px] truncate text-muted-foreground ${dense ? "text-[12px]" : "text-[14px]"}`}
          >
            {subtitle}
          </div>
        </div>
      </div>
      {children}
    </div>
  );
}
