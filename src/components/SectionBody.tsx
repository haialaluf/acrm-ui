import type { ReactNode } from "react";

/** What a page has under its header, in a column down the middle. */
export default function SectionBody({
  children,
  className = "",
}: {
  children?: ReactNode;
  className?: string;
}) {
  return (
    <div className="relative grow min-w-0 min-h-0">
      <div className="section-body overflow-y-auto [scrollbar-gutter:stable] w-full h-full pt-[20px] px-[10px]">
        <div
          className={`page-column flex flex-col gap-[4px] min-h-full pb-[24px] ${className}`}
        >
          {children}
        </div>
      </div>
    </div>
  );
}
