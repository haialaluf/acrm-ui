import type { ReactNode } from "react";
import PeriodPicker from "@/components/PeriodPicker";
import RefreshControl from "@/components/RefreshControl";
import StatsPanel from "@/components/stats/StatsPanel";
import { useIntegrations } from "@/hooks/useIntegrations";
import { usePageRefresh } from "@/hooks/usePageRefresh";
import { useTranslation } from "@/hooks/useTranslation";
import { queryKeys } from "@/queries/queryKeys";
import { useIsComparable } from "@/queries/useDashboard";
import useBoundStore from "@/stores/useBoundStore";
import { PERIODS } from "@/utils/dashboardPeriod";

/** The period and how fresh the numbers are, over the blocks. */
export default function DashboardFrame({
  days,
  onDaysChange,
  children,
}: {
  days: number;
  onDaysChange: (days: number) => void;
  children: ReactNode;
}) {
  const { translate: t } = useTranslation();
  const orgId = useBoundStore((state) => state.ui.activeOrgId);
  const isComparable = useIsComparable(days);
  const { allRows } = useIntegrations();
  const refresh = usePageRefresh([
    queryKeys.dashboard.all(orgId),
    queryKeys.whatsappHealth.all(orgId),
    queryKeys.emailHealth.all(orgId),
    ...allRows.whatsapp.map(({ address }) =>
      queryKeys.organizations.spend(orgId, address, days),
    ),
  ]);

  return (
    <StatsPanel>
      <header className="flex items-center justify-between gap-x-[16px] gap-y-[10px] flex-wrap">
        <PeriodPicker days={days} onChange={onDaysChange} options={PERIODS} />
        <div className="flex items-center gap-x-[14px] flex-wrap text-[13px] text-muted-foreground">
          {isComparable && (
            <span>{t("Compared with the previous period")}</span>
          )}
          <RefreshControl {...refresh} />
        </div>
      </header>
      <div className="grid gap-[12px] @xl:gap-[16px] grid-cols-2 @3xl:grid-cols-4">
        {children}
      </div>
    </StatsPanel>
  );
}
