import { useContext, useState } from "react";
import dayjs from "dayjs";
import type {
  OutcomeIntent,
  OutcomeSubmit,
} from "@/components/leads/OutcomeForm";
import { useLeadActions } from "@/components/leads/useLeadActions";
import { TickContext } from "@/contexts/useTick";
import { useCreateLead, type PipelineLead } from "@/queries/useLeads";
import type { LeadFlow, LeadNext } from "@/supabase/client";
import { dueState, newPipeline, outcomePlan } from "@/utils/leads";
import type { Person } from "@/utils/people";
import type { CardTab } from "./PersonCard";

export type OpenOptions = {
  /** Leaves without asking about what was typed in the card open now. */
  force?: boolean;
  /** The chat to show, or null for none. Left out, it stays as it is. */
  thread?: string | null;
};

/** A lead to show in the form before it exists. Saving opens the real one, so
 *  closing the form leaves the person as they were. */
const draftLead = ({ contact }: Person): PipelineLead => {
  const now = dayjs();
  return {
    leadgen_id: "",
    contact_id: contact.id,
    created_time: now.toISOString(),
    platform: null,
    form_id: null,
    form_name: null,
    campaign_id: null,
    adset_id: null,
    ad_id: null,
    contact,
    pipeline: newPipeline(now),
  } as PipelineLead;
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
    const isOpened = !lead;
    let leadId = lead?.leadgen_id;
    if (!leadId) {
      try {
        leadId = await createLead.mutateAsync(id);
      } catch (e) {
        actions.fail(e instanceof Error ? e.message : String(e));
        return false;
      }
    }
    setSavedFrom(null);
    const isSaved = await actions.submit(
      { leadgen_id: leadId, contact_id: id, isOpened },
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
    const values = Object.fromEntries(
      plan.required.map((id) => [id, String(fields[id] ?? "").trim()]),
    );
    const isComplete =
      Object.values(values).every(Boolean) &&
      (!plan.needsNext || dueState(next, now) === "future");

    const isSaved =
      isComplete &&
      (await save(person, {
        toStage,
        fields: values,
        next: plan.needsNext ? next : null,
        note: "",
        sendTemplate: false,
      }));
    if (isSaved) return;
    setReport(person.id, { toStage });
    if (person.id !== personId) onOpen(person.id);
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
      lead: person.lead ?? draftLead(person),
      intent: reports[person.id] ?? null,
      onIntent: (intent: OutcomeIntent | null) => {
        actions.clearError();
        setReport(person.id, intent);
      },
      onPickStage: (stageId: string) => void pickStage(person, stageId),
      onStart: () => void start(person),
      startError,
      onSnooze: (next: LeadNext) => snooze(person, next),
      isSaving: createLead.isPending || actions.saving,
      error: actions.error,
      notify: actions.notify,
      tab,
      onTab: setTab,
    }),
  };
}

export type PersonWork = ReturnType<typeof usePersonWork>;
