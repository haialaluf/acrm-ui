import { useContext, useRef, useState } from "react";
import { TickContext } from "@/contexts/useTick";
import { useLeadFlow, type LeadStart } from "@/queries/useLeads";
import type { LeadField, LeadNextIn, LeadNextType } from "@/supabase/client";
import {
  fromDraft,
  isBlank,
  isIncomplete,
  type FieldDraft,
} from "@/utils/deals";
import {
  addFromNow,
  fieldOf,
  firstStage,
  newPipeline,
  outcomePlan,
} from "@/utils/leads";

export type NextChoice = { spec: LeadNextIn | "custom"; at: string };

/** Whether the people being added also become leads, and in which stage. */
export function useNewLead() {
  const now = useContext(TickContext);
  const { data: flow } = useLeadFlow();
  const [isOn, setIsOn] = useState(true);
  const [pickedId, setPickedId] = useState<string | null>(null);
  const [values, setValues] = useState<Record<string, FieldDraft>>({});
  const [nextType, setNextType] = useState<LeadNextType>("call");
  const [next, setNext] = useState<NextChoice>(() => ({
    spec: "2d",
    at: addFromNow("2d", now)!,
  }));
  const [isTried, setIsTried] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);

  const first = firstStage(flow);
  const stage = flow?.stages.find((s) => s.id === pickedId) ?? first;
  const isFirst = stage === first;
  // Someone new waits in the first stage to be contacted, so nothing is asked.
  const plan =
    flow && stage && !isFirst
      ? outcomePlan(flow, newPipeline(now), { toStage: stage.id })
      : null;
  const fields = (plan?.required ?? [])
    .map((id) => fieldOf(flow!, id))
    .filter((f): f is LeadField => !!f);
  const missing = fields
    .filter((f) => isBlank(values[f.id]) || isIncomplete(values[f.id]))
    .map((f) => f.id);

  /** Null when no lead is wanted, undefined when something is missing. */
  function collect(): LeadStart | null | undefined {
    if (!stage || !isOn) return null;
    if (isFirst) return {};
    setIsTried(true);
    if (missing.length) {
      boxRef.current?.scrollIntoView({ block: "center", behavior: "smooth" });
      return undefined;
    }
    return {
      toStage: stage.id,
      fields: Object.fromEntries(
        fields.map((f) => [f.id, fromDraft(values[f.id])]),
      ),
      next: plan?.needsNext ? { type: nextType, at: next.at } : null,
    };
  }

  function reset() {
    setIsOn(true);
    setPickedId(null);
    setValues({});
    setIsTried(false);
  }

  return {
    boxRef,
    flow,
    stage,
    isOn: isOn && !!stage,
    setIsOn,
    pickStage: setPickedId,
    fields,
    values,
    setValue: (id: string, value: FieldDraft) =>
      setValues((current) => ({ ...current, [id]: value })),
    needsNext: !!plan?.needsNext,
    nextType,
    setNextType,
    next,
    setNext,
    missing: isTried ? missing : [],
    collect,
    reset,
  };
}

export type NewLead = ReturnType<typeof useNewLead>;
