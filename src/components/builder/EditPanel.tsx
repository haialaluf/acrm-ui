import type { ReactNode } from "react";
import { X, type LucideIcon } from "lucide-react";
import BottomSheet from "@/components/BottomSheet";
import { IconBtn } from "@/components/leads/LeadBits";
import { useIsMobile } from "@/hooks/useIsMobile";
import { useTranslation } from "@/hooks/useTranslation";

/** The settings of what is chosen in a builder: beside it, or in a sheet that
 *  rises from the bottom of a phone. */
export default function EditPanel({
  icon: Icon,
  tint = "var(--primary)",
  title,
  subtitle,
  footer,
  isOpen = true,
  onClose,
  isPinned = false,
  isShort = false,
  children,
}: {
  icon?: LucideIcon;
  tint?: string;
  title: string;
  subtitle?: string;
  footer?: ReactNode;
  isOpen?: boolean;
  onClose: () => void;
  /** Always there where it fits beside the content, whatever `isOpen` says. */
  isPinned?: boolean;
  /** Leaves what is being edited in view above the sheet. */
  isShort?: boolean;
  children: ReactNode;
}) {
  const { translate: t } = useTranslation();
  const isMobile = useIsMobile();
  if (!isOpen && (isMobile || !isPinned)) return null;

  const header = (
    <div className="flex items-center gap-[11px]">
      {Icon && (
        <span
          className="flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-lg text-on-color"
          style={{ background: tint }}
        >
          <Icon className="h-[17px] w-[17px]" />
        </span>
      )}
      <div className="min-w-0 flex-1">
        <div className="truncate text-[14px] font-semibold text-card-foreground max-md:text-[15px]">
          {title}
        </div>
        {subtitle && (
          <div className="mt-[2px] truncate text-[13px] text-muted-foreground">
            {subtitle}
          </div>
        )}
      </div>
      {!isMobile && !isPinned && (
        <IconBtn onClick={onClose} title={t("Close")} aria-label={t("Close")}>
          <X className="h-[19px] w-[19px]" />
        </IconBtn>
      )}
    </div>
  );

  if (isMobile) {
    return (
      <BottomSheet
        title={title}
        header={header}
        footer={footer}
        onClose={onClose}
        isShort={isShort}
      >
        <div className="p-[18px]">{children}</div>
      </BottomSheet>
    );
  }

  return (
    <aside
      aria-label={title}
      className="flex w-[372px] shrink-0 flex-col overflow-hidden border-s border-border bg-card"
    >
      <div className="flex h-[60px] shrink-0 items-center border-b border-border px-[20px]">
        <div className="min-w-0 flex-1">{header}</div>
      </div>
      <div className="min-h-0 flex-1 overflow-auto px-[20px] py-[18px]">
        {children}
      </div>
      {footer && (
        <div className="border-t border-border px-[20px] py-3">{footer}</div>
      )}
    </aside>
  );
}
