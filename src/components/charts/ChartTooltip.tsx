import type { ReactNode } from "react";
import { useTranslation } from "@/hooks/useTranslation";
import { isRtl } from "@/stores/uiSlice";
import { LegendMark } from "./ChartLegend";

export type TooltipLine = { label: string; value: string; color?: string };

export default function ChartTooltip({
  title,
  lines,
  children,
}: {
  title: ReactNode;
  lines: TooltipLine[];
  children?: ReactNode;
}) {
  const { currentLanguage } = useTranslation();
  return (
    <div
      dir={isRtl(currentLanguage) ? "rtl" : "ltr"}
      className="bg-popover text-popover-foreground border border-border rounded-[10px] px-[12px] py-[8px] text-[13px] leading-[20px] shadow-md max-w-[260px]"
    >
      <div className="font-semibold">{title}</div>
      {lines.map((line) => (
        <div key={line.label} className="flex items-center gap-[8px]">
          {line.color && <LegendMark color={line.color} />}
          <span className="text-muted-foreground">{line.label}</span>
          <span className="ms-auto ps-[12px] font-medium tabular-nums">
            {line.value}
          </span>
        </div>
      ))}
      {children && (
        <div className="text-[12px] text-muted-foreground mt-[4px]">
          {children}
        </div>
      )}
    </div>
  );
}
