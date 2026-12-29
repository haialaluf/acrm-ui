import PageLoader from "@/components/PageLoader";
import { useMemo, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, ArrowRight, Check, Zap } from "lucide-react";
import { useTranslation } from "@/hooks/useTranslation";
import { useWorkspace } from "@/hooks/useWorkspace";
import { useCurrentAgent } from "@/queries/useAgents";
import { useLeadFlow, useLeads, useSaveLeadFlow } from "@/queries/useLeads";
import type { LeadFlow } from "@/supabase/client";
import { isAdminRole } from "@/utils/roles";
import { Btn } from "../LeadBits";
import {
  flowProblems,
  SetupPreview,
  StepFields,
  StepOutcomes,
  StepReview,
  StepStages,
  StepStart,
} from "./SetupSteps";
import StepDeal from "./StepDeal";
import { starterFlow, type StarterId } from "./starterFlows";

const ALL_STEPS = [
  { id: "start", label: "Start" },
  { id: "stages", label: "Stages" },
  { id: "outcomes", label: "Call outcomes" },
  { id: "fields", label: "Fields" },
  { id: "deal", label: "Deal" },
  { id: "review", label: "Review" },
] as const;

type StepId = (typeof ALL_STEPS)[number]["id"];

function Wizard({ saved }: { saved: LeadFlow | null }) {
  const { translate: t } = useTranslation();
  const navigate = useNavigate();
  const { data: leads = [] } = useLeads();
  const save = useSaveLeadFlow();
  const { isTherapy } = useWorkspace();
  const steps = ALL_STEPS.filter(
    ({ id }) => !(id === "start" && saved) && !(id === "deal" && isTherapy),
  );
  const [step, setStep] = useState<StepId>(steps[0].id);
  const [starter, setStarter] = useState<StarterId>(
    isTherapy ? "clinic" : "service",
  );
  const [flow, setFlow] = useState<LeadFlow>(
    () => saved ?? starterFlow(starter, t),
  );
  const [remap, setRemap] = useState<Record<string, string>>({});
  const index = steps.findIndex((s) => s.id === step);

  const removedWithLeads = useMemo(() => {
    if (!saved) return [];
    const kept = new Set(flow.stages.map((s) => s.id));
    return saved.stages
      .filter((s) => !kept.has(s.id))
      .map((s) => ({
        id: s.id,
        name: s.name,
        count: leads.filter((l) => l.pipeline.stage === s.id).length,
      }))
      .filter((s) => s.count > 0);
  }, [saved, flow, leads]);

  const problems = [
    ...flowProblems(flow, t),
    ...removedWithLeads
      .filter((r) => !flow.stages.some((s) => s.id === remap[r.id]))
      .map((r) => `${t("Choose where to move the leads of")} ${r.name}`),
  ];

  function activate() {
    if (problems.length) return;
    save.mutate(
      { flow, stageRemap: remap },
      { onSuccess: () => navigate({ to: "/contacts" }) },
    );
  }

  const showPreview = step === "stages" || step === "outcomes";

  return (
    <div className="h-full flex flex-col bg-sidebar">
      <div className="header gap-[12px]">
        <Link
          to="/contacts"
          title={t("Back to the list")}
          className="p-[8px] rounded-full hover:bg-muted shrink-0 ms-[-8px]"
        >
          <ArrowLeft className="w-[24px] h-[24px]" />
        </Link>
        <div className="header-title">
          {saved ? t("Edit stages") : t("Set up stages")}
        </div>
        <div className="ms-auto flex items-center gap-[6px] shrink-0">
          {steps.map((s, j) => (
            <span key={s.id} className="inline-flex items-center gap-[6px]">
              {j > 0 && (
                <span
                  className={`h-[2px] w-[8px] md:w-[18px] rounded ${j <= index ? "bg-primary" : "bg-border"}`}
                />
              )}
              <button
                type="button"
                onClick={() => setStep(s.id)}
                className="inline-flex items-center gap-[6px]"
              >
                <span
                  className={`w-[22px] h-[22px] rounded-full text-[12px] inline-flex items-center justify-center ${
                    j === index
                      ? "bg-primary text-primary-foreground"
                      : j < index
                        ? "bg-primary/15 text-primary"
                        : "bg-muted text-muted-foreground"
                  }`}
                >
                  {j < index ? <Check className="w-[13px] h-[13px]" /> : j + 1}
                </span>
                <span
                  className={`hidden lg:inline text-[13px] ${
                    j === index ? "font-semibold" : "text-muted-foreground"
                  }`}
                >
                  {t(s.label)}
                </span>
              </button>
            </span>
          ))}
        </div>
      </div>

      <div className="grow overflow-y-auto">
        <div
          className={`mx-auto flex gap-[32px] px-[20px] py-[20px] md:py-[24px] ${
            showPreview ? "max-w-[1320px]" : "max-w-[860px]"
          }`}
        >
          <div className="grow min-w-0">
            {step === "start" && (
              <StepStart
                starter={starter}
                onStarter={(id) => {
                  setStarter(id);
                  setFlow(starterFlow(id, t));
                }}
              />
            )}
            {step === "stages" && <StepStages flow={flow} setFlow={setFlow} />}
            {step === "outcomes" && (
              <StepOutcomes flow={flow} setFlow={setFlow} />
            )}
            {step === "fields" && <StepFields flow={flow} setFlow={setFlow} />}
            {step === "deal" && <StepDeal flow={flow} setFlow={setFlow} />}
            {step === "review" && (
              <StepReview
                flow={flow}
                removedWithLeads={removedWithLeads}
                remap={remap}
                setRemap={setRemap}
              />
            )}
            {step === "review" && (problems.length > 0 || save.error) && (
              <div className="mt-[14px] text-[13px] text-destructive flex flex-col gap-[4px]">
                {problems.map((p) => (
                  <div key={p}>{p}</div>
                ))}
                {save.error && <div>{save.error.message}</div>}
              </div>
            )}
          </div>
          {showPreview && (
            <div className="hidden xl:block w-[340px] shrink-0">
              <div className="sticky top-0">
                <SetupPreview flow={flow} />
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="flex items-center gap-[8px] px-[20px] h-[64px] shrink-0 border-t border-border bg-background">
        {index > 0 && (
          <Btn onClick={() => setStep(steps[index - 1].id)}>
            <ArrowLeft className="w-[15px] h-[15px]" />
            {t("Previous")}
          </Btn>
        )}
        <div className="grow" />
        {index < steps.length - 1 ? (
          <Btn kind="primary" onClick={() => setStep(steps[index + 1].id)}>
            {t("Next")}
            <ArrowRight className="w-[15px] h-[15px]" />
          </Btn>
        ) : (
          <Btn
            kind="primary"
            onClick={activate}
            disabled={problems.length > 0 || save.isPending}
          >
            <Zap className="w-[15px] h-[15px]" />
            {saved ? t("Save flow") : t("Activate flow")}
          </Btn>
        )}
      </div>
    </div>
  );
}

export default function LeadFlowSetup() {
  const { translate: t } = useTranslation();
  const { data: me } = useCurrentAgent();
  const { data: flow, isPending } = useLeadFlow();

  if (isPending || !me) {
    return <PageLoader />;
  }

  if (!isAdminRole(me.extra?.role)) {
    return (
      <div className="h-full flex items-center justify-center text-[14px] text-muted-foreground">
        {t("Only admins can change the stages.")}
      </div>
    );
  }

  return <Wizard saved={flow ?? null} />;
}
