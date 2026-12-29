import { RefreshCw } from "lucide-react";
import type { usePageRefresh } from "@/hooks/usePageRefresh";
import { useTranslation } from "@/hooks/useTranslation";

/** When the page's numbers were loaded, and a button to load them again. */
export default function RefreshControl({
  updatedAt,
  isRefreshing,
  hasFailed,
  refresh,
}: ReturnType<typeof usePageRefresh>) {
  const { translate: t, currentLanguage } = useTranslation();

  const time =
    updatedAt &&
    new Date(updatedAt).toLocaleString(currentLanguage, {
      ...(new Date(updatedAt).toDateString() !== new Date().toDateString() && {
        day: "numeric",
        month: "short",
      }),
      hour: "2-digit",
      minute: "2-digit",
    });
  const isFailure = hasFailed && !isRefreshing;

  return (
    <div className="flex items-center gap-[4px] text-[13px]">
      <span
        role="status"
        className={
          isFailure ? "text-destructive-strong" : "text-muted-foreground"
        }
      >
        {isFailure
          ? time
            ? t("Not everything refreshed. Showing numbers from {{1}}").replace(
                "{{1}}",
                time,
              )
            : t("Could not load the numbers")
          : isRefreshing
            ? t("Refreshing…")
            : time && `${t("Updated")} ${time}`}
      </span>
      <button
        type="button"
        onClick={refresh}
        disabled={isRefreshing}
        title={t("Refresh")}
        aria-label={t("Refresh")}
        className="relative w-[32px] h-[32px] shrink-0 rounded-full flex items-center justify-center text-primary hover:bg-accent disabled:hover:bg-transparent after:absolute after:inset-[-6px]"
      >
        <RefreshCw
          className={`w-[16px] h-[16px] ${isRefreshing ? "animate-spin" : ""}`}
        />
      </button>
    </div>
  );
}
