import type { ReactNode } from "react";

export type HistoryEntry = { key: string; at: string; content: ReactNode };

/** Laid out like a note, so the two read as one list. */
export default function HistoryEvent({
  icon,
  meta,
  title,
  children,
  end,
}: {
  icon: ReactNode;
  meta: (string | null | undefined)[];
  title: ReactNode;
  children?: ReactNode;
  /** Shown at the end of the row. */
  end?: ReactNode;
}) {
  return (
    <div className="flex gap-[10px]">
      <span className="mt-[2px] shrink-0 text-muted-foreground">{icon}</span>
      <div className="grow min-w-0">
        <div className="truncate text-[12px] text-muted-foreground">
          {meta.filter(Boolean).join(" · ")}
        </div>
        <div className="text-[15px] leading-relaxed mt-[3px] break-words">
          {title}
        </div>
        {children}
      </div>
      {end}
    </div>
  );
}
