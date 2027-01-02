import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { CalendarClock, Headphones, Mail, Megaphone, Plus } from "lucide-react";
import AgentCallBatchDetail from "@/components/agentCalls/AgentCallBatchDetail";
import type { ContactColumn } from "@/components/contacts/ContactList";
import HideIfNotPermitted from "@/components/HideIfNotPermitted";
import ListPage, { RowIcon } from "@/components/ListPage";
import Empty from "@/components/people/Empty";
import StatusBadge from "@/components/StatusBadge";
import Tabs, { Tab } from "@/components/Tabs";
import { useIsMobile } from "@/hooks/useIsMobile";
import { useTranslation } from "@/hooks/useTranslation";
import {
  useAgentCallBatches,
  useAgentCallSettings,
  useVoiceAgent,
} from "@/queries/useAgentCalls";
import {
  type BroadcastBatchRow,
  useBroadcastBatches,
} from "@/queries/useBroadcasts";
import {
  agentCallBatchId,
  agentCallBatchKey,
  agentCallBatchLook,
  agentCallCounts,
} from "@/utils/agentCalls";
import { fill } from "@/utils/fill";
import { placeIn } from "@/utils/panelPlace";
import BroadcastBatchDetail from "./BroadcastBatchDetail";
import { decodeBatchKey, encodeBatchKey } from "./batchKey";
import {
  type BatchStatus,
  batchStatus,
  batchStatusLabel,
  batchStatusTone,
  isUpcomingBatch,
} from "./batchStatus";
import {
  batchActivityValue,
  batchSortValue,
  formatBatchDay,
  formatBatchTime,
} from "./formatScheduledDate";

export type BroadcastsTab = "upcoming" | "history";

function statusOf(batch: BroadcastBatchRow) {
  return batchStatus({
    scheduled_date: batch.scheduled_date,
    scheduled_at: batch.scheduled_at,
    recipient_count: batch.recipient_count ?? 0,
    pending_count: batch.pending_count ?? 0,
    paused_count: batch.paused_count ?? 0,
    failed_count: batch.failed_count ?? 0,
    cancelled_count: batch.cancelled_count ?? 0,
  });
}

/** Every batch the business sent or is about to: a send split over five days is
 *  five rows. Each round of the voice agent's calls is one more. */
