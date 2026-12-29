import { Card, CardHead } from "@/components/Card";
import ColumnChart from "@/components/charts/ColumnChart";
import { TONE_VAR } from "@/components/tones";
import { useTranslation } from "@/hooks/useTranslation";
import { formatNumber, formatPercent } from "@/utils/numbers";
import type { DayMetrics } from "./metrics";
import { dayLabel } from "./metrics";

/** `status` accumulates, so a read message is also counted as delivered. Each
 *  part is what remains after the ones above it, and the parts of a day add up
 *  to everything sent. */
const deliveredNotRead = (d: DayMetrics) =>
  Math.max(0, d.delivered_count - d.read_count);
const noReceipt = (d: DayMetrics) =>
  Math.max(0, d.outgoing_count - d.delivered_count - d.failed_count);
/** Sent from the WhatsApp Business app. Meta reports nothing for these, so
 *  they are most of `noReceipt` where the app is used too. */
const appSent = (d: DayMetrics) =>
  Math.max(0, d.outgoing_count - d.receipt_eligible_count);

/**
 * Daily send volume, split by outcome.
 *
 * Stacked rather than three series: the question is "of what I sent that day,
 * how much landed and got read", which is a composition, not a comparison. The
 * cap line and the dot over pinned days are the two things that make a
 * volume chart diagnostic instead of decorative.
 */
export default function VolumeChart({ days }: { days: DayMetrics[] }) {
  const { translate: t } = useTranslation();

  const cap =
    [...days].reverse().find((d) => d.messaging_limit != null)
      ?.messaging_limit ?? null;
  const pinnedDays = days.filter((d) => d.volume_pinned_to_ceiling).length;

  const note = cap
    ? `${t("Cap in force")}: ${formatNumber(cap)}/${t("day")} · ${pinnedDays} ${
        pinnedDays === 1
          ? t("day pinned to the cap")
          : t("days pinned to the cap")
      }`
    : t("No cap reported yet - the health check has not run for this number.");

  return (
    <Card>
      <CardHead title={t("Messages sent per day")} note={note} />
      <ColumnChart
        label={t("Messages sent per day")}
        rows={days}
        series={[
          {
            id: "failed",
            label: t("Failed"),
            value: (d) => d.failed_count,
            color: TONE_VAR.destructive,
          },
          {
            id: "noReceipt",
            label: t("No receipt"),
            value: noReceipt,
            color:
              "color-mix(in oklab, var(--chart-other) 60%, var(--popover))",
          },
          {
            id: "deliveredNotRead",
            label: t("Delivered, not read"),
            value: deliveredNotRead,
            color: "color-mix(in oklab, var(--primary) 35%, var(--popover))",
          },
          {
            id: "read",
            label: t("Read"),
            value: (d) => d.read_count,
            color: TONE_VAR.primary,
          },
        ]}
        format={{ type: "count" }}
        rowLabel={(d) => dayLabel(d.day)}
        rowDetails={(d) => (
          <>
            {formatNumber(d.outgoing_count)} {t("sent")} ·{" "}
            {formatPercent(d.delivered_rate)} {t("delivered")} ·{" "}
            {formatPercent(d.read_rate)} {t("read")}
            {appSent(d) > 0 && (
              <div>
                {formatNumber(appSent(d))} {t("sent from the WhatsApp app")}
              </div>
            )}
          </>
        )}
        reference={
          cap == null
            ? undefined
            : { value: cap, label: t("Cap"), tone: "destructive" }
        }
        marked={{
          isMarked: (d) => d.volume_pinned_to_ceiling,
          label: t("Hit the cap"),
          tone: "destructive",
        }}
        emptyLabel={t("No messages sent in this window")}
      />
    </Card>
  );
}
