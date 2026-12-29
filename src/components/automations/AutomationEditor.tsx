import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { BarChart3, Copy, Info, Trash2 } from "lucide-react";
import type { AutomationStep, AutomationTrigger } from "@/supabase/client";
import HeaderButton from "@/components/HeaderButton";
import SectionHeader from "@/components/SectionHeader";
import Switch from "@/components/Switch";
import EditPanel from "@/components/builder/EditPanel";
import LeaveGuard from "@/components/builder/LeaveGuard";
import MissingList from "@/components/builder/MissingList";
import { Btn } from "@/components/leads/LeadBits";
import { useTranslation } from "@/hooks/useTranslation";
import { useIsMobile } from "@/hooks/useIsMobile";
import { useCurrentAgents } from "@/queries/useAgents";
import { useCalendars } from "@/queries/useCalendars";
import { useEmailTemplates } from "@/queries/useEmailTemplates";
import {
  useApprovedTemplates,
  useAutomation,
  useAutomationStats,
  useAutomationStepStats,
  useUpdateAutomation,
} from "@/queries/useAutomations";
import FlowCanvas from "./flow/FlowCanvas";
import type { FlowContextValue } from "./flow/context";
import TriggerPanel from "./TriggerPanel";
import { isMissingAudienceTags } from "./audience";
import StepPanel from "./StepPanel";
import { InsertMenu, StepMenu } from "./InsertMenu";
import { blankStep, type StepType } from "./catalog";
import { duplicateStep, findStep, mapStep, removeStep, updateAt } from "./tree";
import { flowSentence, type Lookups, stepInfo, triggerInfo } from "./summaries";

/**
 * The flow editor: canvas on the left, configuration drawer on the right. On a
 * phone the canvas takes the whole screen and the drawer is a bottom sheet
 * that opens when a card is tapped.
 *
 * The whole definition is one piece of local state, edited immutably and saved
 * explicitly. Autosave was tempting and is wrong here: a live automation is
 * enrolling contacts while you edit it, and half-finished steps must not
 * become the definition new runs snapshot.
 */

/** A step id, or the literal `"trigger"` for the trigger node. */
type Selection = string;

