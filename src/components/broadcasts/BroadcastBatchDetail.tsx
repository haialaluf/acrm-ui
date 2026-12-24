import { useState } from "react";
import { LoaderCircle, Pause, Play, RotateCcw } from "lucide-react";
import { useNavigate } from "@tanstack/react-router";
import Button from "@/components/Button";
import ConfirmModal from "@/components/ConfirmModal";
import HideIfNotPermitted from "@/components/HideIfNotPermitted";
import Empty from "@/components/people/Empty";
import SidePanel, { type PanelPlace } from "@/components/SidePanel";
import StatTile from "@/components/StatTile";
import StatusBadge from "@/components/StatusBadge";
import { useTranslation } from "@/hooks/useTranslation";
import {
  isDispatching,
  useBroadcastBatches,
  useBroadcastBatchMessages,
  useCancelBroadcastBatch,
  usePauseBroadcastBatch,
  useResumeBroadcastBatch,
} from "@/queries/useBroadcasts";
import { failureReason } from "@/utils/failureReason";
import { encodeBatchKey } from "./batchKey";
import { batchStatus, batchStatusLabel, batchStatusTone } from "./batchStatus";
import {
  formatBatchDayLong,
  formatBatchTime,
  formatEventTime,
} from "./formatScheduledDate";
import {
  FAILURE_KINDS,
  messageKindLabel,
  messageMatchesStatus,
  messageStatusKind,
  messageStatusTime,
} from "./messageStatus";
import type { MessageStatusKind } from "./messageStatus";

/** One clickable stat tile: a status bucket, its count, and how to paint it. */
type StatTileSpec = {
  kind: MessageStatusKind;
  label: string;
  value: number;
  color: string;
};

