import type { ReactNode } from "react";

export default function SectionFooter({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className="shrink-0 px-[20px] pb-[17px] pt-[14px]">
      <div className={`page-column flex flex-col ${className}`}>{children}</div>
    </div>
  );
}
