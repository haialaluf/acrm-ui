import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { CalendarClock, Mail, Megaphone, Plus } from "lucide-react";
import type { ContactColumn } from "@/components/contacts/ContactList";
import HideIfNotPermitted from "@/components/HideIfNotPermitted";
import ListPage, { RowIcon } from "@/components/ListPage";
import Empty from "@/components/people/Empty";
import StatusBadge from "@/components/StatusBadge";
import Tabs, { Tab } from "@/components/Tabs";
import { useIsMobile } from "@/hooks/useIsMobile";
import { useTranslation } from "@/hooks/useTranslation";
import {
  type BroadcastBatchRow,
  useBroadcastBatches,
} from "@/queries/useBroadcasts";
import { placeIn } from "@/utils/panelPlace";
import BroadcastBatchDetail from "./BroadcastBatchDetail";
import { decodeBatchKey, encodeBatchKey } from "./batchKey";
import {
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
 *  five rows. */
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
  const [search, setSearch] = useState("");

  const all = (batches ?? [])
    .filter((b) => b.created_at && b.scheduled_date)
    .map((batch) => {
      const status = statusOf(batch);
      return {
        batch,
        key: encodeBatchKey(batch.created_at, batch.scheduled_date),
        name: batch.template_name ?? t("Broadcast"),
        status,
        isUpcoming: isUpcomingBatch(status),
      };
    });
  const found = all.filter((r) =>
    r.name.toLowerCase().includes(search.trim().toLowerCase()),
  );
  // Upcoming answers "what goes out next", history "what happened last": a
  // batch cancelled today belongs at the top whenever it was meant to go out.
  const upcoming = found
    .filter((r) => r.isUpcoming)
    .sort((a, b) => batchSortValue(a.batch) - batchSortValue(b.batch));
  const history = found
    .filter((r) => !r.isUpcoming)
    .sort((a, b) => batchActivityValue(b.batch) - batchActivityValue(a.batch));

  const open = all.find((r) => r.key === batchKey);
  const hasUpcoming = all.some((r) => r.isUpcoming) || all.length === 0;
  const activeTab =
    tab ?? ((open ? open.isUpcoming : hasUpcoming) ? "upcoming" : "history");
  const shown = activeTab === "upcoming" ? upcoming : history;
  const byKey = new Map(shown.map((r) => [r.key, r]));

  const when = (batch: BroadcastBatchRow) =>
    [formatBatchDay(batch, t, currentLanguage), formatBatchTime(batch)]
      .filter(Boolean)
      .join(" ");

  const column = (
    id: string,
    label: string,
    className: string,
    cell: (row: (typeof all)[number]) => React.ReactNode,
  ): ContactColumn => ({
    id,
    label,
    className,
    render: (key) => {
      const row = byKey.get(key);
      return row ? cell(row) : null;
    },
  });
  const status = column(
    "status",
    t("Status"),
    isMobile ? "shrink-0" : "w-[120px] shrink-0",
    (r) => (
      <StatusBadge
        label={batchStatusLabel(r.status, t)}
        tone={batchStatusTone(r.status)}
      />
    ),
  );
  const muted = "text-[14px] text-muted-foreground truncate";
  const columns = isMobile
    ? [status]
    : [
        status,
        column(
          "when",
          t("When"),
          `w-[170px] shrink-0 @max-[560px]:hidden ${muted}`,
          (r) => when(r.batch),
        ),
        column(
          "recipients",
          t("Recipients"),
          `w-[90px] shrink-0 @max-[700px]:hidden ${muted}`,
          (r) => (r.batch.recipient_count ?? 0).toLocaleString(),
        ),
        column(
          "result",
          t("Result"),
          `w-[190px] shrink-0 @max-[860px]:hidden ${muted}`,
          ({ batch, isUpcoming, status: at }) => {
            const sent = batch.sent_count ?? 0;
            if (isUpcoming) {
              const left = `${batch.pending_count ?? 0} ${t("pending")}`;
              return sent > 0 ? `${sent} ${t("sent")} · ${left}` : left;
            }
            if (at === "cancelled") return t("not sent");
            const share = sent
              ? Math.round(((batch.delivered_count ?? 0) / sent) * 100)
              : 0;
            return `${sent} ${t("sent")} · ${share}% ${t("delivered")}`;
          },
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
  const openKey = batchKey ? decodeBatchKey(batchKey) : null;

  return (
    <ListPage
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
      rows={shown.map(({ batch, key, name }) => {
        const total = batch.batches_total ?? 1;
        return {
          kind: "item",
          key,
          name,
          aside: (
            <RowIcon icon={batch.service === "email" ? Mail : Megaphone} />
          ),
          subtitle: [
            isMobile
              ? when(batch)
              : batch.service === "email"
                ? t("Email")
                : t("WhatsApp"),
            total > 1 &&
              `${t("Batch")} ${(batch.batch_index ?? 0) + 1}/${total}`,
          ]
            .filter(Boolean)
            .join(" · "),
        };
      })}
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
        openKey && (
          <BroadcastBatchDetail
            key={batchKey}
            createdAt={openKey.createdAt}
            scheduledDate={openKey.scheduledDate}
            place={placeIn([...byKey.keys()], batchKey)}
            onGo={onOpen}
            onClose={() => onOpen(null)}
          />
        )
      }
    />
  );
}
