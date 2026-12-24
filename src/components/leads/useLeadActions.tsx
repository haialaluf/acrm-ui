import { useEffect, useState } from "react";
import { Check } from "lucide-react";
import { useTranslation } from "@/hooks/useTranslation";
import {
  useApplyLeadOutcome,
  useRestoreLead,
  useSnoozeLead,
  type ApplyOutcomeResult,
  type PipelineLead,
} from "@/queries/useLeads";
import type { LeadChange, LeadFlow, LeadNext } from "@/supabase/client";
import { NEXT_TYPE_LABELS, stageOf } from "@/utils/leads";
import { useFormatWhen } from "./LeadBits";
import type { OutcomeSubmit } from "./OutcomeForm";

type Undo = {
  leadId: string;
  contactId: string | null;
  change: LeadChange;
  noteId?: string | null;
};

const TOAST_MS = 5000;

/** Saving a change to a lead, and the message that says what was saved and
 *  offers to undo it. Render `toast` inside a `relative` container. */
export function useLeadActions(
  flow: LeadFlow | null | undefined,
  onUndone?: (leadId: string) => void,
) {
  const { translate: t } = useTranslation();
  const formatWhen = useFormatWhen();
  const applyOutcome = useApplyLeadOutcome();
  const snoozeLead = useSnoozeLead();
  const restore = useRestoreLead();
  const [toast, setToast] = useState<{ message: string; undo?: Undo } | null>(
    null,
  );
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), TOAST_MS);
    return () => clearTimeout(timer);
  }, [toast]);

  async function submit(
    lead: Pick<PipelineLead, "leadgen_id" | "contact_id">,
    s: OutcomeSubmit,
    suffix?: string,
  ) {
    setError(null);
    let result: ApplyOutcomeResult;
    try {
      result = await applyOutcome.mutateAsync({
        leadId: lead.leadgen_id,
        contactId: lead.contact_id,
        outcomeId: s.outcomeId,
        toStage: s.toStage,
        fields: s.fields,
        next: s.next,
        note: s.note || undefined,
        sendTemplate: s.sendTemplate,
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      return false;
    }

    const parts = [t("Saved")];
    if (result.pipeline.next) {
      parts.push(
        `${t("Next step")}: ${t(NEXT_TYPE_LABELS[result.pipeline.next.type])} ${formatWhen(result.pipeline.next.at)}`,
      );
    } else if (result.pipeline.stage !== result.previous.stage) {
      parts.push(
        `${t("Moved to")} ${stageOf(flow, result.pipeline.stage)?.name ?? ""}`,
      );
    }
    if (result.template?.sent) parts.push(t("WhatsApp message sent"));
    if (result.template && !result.template.sent) {
      parts.push(`${t("Message not sent")}: ${result.template.reason}`);
    }
    if (suffix) parts.push(suffix);

    setToast({
      message: parts.join(" · "),
      undo: {
        leadId: lead.leadgen_id,
        contactId: lead.contact_id,
        change: result,
        noteId: result.note_id,
      },
    });
    return true;
  }

  function snooze(lead: PipelineLead, next: LeadNext) {
    snoozeLead.mutate(
      { leadId: lead.leadgen_id, next },
      {
        onSuccess: (change) =>
          setToast({
            message: `${t("Next step moved to")} ${formatWhen(next.at)}`,
            undo: {
              leadId: lead.leadgen_id,
              contactId: lead.contact_id,
              change,
            },
          }),
        onError: (e) => setToast({ message: e.message }),
      },
    );
  }

  function undo(u: Undo) {
    setToast(null);
    restore.mutate(u, {
      onSuccess: () => onUndone?.(u.leadId),
      onError: (e) =>
        setToast({
          message: e.message.includes("lead_changed")
            ? t("Could not undo - the lead changed since")
            : e.message,
        }),
    });
  }

  return {
    submit,
    snooze,
    saving: applyOutcome.isPending,
    error,
    clearError: () => setError(null),
    fail: setError,
    toast: toast && (
      <div
        role="status"
        className="absolute bottom-[22px] start-1/2 -translate-x-1/2 rtl:translate-x-1/2 z-50 flex items-center gap-[12px] rounded-2xl ps-[16px] pe-[8px] py-[7px] min-h-[44px] w-max max-w-[calc(100%-24px)] bg-foreground text-background text-[14px] shadow-xl"
      >
        <Check className="w-[16px] h-[16px] text-success shrink-0" />
        <span>{toast.message}</span>
        {toast.undo && (
          <button
            type="button"
            onClick={() => undo(toast.undo!)}
            className="rounded-full shrink-0 h-[30px] px-[12px] bg-background/15 hover:bg-background/25"
          >
            {t("Undo")}
          </button>
        )}
      </div>
    ),
  };
}
