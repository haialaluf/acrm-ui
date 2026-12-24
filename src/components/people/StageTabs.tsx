import { useScrollEdgeFade } from "@/hooks/useScrollEdgeFade";
import { useTranslation } from "@/hooks/useTranslation";
import { stageToneStyle } from "@/utils/leads";
import {
  ARCHIVED_TAB,
  IN_CARE_TAB,
  NO_STAGE_TAB,
  type PeopleTab,
} from "@/utils/people";

function Tab({
  active,
  count,
  tone,
  onClick,
  children,
}: {
  active: boolean;
  count: number;
  tone?: React.CSSProperties;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`-mb-px shrink-0 inline-flex items-center gap-[7px] h-[44px] px-[12px] border-b-2 whitespace-nowrap text-[15px] ${
        active
          ? "border-primary text-foreground font-semibold"
          : "border-transparent text-muted-foreground hover:text-foreground"
      }`}
    >
      {tone && (
        <span
          style={tone}
          className="stage-tone w-[8px] h-[8px] rounded-full bg-[var(--stage-dot)]"
        />
      )}
      {children}
      <span className="text-[13px] font-normal text-muted-foreground">
        {count}
      </span>
    </button>
  );
}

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
  const fade = useScrollEdgeFade<HTMLDivElement>();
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
    <div className="shrink-0 border-b border-border px-[8px]">
      <div
        {...fade}
        className="flex overflow-x-auto scrollbar-hide"
        role="group"
        aria-label={t("Stage")}
      >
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
      </div>
    </div>
  );
}
