import { Card } from "@/components/Card";
import NumberTile from "@/components/charts/NumberTile";
import type { Tone } from "@/components/tones";
import { useTranslation } from "@/hooks/useTranslation";
import { formatNumber, type ValueFormat } from "@/utils/numbers";
import type { DayMetrics, MetricsAggregate } from "./metrics";

const RATE: ValueFormat = { type: "percent", digits: 1 };

type Tile = {
  label: string;
  value: number | null;
  before: number | null;
  format: ValueFormat;
  trend: number[];
  tone: Tone;
  more: "good" | "bad";
  sub: string;
};

/**
 * The four rates that describe send health, each with its own 30/90-day shape
 * and its change against the previous equal-length window. A rate without a
 * direction is not actionable - 62% read could be recovery or collapse.
 */
export default function RateTiles({
  days,
  current,
  previous,
}: {
  days: DayMetrics[];
  current: MetricsAggregate;
  previous: MetricsAggregate | null;
}) {
  const { translate: t } = useTranslation();

  // Messages sent from the WhatsApp Business app. Meta reports no delivery or
  // read status for those, so both receipt-based rates are measured over
  // `receiptEligible` instead and these are called out rather than counted as
  // undelivered. With none of them the two are equal and nothing below changes.
  const appSent = Math.max(0, current.outgoing - current.receiptEligible);
  // Nothing Meta reports on means the rates have no denominator - show that
  // they are unknown rather than rendering a red 0.0% the account cannot act on.
  const measurable = current.receiptEligible > 0;

  const tiles: Tile[] = [
    {
      label: t("Delivered rate"),
      value: measurable ? current.deliveredRate : null,
      before: previous?.deliveredRate ?? null,
      trend: days.map((d) => d.delivered_rate),
      tone: !measurable
        ? "neutral"
        : current.deliveredRate > 0.93
          ? "success"
          : "warning",
      more: "good",
      format: RATE,
      sub: `${formatNumber(current.delivered)} ${t("of")} ${formatNumber(current.receiptEligible)} ${t("sent from the CRM")}`,
    },
    {
      label: t("Read rate"),
      value: measurable ? current.readRate : null,
      before: previous?.readRate ?? null,
      trend: days.map((d) => d.read_rate),
      tone: !measurable
        ? "neutral"
        : current.readRate > 0.5
          ? "success"
          : current.readRate > 0.35
            ? "warning"
            : "destructive",
      more: "good",
      format: RATE,
      sub:
        appSent > 0
          ? `${formatNumber(appSent)} ${t("app-sent messages excluded - Meta reports no receipts for those")}`
          : t("A low read rate feeds quality drops"),
    },
    {
      label: t("Failure rate"),
      value: current.failedRate,
      before: previous?.failedRate ?? null,
      trend: days.map((d) =>
        d.outgoing_count > 0 ? d.failed_count / d.outgoing_count : 0,
      ),
      tone:
        current.failedRate < 0.02
          ? "success"
          : current.failedRate < 0.05
            ? "warning"
            : "destructive",
      more: "bad",
      format: RATE,
      sub: `${formatNumber(current.failed)} ${t("failed messages")}`,
    },
    {
      label: t("Replies per send"),
      value: current.ioRatio,
      before: previous?.ioRatio ?? null,
      trend: days.map((d) => d.inbound_outbound_ratio),
      tone:
        current.ioRatio > 0.25
          ? "success"
          : current.ioRatio > 0.12
            ? "warning"
            : "destructive",
      more: "good",
      format: { type: "count", digits: 2 },
      sub: `${formatNumber(current.incoming)} ${t("messages received")}`,
    },
  ];

  return (
    <div className="grid gap-[12px] grid-cols-2 xl:grid-cols-4">
      {tiles.map(({ before, more, sub, format, ...tile }) => (
        <Card key={tile.label}>
          <NumberTile
            {...tile}
            format={format}
            change={{
              before,
              as: format.type === "percent" ? "points" : "difference",
              more,
            }}
          >
            {sub}
          </NumberTile>
        </Card>
      ))}
    </div>
  );
}