export default function BroadcastsPage({
  tab,
  batchKey,
  onTab,
  onOpen,
}: {
  /** Absent until one is picked, and then the page chooses. */
  tab?: BroadcastsTab;
  batchKey?: string;
  onTab: (tab: BroadcastsTab) => void;
  onOpen: (batchKey: string | null) => void;
}) {
  const { translate: t, currentLanguage } = useTranslation();
  const navigate = useNavigate();
  const isMobile = useIsMobile();
  const { data: batches, isLoading, error } = useBroadcastBatches();
  const voiceAgent = useVoiceAgent();
  const { data: callBatches } = useAgentCallBatches();
  const callSettings = useAgentCallSettings();
  const [search, setSearch] = useState("");

  const when = (batch: {
    scheduled_at: string | null;
    scheduled_date: string;
  }) =>
    [formatBatchDay(batch, t, currentLanguage), formatBatchTime(batch)]
      .filter(Boolean)
      .join(" ");

  function resultOf(batch: BroadcastBatchRow, status: BatchStatus) {
    const sent = batch.sent_count ?? 0;
    if (isUpcomingBatch(status)) {
      const left = `${batch.pending_count ?? 0} ${t("pending")}`;
      return sent > 0 ? `${sent} ${t("sent")} · ${left}` : left;
    }
    if (status === "cancelled") return t("not sent");
    const share = sent
      ? Math.round(((batch.delivered_count ?? 0) / sent) * 100)
      : 0;
    return `${sent} ${t("sent")} · ${share}% ${t("delivered")}`;
  }

  const messageRows = (batches ?? [])
    .filter((b) => b.created_at && b.scheduled_date)
    .map((batch) => {
      const status = statusOf(batch);
      const total = batch.batches_total ?? 1;
      return {
        key: encodeBatchKey(batch.created_at, batch.scheduled_date),
        name: batch.template_name ?? t("Broadcast"),
        icon: batch.service === "email" ? Mail : Megaphone,
        kind: batch.service === "email" ? t("Email") : t("WhatsApp"),
        part:
          total > 1 && `${t("Batch")} ${(batch.batch_index ?? 0) + 1}/${total}`,
        statusLabel: batchStatusLabel(status, t),
        statusTone: batchStatusTone(status),
        isUpcoming: isUpcomingBatch(status),
        when: when(batch),
        recipients: batch.recipient_count ?? 0,
        result: resultOf(batch, status),
        sortAt: batchSortValue(batch),
        activityAt: batchActivityValue(batch),
      };
    });
  const callRows = (callBatches ?? []).map((batch) => {
    const counts = agentCallCounts(batch.calls);
    const look = agentCallBatchLook(batch, callSettings?.is_calling_time);
    return {
      key: agentCallBatchKey(batch.id),
      name: fill(t, "Calls by {name}", { name: voiceAgent?.name ?? "" }),
      icon: Headphones,
      kind: t("Calls"),
      part: false as const,
      statusLabel: t(look.label),
      statusTone: look.tone,
      isUpcoming: !batch.finished_at,
      when: when({
        scheduled_at: batch.created_at,
        scheduled_date: batch.created_at,
      }),
      recipients: counts.total,
      result: batch.finished_at
        ? fill(t, "{n} callbacks set", { n: counts.booked })
        : fill(t, "{n} of {m} finished", {
            n: counts.finished,
            m: counts.total,
          }),
      sortAt: Date.parse(batch.created_at),
      activityAt: Date.parse(batch.finished_at ?? batch.created_at),
    };
  });

  const all = [...messageRows, ...callRows];
  const found = all.filter((r) =>
    r.name.toLowerCase().includes(search.trim().toLowerCase()),
  );
  // Upcoming answers "what goes out next", history "what happened last": a
  // batch cancelled today belongs at the top whenever it was meant to go out.
  const upcoming = found
    .filter((r) => r.isUpcoming)
    .sort((a, b) => a.sortAt - b.sortAt);
  const history = found
    .filter((r) => !r.isUpcoming)
    .sort((a, b) => b.activityAt - a.activityAt);

  const open = all.find((r) => r.key === batchKey);
  const hasUpcoming = all.some((r) => r.isUpcoming) || all.length === 0;
  const activeTab =
    tab ?? ((open ? open.isUpcoming : hasUpcoming) ? "upcoming" : "history");
  const shown = activeTab === "upcoming" ? upcoming : history;
  const byKey = new Map(shown.map((r) => [r.key, r]));

  const column = (
    id: string,
    label: string,
    look: Partial<ContactColumn>,
    cell: (row: (typeof all)[number]) => React.ReactNode,
  ): ContactColumn => ({
    id,
    label,
    ...look,
    render: (key) => {
      const row = byKey.get(key);
      return row ? cell(row) : null;
    },
  });
  const status = column("status", t("Status"), { width: 130 }, (r) => (
    <StatusBadge label={r.statusLabel} tone={r.statusTone} />
  ));
  const muted = "text-[14px] text-muted-foreground truncate";
  const columns = isMobile
    ? [status]
    : [
        status,
        column(
          "when",
          t("When"),
          { width: 180, hideBelow: 560, className: muted },
          (r) => r.when,
        ),
        column(
          "recipients",
          t("Recipients"),
          { width: 100, hideBelow: 700, className: muted },
          (r) => r.recipients.toLocaleString(),
        ),
        column(
          "result",
          t("Result"),
          { width: 200, hideBelow: 860, className: muted },
          (r) => r.result,
        ),
      ];

  const newBroadcast = () =>
    void navigate({
      to: "/conversations/bulk-send",
      state: { goesBack: true },
    });
  const newButton = (
    <HideIfNotPermitted surface="broadcasts.create">
      <button
        type="button"
        className="btn-gradient header-action"
        title={t("New broadcast")}
        onClick={newBroadcast}
      >
        <Plus className="w-[17px] h-[17px]" />
        <span className="@max-[360px]:sr-only">{t("New broadcast")}</span>
      </button>
    </HideIfNotPermitted>
  );
  const callBatchId = batchKey ? agentCallBatchId(batchKey) : null;
  const openKey = batchKey && !callBatchId ? decodeBatchKey(batchKey) : null;
  const panelProps = {
    place: placeIn([...byKey.keys()], batchKey),
    onGo: onOpen,
    onClose: () => onOpen(null),
  };

  return (
    <ListPage
      tableId="broadcasts"
      title={t("Broadcasts")}
      search={search}
      onSearch={setSearch}
      searchLabel={t("Search broadcasts")}
      action={newButton}
      tabs={
        <Tabs label={t("Broadcasts")}>
          <Tab
            active={activeTab === "upcoming"}
            count={upcoming.length}
            onClick={() => onTab("upcoming")}
          >
            {t("Upcoming")}
          </Tab>
          <Tab
            active={activeTab === "history"}
            count={history.length}
            onClick={() => onTab("history")}
          >
            {t("History")}
          </Tab>
        </Tabs>
      }
      isLoading={isLoading}
      error={error}
      rows={shown.map((row) => ({
        kind: "item",
        key: row.key,
        name: row.name,
        aside: <RowIcon icon={row.icon} />,
        subtitle: [isMobile ? row.when : row.kind, row.part]
          .filter(Boolean)
          .join(" · "),
      }))}
      columns={columns}
      nameLabel={t("Broadcast")}
      scrollResetKey={`${activeTab} ${search}`}
      activeKey={batchKey}
      onOpen={onOpen}
      empty={
        <Empty
          icon={<CalendarClock className="w-[24px] h-[24px]" />}
          title={
            activeTab === "upcoming"
              ? t("No scheduled broadcasts")
              : t("No past broadcasts")
          }
          body={
            activeTab === "upcoming"
              ? t(
                  "Every broadcast you schedule shows up here - you can pause or cancel it up until it goes out.",
                )
              : t(
                  "Broadcasts that finished or were cancelled show up here with their delivery stats.",
                )
          }
        >
          {newButton}
        </Empty>
      }
      panel={
        callBatchId ? (
          <AgentCallBatchDetail
            key={batchKey}
            batchId={callBatchId}
            {...panelProps}
          />
        ) : (
          openKey && (
            <BroadcastBatchDetail
              key={batchKey}
              createdAt={openKey.createdAt}
              scheduledDate={openKey.scheduledDate}
              {...panelProps}
            />
          )
        )
      }
    />
  );
}