/** One batch beside the list: its numbers, who got it, and stopping it. */
export default function BroadcastBatchDetail({
  createdAt,
  scheduledDate,
  ...panel
}: {
  createdAt: string;
  scheduledDate: string;
  place: PanelPlace;
  onGo: (batchKey: string) => void;
  onClose: () => void;
}) {
  const { translate: t, currentLanguage } = useTranslation();
  const navigate = useNavigate();
  const [confirming, setConfirming] = useState(false);
  // Clicking a stat tile filters the recipient list to that status; clicking
  // the same tile again clears the filter.
  const [statusFilter, setStatusFilter] = useState<MessageStatusKind | null>(
    null,
  );

  const { data: batches, isLoading } = useBroadcastBatches();
  const batch = batches?.find(
    (b) => b.created_at === createdAt && b.scheduled_date === scheduledDate,
  );
  const { data: messages, isLoading: messagesLoading } =
    useBroadcastBatchMessages(
      createdAt,
      scheduledDate,
      !!batch &&
        isDispatching({
          pending_count: batch.pending_count ?? 0,
          paused_count: batch.paused_count ?? 0,
          scheduled_at: batch.scheduled_at,
        }),
    );
  const cancelBatch = useCancelBroadcastBatch();
  const pauseBatch = usePauseBroadcastBatch();
  const resumeBatch = useResumeBroadcastBatch();

  if (!batch) {
    return (
      <SidePanel label={t("Broadcast")} {...panel}>
        {isLoading ? (
          <div className="flex justify-center py-[64px] appear-late">
            <LoaderCircle className="w-6 h-6 animate-spin text-muted-foreground" />
          </div>
        ) : (
          <Empty title={t("This broadcast is not here anymore")} />
        )}
      </SidePanel>
    );
  }

  const status = batchStatus({
    scheduled_date: batch.scheduled_date ?? scheduledDate,
    scheduled_at: batch.scheduled_at,
    recipient_count: batch.recipient_count ?? 0,
    pending_count: batch.pending_count ?? 0,
    paused_count: batch.paused_count ?? 0,
    failed_count: batch.failed_count ?? 0,
    cancelled_count: batch.cancelled_count ?? 0,
  });
  const canCancel = (batch.pending_count ?? 0) > 0;
  const failedCount = batch.failed_count ?? 0;
  const paused = status === "paused";
  const pausedCount = batch.paused_count ?? 0;
  const schedule = {
    scheduled_date: batch.scheduled_date ?? scheduledDate,
    scheduled_at: batch.scheduled_at,
  };
  const sendTime = formatBatchTime(schedule);

  const filteredMessages = messages?.filter(
    (m) => !statusFilter || messageMatchesStatus(m.status, statusFilter),
  );

  function toggleFilter(kind: MessageStatusKind) {
    setStatusFilter((cur) => (cur === kind ? null : kind));
  }

  function confirmCancel() {
    cancelBatch.mutate(
      { createdAt, scheduledDate },
      { onSuccess: () => setConfirming(false) },
    );
  }

  function resendToFailed() {
    void navigate({
      to: "/conversations/bulk-send",
      search: { resendBatch: encodeBatchKey(createdAt, scheduledDate) },
      state: { goesBack: true },
    });
  }

  function openContact(contactId: string | null) {
    if (!contactId) return;
    void navigate({
      to: "/contacts/$contactId",
      params: { contactId },
    });
  }

  // The six buckets every channel has. Always rendered, however empty - a tile
  // disappearing when its count is zero would read as a broken page.
  const coreTiles: StatTileSpec[] = [
    {
      kind: "pending",
      label: t("Pending"),
      value: batch.pending_count ?? 0,
      color: "var(--foreground)",
    },
    ...(pausedCount > 0
      ? [
          {
            kind: "paused" as const,
            label: t("Paused"),
            value: pausedCount,
            color: "var(--muted-foreground)",
          },
        ]
      : []),
    {
      kind: "sent",
      label: t("Sent"),
      value: batch.sent_count ?? 0,
      color: "var(--foreground)",
    },
    {
      kind: "delivered",
      label: t("Delivered"),
      value: batch.delivered_count ?? 0,
      color: "var(--success)",
    },
    {
      kind: "read",
      // An email "read" is an SES Open event - the tracking pixel loading - not
      // a read receipt. See EMAIL_KIND_LABELS in messageStatus.ts.
      label: batch.service === "email" ? t("Opened") : t("Read"),
      value: batch.read_count ?? 0,
      color: "var(--success)",
    },
    {
      kind: "failed",
      label: t("Failed"),
      value: batch.failed_count ?? 0,
      color: "var(--destructive)",
    },
    {
      kind: "cancelled",
      label: t("Cancelled"),
      value: batch.cancelled_count ?? 0,
      color: "var(--muted-foreground)",
    },
  ];

  // Appended rather than replacing the Failed tile: bounced and suppressed are
  // a subset *of* failed but do not account for all of it - a rejection or a
  // rendering failure is neither - so dropping Failed would hide those
  // entirely.
  //
  // Each appears only once it has happened, except spam reports, which stay
  // visible at zero on purpose: "0" is the answer to "are we getting
  // complaints?", and a tile that vanishes when healthy cannot give it. SES
  // begins reviewing an account at a 0.1% complaint rate, so the first
  // complaint matters far more than its count suggests.
  const emailTiles: StatTileSpec[] =
    batch.service === "email"
      ? (
          [
            {
              kind: "bounced",
              label: t("Bounced"),
              value: batch.bounced_count ?? 0,
              color: "var(--destructive)",
            },
            {
              kind: "soft_bounced",
              label: t("Soft bounced"),
              value: batch.soft_bounced_count ?? 0,
              // `-strong`, not the bare hue: StatTile paints this as the large
              // number's text colour, and global.css warns the mid-lightness
              // fills fall below contrast when used as text.
              color: "var(--warning-strong)",
            },
            {
              kind: "complained",
              label: t("Spam reports"),
              value: batch.complained_count ?? 0,
              color: "var(--destructive)",
            },
            {
              kind: "suppressed",
              label: t("Opted out"),
              value: batch.suppressed_count ?? 0,
              color: "var(--muted-foreground)",
            },
          ] satisfies StatTileSpec[]
        ).filter((tile) => tile.kind === "complained" || tile.value > 0)
      : [];

  const tiles = [...coreTiles, ...emailTiles];

  return (
    <SidePanel label={batch.template_name ?? t("Broadcast")} {...panel}>
      <div className="overflow-y-auto grow px-[20px] pb-[24px] flex flex-col gap-[16px]">
        <div>
          <div className="flex items-start gap-[10px]">
            <h2 className="grow min-w-0 text-[18px] font-semibold break-words">
              {batch.template_name ?? t("Broadcast")}
            </h2>
            <span className="shrink-0 pt-[3px]">
              <StatusBadge
                label={batchStatusLabel(status, t)}
                tone={batchStatusTone(status)}
              />
            </span>
          </div>
          <div className="mt-[4px] text-[14px] text-muted-foreground">
            {formatBatchDayLong(schedule, t, currentLanguage)}
            {sendTime && ` ${sendTime}`}
            {(batch.batches_total ?? 1) > 1 &&
              ` · ${t("Batch")} ${(batch.batch_index ?? 0) + 1}/${batch.batches_total}`}
          </div>
        </div>

        {paused && (
          <div className="flex flex-wrap items-center gap-x-[14px] gap-y-[12px] rounded-xl border border-border bg-card px-[16px] py-[14px]">
            <div className="flex items-center justify-center shrink-0 w-[36px] h-[36px] rounded-full bg-muted">
              <Pause className="w-[16px] h-[16px] text-muted-foreground" />
            </div>
            <div className="min-w-0 flex-1 basis-[200px]">
              <div className="text-[14px] font-semibold">
                {t("This batch is paused")}
              </div>
              <div className="text-[13px] text-muted-foreground leading-snug">
                {pausedCount}{" "}
                {t("messages are waiting and won't go out until you resume.")}
              </div>
            </div>
            <Button
              className="primary shrink-0 flex items-center gap-[6px] rounded-full px-4 py-2 text-[14px]"
              loading={resumeBatch.isPending}
              onClick={() => resumeBatch.mutate({ createdAt, scheduledDate })}
            >
              <Play className="w-[14px] h-[14px]" />
              {t("Resume")}
            </Button>
          </div>
        )}

        {failedCount > 0 && (
          <HideIfNotPermitted surface="broadcasts.create">
            <div className="flex flex-wrap items-center gap-x-[14px] gap-y-[12px] rounded-xl border border-destructive/30 bg-card px-[16px] py-[14px]">
              <div className="flex items-center justify-center shrink-0 w-[36px] h-[36px] rounded-full bg-destructive/10">
                <RotateCcw className="w-[16px] h-[16px] text-destructive" />
              </div>
              <div className="min-w-0 flex-1 basis-[200px]">
                <div className="text-[14px] font-semibold">
                  {failedCount} {t("messages failed to send")}
                </div>
                <div className="text-[13px] text-muted-foreground leading-snug">
                  {t(
                    "Opens the same message, ready to send to the failed recipients only. You can change anything before sending.",
                  )}
                </div>
              </div>
              <Button
                className="primary shrink-0 flex items-center gap-[6px] rounded-full px-4 py-2 text-[14px]"
                onClick={resendToFailed}
              >
                <RotateCcw className="w-[14px] h-[14px]" />
                {t("Resend to failed")}
              </Button>
            </div>
          </HideIfNotPermitted>
        )}

        {canCancel && (
          <div className="flex flex-wrap gap-[8px]">
            {!paused && (
              <Button
                className="flex items-center gap-[6px] rounded-full border border-border bg-card px-4 py-2 text-[14px] hover:bg-accent"
                loading={pauseBatch.isPending}
                title={t(
                  "Stops the messages that have not gone out yet. You can resume at any time.",
                )}
                onClick={() => pauseBatch.mutate({ createdAt, scheduledDate })}
              >
                <Pause className="w-[14px] h-[14px]" />
                {t("Pause sending")}
              </Button>
            )}
            <Button
              className="rounded-full border border-destructive/30 text-destructive px-4 py-2 text-[14px]"
              loading={cancelBatch.isPending}
              onClick={() => setConfirming(true)}
            >
              {t("Cancel this batch")}
            </Button>
          </div>
        )}

        <div className="grid grid-cols-3 gap-[8px]">
          {tiles.map((tile) => (
            <StatTile
              key={tile.kind}
              label={tile.label}
              value={tile.value}
              color={tile.value ? tile.color : "var(--muted-foreground)"}
              active={statusFilter === tile.kind}
              onClick={
                tile.value > 0 ? () => toggleFilter(tile.kind) : undefined
              }
            />
          ))}
        </div>

        <div>
          <div className="flex items-center justify-between mb-[8px]">
            <div className="text-[14px] text-muted-foreground">
              {statusFilter
                ? `${filteredMessages?.length ?? 0} / ${batch.recipient_count} ${t("recipients")}`
                : `${batch.recipient_count} ${t("recipients")}`}
            </div>
            {statusFilter && (
              <button
                className="text-[12px] text-primary"
                onClick={() => setStatusFilter(null)}
              >
                {t("Clear filter")}
              </button>
            )}
          </div>

          {messagesLoading && (
            <div className="flex justify-center p-4 appear-late">
              <LoaderCircle className="w-6 h-6 animate-spin text-muted-foreground" />
            </div>
          )}

          <div className="flex flex-col rounded-xl border border-border overflow-hidden bg-card">
            {filteredMessages?.map((m) => {
              // A filtered list answers a question about *that* bucket ("when
              // was this delivered?"), so the row reports the clicked bucket
              // and the moment it was reached. Unfiltered, it reports how far
              // the message got and when that happened. Either way the time
              // belongs to the label next to it, rather than always being the
              // send time.
              const ownKind = messageStatusKind(m.status);
              const kind = statusFilter ?? ownKind;
              const at = messageStatusTime(m.status, kind) ?? m.timestamp;
              // Gated on the message's own furthest state, not the filtered
              // label: buckets overlap, so a failure still deserves its reason
              // while the list is filtered to "sent".
              const reason = FAILURE_KINDS.has(ownKind)
                ? failureReason(m.status)
                : null;

              return (
                <div
                  key={m.message_id}
                  className={
                    "flex items-center justify-between gap-[12px] px-[14px] py-[10px] border-b border-border last:border-b-0 " +
                    (m.contact_id ? "cursor-pointer hover:bg-accent" : "")
                  }
                  onClick={() => openContact(m.contact_id)}
                >
                  <span className="min-w-0">
                    <span className="block text-[14px] truncate">
                      {m.contact_name || m.contact_address}
                    </span>
                    {reason && (
                      <span
                        className="block text-[12px] mt-[2px] text-destructive leading-snug"
                        title={reason.hint && t(reason.hint)}
                      >
                        {reason.code && (
                          <span
                            dir="ltr"
                            className="inline-block font-mono opacity-75"
                          >
                            {reason.code}
                          </span>
                        )}{" "}
                        {t(reason.title)}
                      </span>
                    )}
                  </span>
                  <span className="flex shrink-0 items-center gap-[10px] text-[12px] text-muted-foreground">
                    {at && (
                      <span className="tabular-nums">
                        {formatEventTime(at, schedule, currentLanguage)}
                      </span>
                    )}
                    <span>{messageKindLabel(kind, t, m.service)}</span>
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <ConfirmModal
        open={confirming}
        title={t("Cancel this batch?")}
        confirmLabel={t("Cancel batch")}
        loading={cancelBatch.isPending}
        onConfirm={confirmCancel}
        onCancel={() => setConfirming(false)}
        body={
          <>
            <p className="text-[15px] text-foreground">
              {t("This will cancel the still-pending messages in this batch.")}
            </p>
            <p className="text-[13px] text-muted-foreground mt-2">
              {t("This action cannot be undone.")}
            </p>
          </>
        }
      />
    </SidePanel>
  );
}
