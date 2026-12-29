import { useNavigate } from "@tanstack/react-router";
import { LayoutDashboard, Pencil } from "lucide-react";
import HeaderButton from "@/components/HeaderButton";
import PageLoader from "@/components/PageLoader";
import SectionHeader from "@/components/SectionHeader";
import { NothingConnected } from "@/components/stats/health/HealthPage";
import { useTranslation } from "@/hooks/useTranslation";
import BlockCard, { pairedNumbers } from "./BlockCard";
import DashboardFrame from "./DashboardFrame";
import { useDashboardBlocks } from "./useDashboardBlocks";

export default function DashboardPage({
  days,
  onDaysChange,
}: {
  days: number;
  onDaysChange: (days: number) => void;
}) {
  const { translate: t } = useTranslation();
  const navigate = useNavigate();
  const { blocks, flow } = useDashboardBlocks();
  const paired = pairedNumbers(blocks ?? []);

  return (
    <div className="h-full flex flex-col">
      <SectionHeader
        title={t("Dashboard")}
        hideBackButton
        action={
          <HeaderButton
            icon={Pencil}
            label={t("Edit")}
            onClick={() =>
              void navigate({ to: "/dashboard/edit", search: (now) => now })
            }
          />
        }
      />
      {!blocks ? (
        <PageLoader />
      ) : (
        <div className="grow min-h-0 overflow-y-auto [scrollbar-gutter:stable]">
          {blocks.length ? (
            <DashboardFrame days={days} onDaysChange={onDaysChange}>
              {blocks.map((block) => (
                <BlockCard
                  key={block.id}
                  block={block}
                  flow={flow}
                  days={days}
                  isPaired={paired.has(block.id)}
                />
              ))}
            </DashboardFrame>
          ) : (
            <NothingConnected
              icon={LayoutDashboard}
              title={t("The dashboard is empty")}
              body={t("Click Edit to add blocks to it.")}
            />
          )}
        </div>
      )}
    </div>
  );
}
