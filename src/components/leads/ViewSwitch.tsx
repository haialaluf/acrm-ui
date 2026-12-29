import type { LucideIcon } from "lucide-react";

/** Switches between ways of showing the same people. */
export default function ViewSwitch<T extends string>({
  views,
  view,
  onView,
  labelClassName,
}: {
  views: { id: T; Icon: LucideIcon; label: string; n?: number }[];
  view: T;
  onView: (view: T) => void;
  /** For hiding the name of the chosen one where there is no room. */
  labelClassName?: string;
}) {
  return (
    <div className="flex shrink-0 rounded-full p-[3px] bg-muted solid:bg-background solid:ring-1 solid:ring-input">
      {views.map(({ id, Icon, label, n }) => (
        <button
          key={id}
          type="button"
          onClick={() => onView(id)}
          title={label}
          aria-label={label}
          aria-pressed={view === id}
          className={`inline-flex items-center gap-[6px] rounded-full h-[30px] max-md:h-[34px] px-[11px] text-[13px] ${
            view === id
              ? "bg-background text-foreground shadow-sm solid:bg-primary solid:text-primary-foreground solid:font-semibold"
              : "text-muted-foreground"
          }`}
        >
          <Icon className="w-[15px] h-[15px]" />
          {view === id && <span className={labelClassName}>{label}</span>}
          {n != null && n > 0 && (
            <span className="rounded-full bg-primary text-primary-foreground text-[11px] px-[6px] leading-[17px] solid:bg-destructive solid:text-on-color">
              {n}
            </span>
          )}
        </button>
      ))}
    </div>
  );
}
