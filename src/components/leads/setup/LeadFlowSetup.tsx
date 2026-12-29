import PageLoader from "@/components/PageLoader";
import { type MouseEvent, useMemo, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { ArrowLeft, ArrowRight, Zap } from "lucide-react";
import HeaderButton from "@/components/HeaderButton";
import WithPreview from "@/components/WithPreview";
import LeaveGuard from "@/components/builder/LeaveGuard";
import MissingList, { type Missing } from "@/components/builder/MissingList";
import StepsHeader from "@/components/builder/StepsHeader";
import { useIsMobile } from "@/hooks/useIsMobile";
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
  const [initial, setInitial] = useState<LeadFlow>(
    () => saved ?? starterFlow(starter, t),
  );
  const [flow, setFlow] = useState(initial);
  const [remap, setRemap] = useState<Record<string, string>>({});
  const isMobile = useIsMobile();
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

  const problems: Missing[] = [
    ...flowProblems(flow, t).map((problem) => ({
      text: problem.text,
      onGo: steps.some((s) => s.id === problem.step)
        ? () => setStep(problem.step)
        : undefined,
    })),
    ...removedWithLeads
      .filter((r) => !flow.stages.some((s) => s.id === remap[r.id]))
      .map((r) => ({
        text: `${t("Choose where to move the leads of")} ${r.name}`,
      })),
  ];

  const isLast = index === steps.length - 1;
  const isDirty =
    JSON.stringify(flow) !== JSON.stringify(initial) ||
    Object.keys(remap).length > 0;

  const back = () => setStep(steps[index - 1].id);
  const next = () => setStep(steps[index + 1].id);

  function finish(e: MouseEvent) {
    // It stands where Continue was, so the second click of a double click there
    // would save before anything was reviewed.
    if (e.detail > 1) return;
    if (problems.length) {
      setStep("review");
      return;
    }
    save.mutate(
      { flow, stageRemap: remap },
      {
        onSuccess: () => navigate({ to: "/contacts", ignoreBlocker: true }),
        onError: () => setStep("review"),
      },
    );
  }

  const finishProps = {
    onClick: finish,
    disabled: (isLast && problems.length > 0) || (!!saved && !isDirty),
  };

  const headerAction = (
    <>
      {!isMobile && saved && !isLast && (
        <Btn onClick={next}>{t("Continue")}</Btn>
      )}
      {!isMobile && !saved && !isLast && (
        <HeaderButton label={t("Continue")} onClick={next} />
      )}
      {(isMobile ? saved && !isLast : saved || isLast) && (
        <HeaderButton
          {...finishProps}
          icon={saved ? undefined : Zap}
          label={saved ? t("Save") : t("Activate flow")}
          loading={save.isPending}
        />
      )}
    </>
  );

  const fields = (
    <>
      {step === "start" && (
        <StepStart
          starter={starter}
          onStarter={(id) => {
            const next = starterFlow(id, t);
            setStarter(id);
            setInitial(next);
            setFlow(next);
          }}
        />
      )}
      {step === "stages" && <StepStages flow={flow} setFlow={setFlow} />}
      {step === "outcomes" && <StepOutcomes flow={flow} setFlow={setFlow} />}
      {step === "fields" && <StepFields flow={flow} setFlow={setFlow} />}
      {step === "deal" && <StepDeal flow={flow} setFlow={setFlow} />}
      {step === "review" && (
        <>
          <MissingList
            className="mb-[18px]"
            items={
              save.error
                ? [...problems, { text: save.error.message }]
                : problems
            }
          />
          <StepReview
            flow={flow}
            removedWithLeads={removedWithLeads}
            remap={remap}
            setRemap={setRemap}
          />
        </>
      )}
    </>
  );

  return (
    <div className="h-full flex flex-col bg-sidebar">
      <StepsHeader
        title={saved ? t("Edit stages") : t("Set up stages")}
        onBack={
          index > 0 && !isMobile
            ? back
            : () => void navigate({ to: "/contacts" })
        }
        steps={steps.map(({ id, label }) => ({ id, label: t(label) }))}
        current={step}
        onStep={(id) => setStep(id as StepId)}
        isFree
        action={headerAction}
      />

      {step === "stages" || step === "outcomes" ? (
        <WithPreview
          key={step}
          layout="wideForm"
          preview={
            <div className="p-[16px] max-md:hidden">
              <SetupPreview flow={flow} />
            </div>
          }
        >
          {fields}
        </WithPreview>
      ) : (
        <div key={step} className="grow min-h-0 overflow-y-auto">
          <div className="mx-auto max-w-[860px] px-[20px] pt-[20px] pb-[24px]">
            {fields}
          </div>
        </div>
      )}

      {isMobile && (
        <div className="flex items-center gap-[8px] px-[20px] h-[64px] shrink-0 border-t border-border bg-background">
          {index > 0 && (
            <Btn onClick={back}>
              <ArrowLeft className="w-[15px] h-[15px]" />
              {t("Previous")}
            </Btn>
          )}
          <div className="grow" />
          {isLast ? (
            <Btn
              {...finishProps}
              kind="primary"
              disabled={finishProps.disabled || save.isPending}
            >
              <Zap className="w-[15px] h-[15px]" />
              {saved ? t("Save flow") : t("Activate flow")}
            </Btn>
          ) : (
            <Btn kind="primary" onClick={next}>
              {t("Next")}
              <ArrowRight className="w-[15px] h-[15px]" />
            </Btn>
          )}
        </div>
      )}

      <LeaveGuard
        isDirty={isDirty}
        body={t("Your changes to the stages were not saved.")}
      />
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
