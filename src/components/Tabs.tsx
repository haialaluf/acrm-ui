import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import { useScrollEdgeFade } from "@/hooks/useScrollEdgeFade";

export function Tab({
  active,
  count,
  tone,
  onClick,
  children,
}: {
  active: boolean;
  count?: number;
  tone?: CSSProperties;
  onClick: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (active) {
      ref.current?.scrollIntoView({ block: "nearest", inline: "nearest" });
    }
  }, [active]);

  return (
    <button
      ref={ref}
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`-mb-px shrink-0 inline-flex items-center gap-[7px] h-[44px] px-[12px] border-b-2 whitespace-nowrap text-[15px] ${
        active
          ? "border-primary text-foreground font-semibold"
          : "border-transparent text-muted-foreground hover:text-foreground"
      }`}
    >
      {tone && (
        <span
          style={tone}
          className="stage-tone w-[8px] h-[8px] rounded-full bg-[var(--stage-dot)]"
        />
      )}
      {children}
      {count !== undefined && (
        <span className="text-[13px] font-normal text-muted-foreground">
          {count}
        </span>
      )}
    </button>
  );
}

/** The line of choices under a page's header. */
export default function Tabs({
  label,
  children,
  end,
}: {
  label: string;
  children: ReactNode;
  /** Controls at the other end, on a line of their own where there is no room. */
  end?: ReactNode;
}) {
  const fade = useScrollEdgeFade<HTMLDivElement>();

  return (
    <div className="shrink-0 flex flex-wrap items-center border-b border-border px-[8px]">
      <div
        {...fade}
        className="flex grow basis-[220px] min-w-0 overflow-x-auto scrollbar-hide"
        role="group"
        aria-label={label}
      >
        {children}
      </div>
      {end}
    </div>
  );
}
