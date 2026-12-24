import { useEffect, useRef, useState } from "react";
import { Check } from "lucide-react";
import { useTranslation } from "@/hooks/useTranslation";
import {
  useApplyLeadOutcome,
  useRestoreLead,
  useSnoozeLead,
  type ApplyOutcomeResult,
  type PipelineLead,
} from "@/queries/useLeads";
import type { LeadFlow, LeadNext } from "@/supabase/client";
import { NEXT_TYPE_LABELS, stageOf } from "@/utils/leads";
import { useFormatWhen } from "./LeadBits";
import type { OutcomeSubmit } from "./OutcomeForm";
import useBoundStore from "@/stores/useBoundStore";

type Undo = () => Promise<unknown>;

type ToastAction = { label: string; run: () => void };

const TOAST_MS = 5000;

/** Saving a change to a lead, and the message that says what was saved and
 *  offers to undo it. `notify` shows the same message for any other change. Render `toast` inside a `relative` container. */
export function useLeadActions(
  flow: LeadFlow | null | undefined,
  onUndone?: (leadId: string) => void,
) {
  const { translate: t } = useTranslation();
  const formatWhen = useFormatWhen();
  const applyOutcome = useApplyLeadOutcome();
  const snoozeLead = useSnoozeLead();
  const restoreLead = useRestoreLead();
  const [toast, setToast] = useState<{
    message: string;
    undo?: Undo;
    action?: ToastAction;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Keeps the message off the box people type in.
  const isChatOpen = useBoundStore((state) => !!state.ui.activeThreadKey);

  // The message outlives the render it was shown in.
  const latestOnUndone = useRef(onUndone);
  useEffect(() => {
    latestOnUndone.current = onUndone;
  }, [onUndone]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), TOAST_MS);
    return () => clearTimeout(timer);
  }, [toast]);

  const notify = (message: string, undo?: Undo, action?: ToastAction) =>
    setToast({ message, undo, action });

  async function submit(
    lead: Pick<PipelineLead, "leadgen_id" | "contact_id"> & {
      /** Opened by this very change, so undoing it removes the lead. */
      isOpened?: boolean;
    },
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

    notify(parts.join(" · "), async () => {
      await restoreLead.mutateAsync({
        leadId: lead.leadgen_id,
        contactId: lead.contact_id,
        change: result,
        noteId: result.note_id,
        isOpened: lead.isOpened,
      });
      latestOnUndone.current?.(lead.leadgen_id);
    });
    return true;
  }

  function snooze(lead: PipelineLead, next: LeadNext) {
    snoozeLead.mutate(
      { leadId: lead.leadgen_id, next },
      {
        onSuccess: (change) =>
          notify(
            `${t("Next step moved to")} ${formatWhen(next.at)}`,
            async () => {
              await restoreLead.mutateAsync({
                leadId: lead.leadgen_id,
                contactId: lead.contact_id,
                change,
              });
              latestOnUndone.current?.(lead.leadgen_id);
            },
          ),
        onError: (e) => notify(e.message),
      },
    );
  }

  async function undo(run: Undo) {
    setToast(null);
    try {
      await run();
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      notify(
        message.includes("lead_changed")
          ? t("Could not undo - someone made a change since")
          : message,
      );
    }
  }

  return {
    submit,
    snooze,
    notify,
    saving: applyOutcome.isPending,
    error,
    clearError: () => setError(null),
    fail: setError,
    toast: toast && (
      <div
        role="status"
        className={`absolute ${isChatOpen ? "bottom-[76px]" : "bottom-[22px]"} start-1/2 -translate-x-1/2 rtl:translate-x-1/2 z-50 flex items-center gap-[12px] rounded-2xl ps-[16px] pe-[8px] py-[7px] min-h-[44px] w-max max-w-[calc(100%-24px)] bg-foreground text-background text-[14px] shadow-xl`}
      >
        <Check className="w-[16px] h-[16px] text-success shrink-0" />
        <span>{toast.message}</span>
        {toast.undo && (
          <button
            type="button"
            onClick={() => void undo(toast.undo!)}
            className="rounded-full shrink-0 h-[30px] px-[12px] bg-background/15 hover:bg-background/25"
          >
            {t("Undo")}
          </button>
        )}
        {toast.action && (
          <button
            type="button"
            onClick={() => {
              setToast(null);
              toast.action!.run();
            }}
            className="rounded-full shrink-0 h-[30px] px-[12px] bg-background/15 hover:bg-background/25"
          >
            {toast.action.label}
          </button>
        )}
      </div>
    ),
  };
}
