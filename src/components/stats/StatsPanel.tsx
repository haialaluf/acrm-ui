import type { ReactNode } from "react";

export default function StatsPanel({ children }: { children: ReactNode }) {
  return (
    <div className="@container flex flex-col gap-[16px] p-[24px] max-md:px-[14px] max-w-[1200px] mx-auto w-full">
      {children}
    </div>
  );
}
