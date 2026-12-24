import PageLoader from "@/components/PageLoader";
import {
  createFileRoute,
  Navigate,
  Outlet,
  useNavigate,
} from "@tanstack/react-router";
import SectionHeader from "@/components/SectionHeader";
import Tabs, { Tab } from "@/components/Tabs";
import { useShownLocation } from "@/hooks/useShownLocation";
import { useStatsTabs } from "@/hooks/useStatsTabs";
import { useTranslation } from "@/hooks/useTranslation";

export const Route = createFileRoute("/_auth/stats")({
  component: StatsLayout,
});

function StatsLayout() {
  const { translate: t } = useTranslation();
  const navigate = useNavigate();
  const pathname = useShownLocation().pathname;
  const { tabs, isResolved } = useStatsTabs();
  const isShown = tabs.some((tab) => tab.to === pathname);
  // Still mounted for a moment while the shell redirects elsewhere.
  const isLeaving = !pathname.startsWith("/stats");

  return (
    <div className="h-full flex flex-col">
      <SectionHeader title={t("Statistics")} hideBackButton />
      <Tabs label={t("Statistics")}>
        {tabs.map(({ to, label }) => (
          <Tab
            key={to}
            active={to === pathname}
            onClick={() => void navigate({ to })}
          >
            {label}
          </Tab>
        ))}
      </Tabs>
      {isShown ? (
        <div className="grow min-h-0 overflow-y-auto [scrollbar-gutter:stable]">
          <Outlet />
        </div>
      ) : isResolved && !isLeaving && tabs.length > 0 ? (
        <Navigate to={tabs[0].to} replace />
      ) : (
        <PageLoader />
      )}
    </div>
  );
}
