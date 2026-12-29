import type { ReactNode } from "react";

const SELECTED =
  "border-primary ring-1 ring-inset ring-primary bg-primary/5 solid:bg-accent";

/** One option out of a few, shown whole. Without `isSelected` it is something
 *  to start from rather than a setting. */
export default function ChoiceCard({
  title,
  description,
  icon,
  end,
  isSelected,
  isDense = false,
  onClick,
  children,
}: {
  title: ReactNode;
  description?: ReactNode;
  icon?: ReactNode;
  end?: ReactNode;
  isSelected?: boolean;
  /** For a setting among others, where the options are not the whole page. */
  isDense?: boolean;
  onClick: () => void;
  /** What the option needs once it is chosen. */
  children?: ReactNode;
}) {
  return (
    <div
      className={`rounded-2xl border ${
        isSelected ? SELECTED : "border-border bg-background hover:bg-accent/40"
      }`}
    >
      <button
        type="button"
        aria-pressed={isSelected}
        onClick={onClick}
        className={`w-full h-full flex items-start text-start rounded-2xl ${isDense ? "gap-[10px] p-[12px]" : "gap-[12px] p-[16px]"}`}
      >
        {icon && <span className="shrink-0 mt-[2px]">{icon}</span>}
        <span
          className={`grow min-w-0 flex flex-col ${isDense ? "" : "gap-[4px]"}`}
        >
          <span
            className={isDense ? "text-[14px]" : "text-[15px] font-semibold"}
          >
            {title}
          </span>
          {description && (
            <span
              className={`${isDense ? "text-[12px]" : "text-[13px]"} text-muted-foreground`}
            >
              {description}
            </span>
          )}
        </span>
        {end && (
          <span className="shrink-0 mt-[2px] text-muted-foreground">{end}</span>
        )}
      </button>
      {children && (
        <div
          className={
            isDense ? "ps-[40px] pe-[12px] pb-[12px]" : "px-[16px] pb-[16px]"
          }
        >
          {children}
        </div>
      )}
    </div>
  );
}

/** A few short options side by side, each with an icon over its name. */
export function ChoiceTiles<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: string; icon: ReactNode }[];
  onChange: (value: T) => void;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="grid grid-cols-[repeat(auto-fit,minmax(60px,1fr))] gap-[6px]"
    >
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
          className={`flex flex-col items-center gap-[5px] rounded-[10px] border px-[4px] py-[9px] text-[12.5px] leading-tight text-center ${
            option.value === value
              ? `${SELECTED} font-semibold`
              : "border-border bg-background text-muted-foreground hover:bg-muted"
          }`}
        >
          {option.icon}
          {option.label}
        </button>
      ))}
    </div>
  );
}
