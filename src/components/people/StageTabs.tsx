import Tabs, { Tab } from "@/components/Tabs";
import { useTranslation } from "@/hooks/useTranslation";
import { stageToneStyle } from "@/utils/leads";
import {
  ARCHIVED_TAB,
  IN_CARE_TAB,
  NO_STAGE_TAB,
  type PeopleTab,
} from "@/utils/people";

const Divider = () => (
  <span className="shrink-0 w-px my-[12px] mx-[4px] bg-border" />
);

export default function StageTabs({
  tabs,
  active,
  onChange,
  hasFlow,
}: {
  tabs: PeopleTab[];
  active: string | null;
  onChange: (tab: string | null) => void;
  hasFlow: boolean;
}) {
  const { translate: t } = useTranslation();
  const everyone = tabs.reduce(
    (n, tab) => (tab.id === ARCHIVED_TAB ? n : n + tab.count),
    0,
  );
  const names: Record<string, string> = {
    [IN_CARE_TAB]: t("In treatment"),
    [NO_STAGE_TAB]: hasFlow ? t("No stage") : t("No sessions yet"),
    [ARCHIVED_TAB]: t("Archived"),
  };

  return (
    <Tabs label={t("Stage")}>
      <Tab active={!active} count={everyone} onClick={() => onChange(null)}>
        {t("Everyone")}
      </Tab>
      <Divider />
      {tabs.map((tab) => (
        <span key={tab.id} className="contents">
          {tab.id === NO_STAGE_TAB && hasFlow && <Divider />}
          <Tab
            active={active === tab.id}
            count={tab.count}
            tone={tab.stage ? stageToneStyle(tab.stage) : undefined}
            onClick={() => onChange(tab.id)}
          >
            {tab.stage?.name ?? names[tab.id]}
          </Tab>
        </span>
      ))}
    </Tabs>
  );
}
