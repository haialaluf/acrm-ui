import type { ReactNode } from "react";

export default function Empty({
  icon,
  title,
  body,
  children,
}: {
  icon?: ReactNode;
  title: string;
  body?: string;
  children?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-[8px] text-center px-[30px] py-[64px]">
      {icon && (
        <div className="w-[52px] h-[52px] rounded-full flex items-center justify-center bg-accent text-primary solid:bg-primary solid:text-primary-foreground">
          {icon}
        </div>
      )}
      <div className="text-[17px] font-semibold">{title}</div>
      {body && <div className="text-[14px] text-muted-foreground">{body}</div>}
      {children && (
        <div className="flex gap-[8px] mt-[8px] empty:hidden">{children}</div>
      )}
    </div>
  );
}
