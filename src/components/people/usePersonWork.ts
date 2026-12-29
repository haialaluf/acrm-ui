import { useContext, useState } from "react";
import dayjs from "dayjs";
import type {
  OutcomeIntent,
  OutcomeSubmit,
} from "@/components/leads/OutcomeForm";
import { useLeadActions } from "@/components/leads/useLeadActions";
import { TickContext } from "@/contexts/useTick";
import { useSaveHomeAddress } from "@/queries/useContacts";
import { useCreateLead, type PipelineLead } from "@/queries/useLeads";
import type { LeadFlow, LeadNext, LeadPipeline } from "@/supabase/client";
import { closingFields, dealFields } from "@/utils/deals";
import {
  dueState,
  isOpenPhase,
  newPipeline,
  offeredOutcomes,
  outcomePlan,
  stageOf,
} from "@/utils/leads";
import { fieldValue, type Person } from "@/utils/people";
import type { CardTab } from "./PersonCard";

export type OpenOptions = {
  /** Leaves without asking about what was typed in the card open now. */
  force?: boolean;
  /** The chat to show, or null for none. Left out, it stays as it is. */
  thread?: string | null;
};

/** A lead to show in the form before it exists. Saving opens the real one, so
 *  closing the form leaves the person as they were. */
const draftLead = (
  { contact }: Person,
  fields: LeadPipeline["fields"] = {},
): PipelineLead => {
  const now = dayjs();
  return {
    leadgen_id: "",
    contact_id: contact.id,
    created_time: now.toISOString(),
    form_name: null,
    campaign_id: null,
    ad_id: null,
    pipeline: { ...newPipeline(now), fields },
  };
};

/** What is known about the person and not about one deal, so buying again does
 *  not ask for it again. */
const knownFields = ({ lead }: Person, flow: LeadFlow | null) => {
  const inDeal = dealFields(flow)?.ids;
  return Object.fromEntries(
    Object.entries(lead?.pipeline.fields ?? {}).filter(
      ([id]) => !inDeal?.has(id),
    ),
  );
};

/** Moving people along the process from their card, wherever it is open. */
export function usePersonWork({
  flow,
  personId,
  onOpen,
}: {
  flow: LeadFlow | null;
  /** Whose card is open. */
  personId: string | null;
  onOpen: (personId: string) => unknown;
}) {
  const now = useContext(TickContext);
  const createLead = useCreateLead();
  const saveAddress = useSaveHomeAddress();
  // Undoing after "save and next" goes back to whom it was about.
  const [savedFrom, setSavedFrom] = useState<string | null>(null);
  const actions = useLeadActions(flow, () => {
    if (savedFrom) onOpen(savedFrom);
    setSavedFrom(null);
  });
  /** What is being reported, by person: the card asked to open can have one
   *  while the one open now still waits to be saved or left. */
  const [reports, setReports] = useState<Record<string, OutcomeIntent>>({});
  const [tab, setTab] = useState<CardTab>("history");
  const [startError, setStartError] = useState<string | null>(null);
  /** The open person was worked on, so their place in a list may change. */
  const [isWorkedOn, setIsWorkedOn] = useState(false);
  const [shownId, setShownId] = useState(personId);
  if (shownId !== personId) {
    setShownId(personId);
    setIsWorkedOn(false);
    setStartError(null);
    const current = personId && reports[personId];
    setReports(current ? { [personId]: current } : {});
  }

  function setReport(id: string, intent: OutcomeIntent | null) {
    setReports(({ [id]: _, ...others }) =>
      intent ? { ...others, [id]: intent } : others,
    );
  }

  async function save(
    { id, lead }: Person,
    submit: OutcomeSubmit,
    suffix?: string,
  ) {
    if (id === personId) setIsWorkedOn(true);
    // A new deal gets a lead of its own, unless a failed try opened it already.
    const isOpened =
      !lead || (!!reports[id]?.isNewDeal && !isOpenPhase(lead.pipeline.phase));
    let leadId = lead?.leadgen_id;
    try {
      if (submit.address) {
        await saveAddress.mutateAsync({ contactId: id, ...submit.address });
      }
      if (isOpened) leadId = await createLead.mutateAsync(id);
    } catch (e) {
      actions.fail(e instanceof Error ? e.message : String(e));
      return false;
    }
    setSavedFrom(null);
    const isSaved = await actions.submit(
      { leadgen_id: leadId!, contact_id: id, isOpened },
      submit,
      suffix,
    );
    if (isSaved) setReport(id, null);
    return isSaved;
  }

  /** Saves at once when nothing is missing; otherwise the card asks for it. */
  async function pickStage(person: Person, toStage: string) {
    actions.clearError();
    const lead = person.lead ?? draftLead(person);
    const { fields, next } = lead.pipeline;
    const plan = outcomePlan(flow!, lead.pipeline, { toStage });
    const isComplete =
      plan.required.every((id) => fieldValue({ ...person, lead }, id).trim()) &&
      !closingFields(flow!, lead.pipeline, plan).optional.length &&
      (!plan.needsNext || dueState(next, now) === "future");

    const isSaved =
      isComplete &&
      (await save(person, {
        toStage,
        fields: Object.fromEntries(plan.required.map((id) => [id, fields[id]])),
        next: plan.needsNext ? next : null,
        note: "",
        sendTemplate: false,
      }));
    if (isSaved) return;
    setReport(person.id, { toStage });
    if (person.id !== personId) onOpen(person.id);
  }

  /** Records another purchase by someone who bought before. */
  function startDeal(person: Person) {
    actions.clearError();
    const isWon = (stageId: string | null) =>
      stageOf(flow, stageId)?.phase === "won";
    const outcome = offeredOutcomes(flow!).find((o) => isWon(o.to_stage));
    setReport(person.id, {
      ...(outcome
        ? { outcome }
        : { toStage: flow!.stages.find((s) => isWon(s.id))?.id }),
      isNewDeal: true,
    });
  }

  async function start(person: Person) {
    setStartError(null);
    try {
      await createLead.mutateAsync(person.id);
    } catch (e) {
      setStartError(e instanceof Error ? e.message : String(e));
    }
  }

  function snooze({ lead }: Person, next: LeadNext) {
    setIsWorkedOn(true);
    if (lead) actions.snooze(lead, next);
  }

  /** Call before opening someone: a report left half done does not wait. */
  function reset(id: string | null) {
    if (id && id !== personId) setReport(id, null);
    actions.clearError();
  }

  return {
    save,
    pickStage,
    reset,
    isWorkedOn,
    setSavedFrom,
    notify: actions.notify,
    toast: actions.toast,
    setTab,
    cardProps: (person: Person) => ({
      lead:
        person.lead && !reports[person.id]?.isNewDeal
          ? person.lead
          : draftLead(person, knownFields(person, flow)),
      onStartDeal: () => startDeal(person),
      intent: reports[person.id] ?? null,
      onIntent: (intent: OutcomeIntent | null) => {
        actions.clearError();
        setReport(person.id, intent);
      },
      onPickStage: (stageId: string) => void pickStage(person, stageId),
      onStart: () => void start(person),
      startError,
      onSnooze: (next: LeadNext) => snooze(person, next),
      isSaving: saveAddress.isPending || createLead.isPending || actions.saving,
      error: actions.error,
      notify: actions.notify,
      tab,
      onTab: setTab,
    }),
  };
}

export type PersonWork = ReturnType<typeof usePersonWork>;
