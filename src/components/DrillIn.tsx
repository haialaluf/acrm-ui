import type { ReactNode } from "react";
import { ArrowLeft } from "lucide-react";
import { IconBtn } from "@/components/leads/LeadBits";
import { useTranslation } from "@/hooks/useTranslation";

/** A part of a form with a screen of its own. It covers the form it belongs
 *  to, and the page's header with its save button stays in reach. */
export default function DrillIn({
  title,
  onBack,
  children,
}: {
  title: string;
  onBack: () => void;
  children: ReactNode;
}) {
  const { translate: t } = useTranslation();

  return (
    <div className="absolute inset-0 z-50 bg-background flex flex-col">
      <div className="section-body grow min-h-0 overflow-y-auto [scrollbar-gutter:stable] px-[10px]">
        <div className="page-column flex flex-col min-h-full">
          <div className="sticky top-0 z-10 shrink-0 flex items-center gap-[8px] h-[60px] bg-background">
            <IconBtn onClick={onBack} title={t("Back")} aria-label={t("Back")}>
              <ArrowLeft className="w-[20px] h-[20px]" />
            </IconBtn>
            <h2 className="text-[17px] font-semibold truncate">{title}</h2>
          </div>
          <div className="grow flex flex-col gap-[24px] px-[10px] pt-[8px] pb-[24px]">
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}
