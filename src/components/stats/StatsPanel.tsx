import type { ReactNode } from "react";

export default function StatsPanel({ children }: { children: ReactNode }) {
  return (
    <div className="@container flex flex-col gap-[16px] p-[20px] max-w-[1320px] w-full">
      {children}
    </div>
  );
}
