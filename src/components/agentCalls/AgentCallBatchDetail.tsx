import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { LoaderCircle, Pause, Play, RotateCcw } from "lucide-react";
import Button from "@/components/Button";
import ConfirmModal from "@/components/ConfirmModal";
import { useFormatWhen } from "@/components/leads/LeadBits";
import Empty from "@/components/people/Empty";
import SidePanel, { type PanelPlace } from "@/components/SidePanel";
import StatTile from "@/components/StatTile";
import StatusBadge from "@/components/StatusBadge";
import { useTranslation } from "@/hooks/useTranslation";
import {
  useAgentCallBatch,
  useAgentCallSettings,
  useMoveAgentCallBatch,
  useVoiceAgent,
} from "@/queries/useAgentCalls";
import {
  agentCallBatchLook,
  agentCallCounts,
  agentCallLook,
} from "@/utils/agentCalls";
import { fill } from "@/utils/fill";
import { formatPhoneNumber, ltrIsolate } from "@/utils/FormatUtils";

const TILES = [
  { label: "Callbacks set", results: ["booked"], color: "var(--success)" },
  { label: "No answer", results: ["no_answer"], color: "var(--foreground)" },
  {
    label: "Not interested",
    results: ["not_interested"],
    color: "var(--foreground)",
  },
  {
    label: "No time agreed",
    results: ["call_later", "unclear", "wrong_person"],
    color: "var(--foreground)",
  },
  {
    label: "Do not call again",
    results: ["do_not_call"],
    color: "var(--destructive)",
  },
  { label: "Call failed", results: ["failed"], color: "var(--destructive)" },
];

const PILL =
  "flex items-center gap-[6px] rounded-full border border-border bg-card px-4 py-2 text-[14px] hover:bg-accent";

/** One round of the voice agent's calls, beside the list: how far it got, and
 *  what came out of each call. */
