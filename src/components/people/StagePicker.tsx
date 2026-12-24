import { Dropdown } from "antd";
import { Check, ChevronDown } from "lucide-react";
import { StagePill } from "@/components/leads/LeadBits";
import { useTranslation } from "@/hooks/useTranslation";
import type { LeadFlow, LeadStage } from "@/supabase/client";

/** A person's stage, which opens the list of stages to move them to. */
export default function StagePicker({
  flow,
  stage,
  onPick,
}: {
  flow: LeadFlow;
  stage: LeadStage | undefined;
  onPick: (stageId: string) => void;
}) {
  const { translate: t } = useTranslation();

  return (
    // The menu is a portal, but its clicks still bubble here through React.
    <div className="flex min-w-0" onClick={(e) => e.stopPropagation()}>
      <Dropdown
        trigger={["click"]}
        menu={{
          items: flow.stages.map((s) => ({
            key: s.id,
            label: <StagePill stage={s} size="md" />,
            extra: s.id === stage?.id && (
              <Check className="w-[15px] h-[15px]" />
            ),
          })),
          onClick: ({ key }) => {
            if (key !== stage?.id) onPick(key);
          },
        }}
      >
        <button
          type="button"
          aria-label={`${t("Stage")}: ${stage?.name ?? t("No stage")}`}
          className="group inline-flex items-center gap-[3px] min-w-0 rounded-full"
        >
          <StagePill stage={stage} size="md" />
          <ChevronDown className="w-[13px] h-[13px] shrink-0 text-muted-foreground max-md:hidden group-hover:text-foreground" />
        </button>
      </Dropdown>
    </div>
  );
}
