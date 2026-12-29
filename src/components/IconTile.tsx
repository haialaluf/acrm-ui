import type { ReactNode } from "react";

/** The square an icon sits in at the start of a row, the size of the avatars
 *  other rows have there. `isPlain` keeps a brand's own colors readable. */
export default function IconTile({
  children,
  isPlain,
}: {
  children: ReactNode;
  isPlain?: boolean;
}) {
  return (
    <span
      className={`shrink-0 w-[40px] h-[40px] rounded-[10px] flex items-center justify-center ${
        isPlain
          ? "bg-card border border-border text-muted-foreground"
          : "bg-accent text-primary solid:bg-primary solid:text-primary-foreground"
      }`}
    >
      {children}
    </span>
  );
}
