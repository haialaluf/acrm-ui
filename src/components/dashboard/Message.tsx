import type { ReactNode } from "react";

/** Instead of a drawing, when there is none. */
export default function Message({ children }: { children: ReactNode }) {
  return (
    <p className="m-0 grow flex items-center justify-center text-center min-h-[72px] text-[13px] text-muted-foreground">
      {children}
    </p>
  );
}