export default function AgentCallBatchDetail({
  batchId,
  ...panel
}: {
  batchId: string;
  place: PanelPlace;
  onGo: (batchKey: string) => void;
  onClose: () => void;
}) {
  const { translate: t } = useTranslation();
  const navigate = useNavigate();
  const formatWhen = useFormatWhen();
  const agent = useVoiceAgent();
  const settings = useAgentCallSettings();
  const { data: batch, isLoading } = useAgentCallBatch(batchId);
  const move = useMoveAgentCallBatch(batchId);
  const [isStopping, setIsStopping] = useState(false);
  const [filter, setFilter] = useState<string | null>(null);

  if (!batch) {
    return (
      <SidePanel label={t("Calls")} {...panel}>
        {isLoading ? (
          <div className="flex justify-center py-[64px] appear-late">
            <LoaderCircle className="w-6 h-6 animate-spin text-muted-foreground" />
          </div>
        ) : (
          <Empty title={t("These calls are not here anymore")} />
        )}
      </SidePanel>
    );
  }

  const { calls } = batch;
  const counts = agentCallCounts(calls);
  const look = agentCallBatchLook(batch, settings?.is_calling_time);
  const isOpen = batch.status === "running" || batch.status === "paused";
  const title =
    counts.total === 1
      ? fill(t, "{name}: calls to one person", { name: agent?.name ?? "" })
      : fill(t, "{name}: calls to {n} people", {
          name: agent?.name ?? "",
          n: counts.total,
        });
  const shownResults = TILES.find((tile) => tile.label === filter)?.results;
  const shown = shownResults
    ? calls.filter((call) => shownResults.includes(call.result ?? ""))
    : calls;
  const unanswered = calls.filter((call) => call.result === "no_answer");

  const callAgain = () =>
    void navigate({
      to: "/contacts/call",
      state: { contactIds: unanswered.map((call) => call.contact_id) },
    });

  return (
    <SidePanel label={title} {...panel}>
      <div className="overflow-y-auto grow px-[20px] pb-[24px] flex flex-col gap-[16px]">
        <div>
          <div className="flex items-start gap-[10px]">
            <h2 className="grow min-w-0 text-[18px] font-semibold break-words">
              {title}
            </h2>
            <span className="shrink-0 pt-[3px]">
              <StatusBadge label={t(look.label)} tone={look.tone} />
            </span>
          </div>
          <div className="mt-[4px] text-[14px] text-muted-foreground">
            {formatWhen(batch.created_at)}
            {!isOpen &&
              ` · ${fill(t, "{n} of {m} answered", { n: counts.answered, m: counts.total })}`}
          </div>
        </div>

        {!batch.finished_at && (
          <div>
            <div className="text-[14px] font-semibold mb-[7px]">
              {fill(t, "{n} of {m} finished", {
                n: counts.finished,
                m: counts.total,
              })}
            </div>
            <div className="h-[8px] rounded-full bg-muted overflow-hidden">
              <div
                className="h-full rounded-full bg-primary"
                style={{ width: `${(counts.finished / counts.total) * 100}%` }}
              />
            </div>
            <div className="mt-[14px] grid grid-cols-3 gap-[8px]">
              <StatTile
                label={t("In a call now")}
                value={counts.calling}
                color="var(--success)"
              />
              <StatTile
                label={t("Waiting")}
                value={counts.waiting}
                color="var(--foreground)"
              />
              <StatTile
                label={t("Callbacks set")}
                value={counts.booked}
                color="var(--success)"
              />
            </div>
          </div>
        )}

        {isOpen && (
          <div>
            <div className="flex flex-wrap gap-[8px]">
              {batch.status === "running" ? (
                <Button
                  className={PILL}
                  loading={move.isPending}
                  onClick={() => move.mutate("pause")}
                >
                  <Pause className="w-[14px] h-[14px]" />
                  {t("Pause")}
                </Button>
              ) : (
                <Button
                  className={PILL}
                  loading={move.isPending}
                  onClick={() => move.mutate("resume")}
                >
                  <Play className="w-[14px] h-[14px]" />
                  {t("Resume")}
                </Button>
              )}
              <Button
                className="rounded-full border border-destructive/30 text-destructive px-4 py-2 text-[14px]"
                onClick={() => setIsStopping(true)}
              >
                {t("Stop")}
              </Button>
            </div>
            <div className="mt-[10px] text-[13px] text-muted-foreground">
              {batch.status === "paused"
                ? t("No new calls start until you resume.")
                : settings?.is_calling_time === false
                  ? fill(
                      t,
                      "The rest are called from Sunday to Thursday, {from} to {until}, Israel time. It continues by itself.",
                      {
                        from: settings.calling_from,
                        until: settings.calling_until,
                      },
                    )
                  : t("You can close this page. The calls continue.")}
            </div>
          </div>
        )}
        {move.error && !isStopping && (
          <div className="text-[13px] text-destructive">
            {t(move.error.message)}
          </div>
        )}

        {batch.finished_at && (
          <div className="grid grid-cols-3 gap-[8px]">
            {TILES.map(({ label, results, color }) => {
              const value = calls.filter((call) =>
                results.includes(call.result ?? ""),
              ).length;
              return (
                <StatTile
                  key={label}
                  label={t(label)}
                  value={value}
                  color={value ? color : "var(--muted-foreground)"}
                  active={filter === label}
                  onClick={
                    value
                      ? () => setFilter(filter === label ? null : label)
                      : undefined
                  }
                />
              );
            })}
          </div>
        )}

        {batch.finished_at && unanswered.length > 0 && (
          <div>
            <Button className={PILL} onClick={callAgain}>
              <RotateCcw className="w-[14px] h-[14px]" />
              {unanswered.length === 1
                ? t("Call the one who did not answer again")
                : fill(t, "Call the {n} who did not answer again", {
                    n: unanswered.length,
                  })}
            </Button>
          </div>
        )}

        <div className="flex flex-col rounded-xl border border-border overflow-hidden bg-card">
          {shown.map((call) => {
            const { label, tone } = agentCallLook(call);
            return (
              <button
                key={call.id}
                type="button"
                onClick={() =>
                  void navigate({
                    to: "/contacts/$contactId",
                    params: { contactId: call.contact_id },
                  })
                }
                className="flex items-center gap-[12px] px-[14px] py-[10px] border-b border-border last:border-b-0 text-start hover:bg-accent"
              >
                <span className="grow min-w-0 text-[14px] truncate">
                  {call.contact?.name ||
                    ltrIsolate(formatPhoneNumber(call.to_number.slice(1)))}
                </span>
                {call.callback_at && (
                  <span className="shrink-0 text-[12px] text-muted-foreground tabular-nums">
                    {formatWhen(call.callback_at)}
                  </span>
                )}
                <span className="shrink-0">
                  <StatusBadge label={t(label)} tone={tone} />
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <ConfirmModal
        open={isStopping}
        title={t("Stop these calls?")}
        body={
          <>
            {t(
              "Nobody else is called. Calls that already started are not cut off.",
            )}
            {move.error && (
              <div className="mt-[8px] text-[13px] text-destructive">
                {t(move.error.message)}
              </div>
            )}
          </>
        }
        confirmLabel={t("Stop")}
        loading={move.isPending}
        onConfirm={() =>
          move.mutate("stop", { onSuccess: () => setIsStopping(false) })
        }
        onCancel={() => setIsStopping(false)}
      />
    </SidePanel>
  );
}
