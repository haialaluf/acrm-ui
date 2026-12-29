import type { ReactNode } from "react";

export function Card({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={`bg-popover border border-border rounded-[16px] p-[20px] ${className}`}
    >
      {children}
    </section>
  );
}

export function CardHead({
  title,
  note,
  right,
}: {
  title: string;
  note?: ReactNode;
  right?: ReactNode;
}) {
  return (
    <header className="flex flex-wrap items-baseline justify-between gap-x-[12px] gap-y-[8px] mb-[16px]">
      <div className="flex flex-wrap items-baseline gap-x-[10px] gap-y-[2px] min-w-0">
        <h3 className="min-w-0 text-[14px] font-semibold wrap-anywhere m-0">
          {title}
        </h3>
        {note && (
          <span className="text-[12px] text-muted-foreground">{note}</span>
        )}
      </div>
      {right}
    </header>
  );
}

/** One detail of an account: what it is, over what it says. */
export function Fact({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="min-w-0">
      <dt className="text-[12px] text-muted-foreground mb-[4px]">{label}</dt>
      <dd className="m-0 text-[14px] leading-[22px]">{children}</dd>
    </div>
  );
}