export default function AutomationEditor({ id }: { id: string }) {
  const { translate: t } = useTranslation();
  const navigate = useNavigate();

  const { data: automation, isLoading } = useAutomation(id);
  const updateAutomation = useUpdateAutomation();

  const { data: agents } = useCurrentAgents();
  const { data: templates } = useApprovedTemplates();
  const { data: emailTemplates } = useEmailTemplates();
  const { data: calendars } = useCalendars();
  const { data: stats } = useAutomationStats();

  const [name, setName] = useState("");
  const [trigger, setTrigger] = useState<AutomationTrigger | null>(null);
  const [steps, setSteps] = useState<AutomationStep[]>([]);
  const [dirty, setDirty] = useState(false);

  const [selected, setSelected] = useState<Selection>("trigger");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [sentenceOpen, setSentenceOpen] = useState(false);
  const isMobile = useIsMobile();
  const [showStats, setShowStats] = useState(false);
  const [insertAt, setInsertAt] = useState<{
    path: string[];
    index: number;
    anchor: DOMRect;
  } | null>(null);
  const [stepMenuAt, setStepMenuAt] = useState<{
    step: AutomationStep;
    anchor: DOMRect;
  } | null>(null);

  const { data: stepStats } = useAutomationStepStats(id, showStats);

  // Load the saved definition into local state once, and again whenever the
  // server copy changes underneath an unedited editor.
  useEffect(() => {
    if (!automation || dirty) return;
    setName(automation.name);
    setTrigger(automation.trigger);
    setSteps(automation.steps);
  }, [automation, dirty]);

  const lookups: Lookups = useMemo(
    () => ({
      agents: (agents ?? []).map((a) => ({ id: a.id, name: a.name, ai: a.ai })),
      templates: (templates ?? []).map((x) => ({ id: x.id, name: x.name })),
      emailTemplates: (emailTemplates ?? []).map((x) => ({
        id: x.id,
        name: x.name,
      })),
      calendars: (calendars ?? []).map((c) => ({ id: c.id, name: c.name })),
    }),
    [agents, templates, emailTemplates, calendars],
  );

  if (isLoading || !automation || !trigger) return null;

  const selectedStep =
    selected === "trigger" ? null : findStep(steps, selected);

  const editSteps = (fn: (list: AutomationStep[]) => AutomationStep[]) => {
    setSteps(fn(steps));
    setDirty(true);
  };

  const save = async (patch?: { status?: "live" | "paused" }) => {
    await updateAutomation.mutateAsync({
      id,
      version: automation.version,
      definitionChanged: dirty,
      name,
      trigger,
      steps,
      ...patch,
    });
    setDirty(false);
  };

  const sentence = flowSentence(trigger, steps, lookups, t);
  const status = patchStatus(automation.status);
  const cannotSave = isMissingAudienceTags(trigger);

  const openNode = (nodeId: Selection) => {
    setSelected(nodeId);
    setDrawerOpen(true);
  };

  const closeDrawer = () => {
    setSelected("trigger");
    setDrawerOpen(false);
  };

  const duplicate = (step: AutomationStep) => {
    const copy = duplicateStep(step);
    // Appended to the trunk rather than inserted beside the original: the
    // caller knows the step, not the list it lives in, and a copy landing
    // inside a branch it was never in is more surprising than one landing at
    // the end.
    editSteps((list) => [...list, copy]);
    setSelected(copy.id);
  };

  const remove = (step: AutomationStep) => {
    editSteps((list) => removeStep(list, step.id));
    if (selected === step.id) closeDrawer();
  };

  const ctx: FlowContextValue = {
    // A phone shows the selection only while its sheet is open; otherwise the
    // trigger would look selected on every visit.
    selectedId: isMobile && !drawerOpen ? null : selected,
    showStats,
    stats: stepStats,
    triggerStat: stats?.get(id)?.entered,
    lookups,
    select: openNode,
    insert: (path, index, anchor) => setInsertAt({ path, index, anchor }),
    stepMenu: (step, anchor) => setStepMenuAt({ step, anchor }),
  };

  const info = selectedStep
    ? stepInfo(selectedStep, lookups, t)
    : triggerInfo(trigger, lookups, t);

  const drawerBody = selectedStep ? (
    <StepPanel
      key={selectedStep.id}
      step={selectedStep}
      onChange={(next) =>
        editSteps((list) => mapStep(list, selectedStep.id, () => next))
      }
    />
  ) : (
    <TriggerPanel
      trigger={trigger}
      onChange={(next) => {
        setTrigger(next);
        setDirty(true);
      }}
    />
  );

  const finishButton = (
    <Btn
      kind={dirty && isMobile ? "primary" : "outline"}
      disabled={updateAutomation.isPending || (dirty && cannotSave)}
      onClick={async () => {
        if (dirty) await save();
        closeDrawer();
      }}
    >
      {dirty ? t("Save") : t("Done")}
    </Btn>
  );

  const drawerFooter = selectedStep ? (
    <div className="flex items-center gap-2">
      <Btn
        className="!text-destructive-strong"
        onClick={() => remove(selectedStep)}
      >
        <Trash2 className="h-[15px] w-[15px]" />
        {t("Delete step")}
      </Btn>
      <Btn
        className="w-[36px] !px-0"
        aria-label={t("Duplicate")}
        title={t("Duplicate")}
        onClick={() => duplicate(selectedStep)}
      >
        <Copy className="h-[15px] w-[15px]" />
      </Btn>
      <div className="flex-1" />
      {finishButton}
    </div>
  ) : (
    isMobile && <div className="flex justify-end">{finishButton}</div>
  );

  return (
    <div className="flex min-h-0 flex-1">
      <div className="flex min-w-0 flex-1 flex-col">
        <SectionHeader
          title={name}
          renameLabel={t("Automation name")}
          onRename={(next) => {
            setName(next);
            setDirty(true);
          }}
          subtitle={
            <span className="inline-flex items-center gap-[6px]">
              <span className={"h-[7px] w-[7px] rounded-full " + status.dot} />
              {t(status.label)}
            </span>
          }
          onBack={() => void navigate({ to: "/automations" })}
          action={
            <>
              <Btn
                className="@max-[560px]:w-[36px] @max-[560px]:!px-0"
                kind={showStats ? "primary" : "outline"}
                title={t("Stats")}
                aria-pressed={showStats}
                onClick={() => setShowStats(!showStats)}
              >
                <BarChart3 className="h-[16px] w-[16px]" />
                <span className="@max-[560px]:sr-only">{t("Stats")}</span>
              </Btn>
              <Switch
                className="shrink-0"
                checked={automation.status === "live"}
                disabled={cannotSave}
                aria-label={t(status.label)}
                onCheckedChange={(checked) =>
                  void save({ status: checked ? "live" : "paused" })
                }
              />
              <HeaderButton
                label={dirty ? t("Save") : t("Saved")}
                invalid={!dirty}
                disabled={cannotSave}
                loading={updateAutomation.isPending}
                onClick={() => void save()}
              />
            </>
          }
        />

        <button
          type="button"
          className="flex w-full items-start gap-2 border-b border-border bg-card px-[20px] py-[10px] text-start text-[12.5px] leading-relaxed text-muted-foreground md:cursor-default"
          aria-expanded={isMobile ? sentenceOpen : undefined}
          onClick={() => setSentenceOpen(!sentenceOpen)}
        >
          <Info className="mt-[3px] h-[14px] w-[14px] shrink-0" />
          <span
            className={"min-w-0 " + (sentenceOpen ? "" : "max-md:line-clamp-2")}
          >
            <b className="font-semibold text-foreground">{sentence.head}</b>
            {sentence.parts.length ? " → " : ""}
            {sentence.parts.join(" → ")}.
          </span>
        </button>

        {cannotSave && (selectedStep || (isMobile && !drawerOpen)) && (
          <MissingList
            className="border-b border-border px-[20px] py-[10px]"
            items={[
              {
                text: t("Choose at least one tag to save."),
                onGo: () => openNode("trigger"),
              },
            ]}
          />
        )}

        <FlowCanvas trigger={trigger} steps={steps} ctx={ctx} />
      </div>

      <EditPanel
        icon={info.icon}
        tint={info.tint}
        title={selectedStep ? info.title : t("Trigger")}
        subtitle={selectedStep ? t("Step settings") : info.title}
        footer={drawerFooter}
        isPinned
        isOpen={drawerOpen}
        onClose={() => setDrawerOpen(false)}
      >
        {drawerBody}
      </EditPanel>

      {insertAt && (
        <InsertMenu
          anchor={insertAt.anchor}
          onClose={() => setInsertAt(null)}
          onPick={(type: StepType) => {
            const step = blankStep(type, t);
            editSteps((list) =>
              updateAt(list, insertAt.path, (branchSteps) => [
                ...branchSteps.slice(0, insertAt.index),
                step,
                ...branchSteps.slice(insertAt.index),
              ]),
            );
            setInsertAt(null);
            openNode(step.id);
          }}
        />
      )}

      {stepMenuAt && (
        <StepMenu
          anchor={stepMenuAt.anchor}
          onClose={() => setStepMenuAt(null)}
          onDuplicate={() => {
            duplicate(stepMenuAt.step);
            setStepMenuAt(null);
          }}
          onDelete={() => {
            remove(stepMenuAt.step);
            setStepMenuAt(null);
          }}
        />
      )}

      <LeaveGuard
        isDirty={dirty}
        body={t(
          "This automation has unsaved changes. Leaving now will discard them.",
        )}
      />
    </div>
  );
}

function patchStatus(status: string): { dot: string; label: string } {
  if (status === "live") return { dot: "bg-success", label: "Live" };
  if (status === "paused") return { dot: "bg-warning", label: "Paused" };
  return { dot: "bg-input", label: "Draft" };
}
