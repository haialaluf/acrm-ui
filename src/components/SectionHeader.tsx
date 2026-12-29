import { ArrowLeft, Trash2, X } from "lucide-react";
import type { ReactNode } from "react";
import { useTranslation } from "@/hooks/useTranslation";
import { useShownLocation } from "@/hooks/useShownLocation";
import { useRouter } from "@tanstack/react-router";
import { LinkButton } from "./LinkButton";
import Spinner from "./Spinner";

/** The top line of every page: one height, one title size, and the main action
 *  at its end. */
export default function SectionHeader({
  title,
  onRename,
  renameLabel,
  subtitle,
  closeButton,
  onDelete,
  deleteDisabled,
  deleteDisabledReason,
  deleteLoading,
  action,
  hideBackButton,
  onBack,
  mobileOnlyBack,
}: {
  title: string;
  /** Lets the title be typed over, where the thing is named by the user. */
  onRename?: (title: string) => void;
  renameLabel?: string;
  subtitle?: ReactNode;
  closeButton?: boolean;
  onDelete?: () => void;
  deleteDisabled?: boolean;
  deleteDisabledReason?: string;
  deleteLoading?: boolean;
  action?: ReactNode;
  // Opt out of the depth-based back button. Needed when the header is rendered
  // from a layout route (e.g. the always-visible Stats list panel) where the
  // URL is deeper than the header's own route, so `to=".."` would resolve to a
  // pathless parent and navigate nowhere.
  hideBackButton?: boolean;
  // Explicit back handler, shown instead of the depth-based `to=".."` link.
  // Layout-rendered center panels need this for the same reason they need
  // `hideBackButton`: the relative link can't resolve from their route.
  onBack?: () => void;
  // Hide the back control at md+ - for center panels that are full-screen on
  // mobile (list and menu rail hidden) but sit next to their list on desktop.
  mobileOnlyBack?: boolean;
}) {
  const { translate: t } = useTranslation();
  const location = useShownLocation();
  const router = useRouter();

  const showBackButton =
    !hideBackButton &&
    (!!onBack || location.pathname.split("/").filter(Boolean).length >= 2);

  return (
    <div className="@container header gap-[12px] max-[380px]:gap-[6px]">
      {showBackButton &&
        (onBack ? (
          <button
            className={`p-[8px] rounded-full hover:bg-muted shrink-0 ms-[-8px]${
              mobileOnlyBack ? " md:hidden" : ""
            }`}
            title={t("Back")}
            onClick={onBack}
          >
            <ArrowLeft className="w-[24px] h-[24px]" />
          </button>
        ) : closeButton ? (
          <button
            className="p-[8px] rounded-full hover:bg-muted shrink-0 ms-[-8px]"
            title={t("Close")}
            onClick={() => router.history.back()}
          >
            <X className="w-[24px] h-[24px]" />
          </button>
        ) : (
          <LinkButton to=".." className="shrink-0 ms-[-8px]" title={t("Back")}>
            <ArrowLeft className="w-[24px] h-[24px]" />
          </LinkButton>
        ))}

      <div className={`min-w-0 ${onRename ? "flex-1" : ""}`}>
        {onRename ? (
          <input
            value={title}
            aria-label={renameLabel}
            onChange={(e) => onRename(e.target.value)}
            className="header-title @max-[560px]:text-[17px] block w-full max-w-[320px] -mx-[7px] px-[6px] rounded-[7px] border border-transparent bg-transparent outline-none hover:border-border focus:border-primary focus:bg-background"
          />
        ) : (
          <h1
            dir="auto"
            className="header-title w-fit max-w-full @max-[480px]:text-[17px] @max-[480px]:leading-[19px] @max-[480px]:whitespace-normal @max-[480px]:line-clamp-2 max-[380px]:text-[14px]"
          >
            {t(title)}
          </h1>
        )}
        {subtitle && (
          <div className="text-[13px] leading-[17px] text-muted-foreground truncate">
            {subtitle}
          </div>
        )}
      </div>

      {(action || onDelete) && (
        <div className="ms-auto shrink-0 flex items-center gap-[8px]">
          {onDelete && (
            <button
              className="p-[8px] rounded-full text-muted-foreground hover:bg-destructive/10 hover:text-destructive disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-muted-foreground"
              title={
                deleteDisabled && deleteDisabledReason
                  ? `${t("Delete")} - ${deleteDisabledReason}`
                  : t("Delete")
              }
              onClick={onDelete}
              disabled={deleteDisabled || deleteLoading}
            >
              {deleteLoading ? (
                <Spinner size={20} />
              ) : (
                <Trash2 className="w-[20px] h-[20px]" />
              )}
            </button>
          )}
          {action}
        </div>
      )}
    </div>
  );
}
