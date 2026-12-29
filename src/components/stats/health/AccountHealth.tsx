import { useMemo, useState, type ReactNode } from "react";
import { LoaderCircle, ShieldAlert } from "lucide-react";
import { useTranslation } from "@/hooks/useTranslation";
import { useIntegrations } from "@/hooks/useIntegrations";
import { usePageRefresh } from "@/hooks/usePageRefresh";
import { queryKeys } from "@/queries/queryKeys";
import useBoundStore from "@/stores/useBoundStore";
import { useWabaSpend } from "@/queries/useWabaSpend";
import {
  useHealthEvents,
  useHealthSnapshots,
  useLiveHealthCheck,
  useMessageTemplatesMirror,
  useTemplateSends,
  useWhatsAppDailyMetrics,
  type LiveHealthCheck,
} from "@/queries/useWhatsAppHealth";
import {
  buildHealthIssues,
  coalesceHealth,
  deriveRisk,
  withLiveReading,
} from "./healthState";
import { aggregate, filterByAddress, splitWindows } from "./metrics";
import AccountFacts from "./AccountFacts";
import ColdChart from "./ColdChart";
import ErrorBreakdown from "./ErrorBreakdown";
import EventsTimeline from "./EventsTimeline";
import HealthPage, {
  HealthLoading,
  NothingConnected,
  NotYetChecked,
} from "./HealthPage";
import HealthHero from "./HealthHero";
import HealthIssues from "./HealthIssues";
import RateTiles from "./RateTiles";
import TemplatesTable from "./TemplatesTable";
import VolumeChart from "./VolumeChart";
import { TONE } from "@/components/tones";

/** Meta's own quality window is 30 days, so template volume matches it. */
const TEMPLATE_SEND_DAYS = 30;

/**
 * Per-number WhatsApp account health.
 *
 * Reads four independent sources - health snapshots, the daily-metrics RPC, the
 * template mirror and the events log - and answers one question at the top:
 * is this number at risk, and what should be done about it.
 */
export default function AccountHealth() {
  const { translate: t } = useTranslation();
  const orgId = useBoundStore((state) => state.ui.activeOrgId);
  const [range, setRange] = useState<number>(30);
  const [selected, setSelected] = useState<string | null>(null);

  const { allRows, isLoading: addressesLoading } = useIntegrations();
  const whatsappNumbers = allRows.whatsapp;

  const address = selected ?? whatsappNumbers[0]?.address ?? null;

  // Twice the displayed window, so the previous-period deltas come out of the
  // same request rather than a second round trip.
  const { data: metricRows, isLoading: metricsLoading } =
    useWhatsAppDailyMetrics(range * 2);
  const { data: snapshots, isLoading: snapshotsLoading } =
    useHealthSnapshots(address);
  const { data: templates } = useMessageTemplatesMirror(address);
  const { data: events } = useHealthEvents(address);
  const { data: templateSends } = useTemplateSends(TEMPLATE_SEND_DAYS);
  const { data: spend } = useWabaSpend(address ?? undefined, range);
  const live = useLiveHealthCheck(address);

  const refresh = usePageRefresh([
    queryKeys.whatsappHealth.all(orgId),
    [orgId, "organizations_addresses", address, "spend"],
  ]);

  const { current, currentAgg, previousAgg } = useMemo(() => {
    const rows = filterByAddress(metricRows ?? [], address);
    const windows = splitWindows(rows, range);
    return {
      current: windows.current,
      currentAgg: aggregate(windows.current),
      previousAgg: aggregate(windows.previous),
    };
  }, [metricRows, address, range]);

  const state = useMemo(
    () => coalesceHealth(withLiveReading(snapshots ?? [], live.data)),
    [snapshots, live.data],
  );

  const issues = useMemo(
    () => buildHealthIssues(state, current, templates ?? [], t),
    [state, current, templates, t],
  );

  const risk = deriveRisk(state, issues);
  const todayVolume = current.at(-1)?.outgoing_count ?? 0;

  if (addressesLoading) return <HealthLoading />;

  if (!whatsappNumbers.length) {
    return (
      <NothingConnected
        icon={ShieldAlert}
        title={t("No WhatsApp number connected")}
        body={t(
          "Connect a WhatsApp number to start monitoring its quality rating, sending limits and template health.",
        )}
      />
    );
  }

  const isLoading = snapshotsLoading || metricsLoading;
  // Only the hero, the issue list and the account facts need a health snapshot.
  // The charts are computed from `messages`, so they are just as useful before
  // the poller has ever run - blocking the whole page on a snapshot would hide
  // the data most likely to explain why sending is going wrong.
  const hasNeverBeenChecked = !snapshotsLoading && !state;

  return (
    <HealthPage
      address={address}
      addresses={whatsappNumbers.map((number) => number.address)}
      onAddressChange={setSelected}
      days={range}
      onDaysChange={setRange}
      refresh={refresh}
      lastCheckedAt={state?.lastCheckedAt}
      details={
        <>
          {state?.displayName && (
            <>
              <span>·</span>
              <span>{state.displayName}</span>
            </>
          )}
          <LiveCheckStatus
            checking={live.isFetching}
            check={live.data}
            error={live.error}
          />
        </>
      }
      isLoading={isLoading}
    >
      {hasNeverBeenChecked ? (
        live.isFetching ? (
          <NotYetChecked
            icon={ShieldAlert}
            title={t("Checking this number with Meta…")}
            body={t(
              "Quality rating, sending limits and restrictions appear here in a moment. Your sending behaviour below is measured from your own messages and is already up to date.",
            )}
          />
        ) : (
          <NotYetChecked
            icon={ShieldAlert}
            title={t("No health check has run for this number yet")}
            body={t(
              "The health check runs every 4 hours. Quality rating, sending limits and restrictions appear here once it has run. Your sending behaviour below is measured from your own messages and is already up to date.",
            )}
          />
        )
      ) : (
        <HealthHero
          state={state}
          risk={risk}
          issues={issues}
          current={currentAgg}
          todayVolume={todayVolume}
          spend={spend}
          spendDays={range}
        />
      )}

      <div className="grid gap-[16px] items-start grid-cols-1">
        <aside className="flex flex-col gap-[16px] order-2 @3xl:order-1">
          {!hasNeverBeenChecked && <AccountFacts state={state} />}
          <EventsTimeline events={events ?? []} />
        </aside>
        <div className="flex flex-col gap-[16px] min-w-0 order-1 @3xl:order-2">
          {!hasNeverBeenChecked && <HealthIssues issues={issues} />}
          <VolumeChart days={current} />
          <RateTiles
            days={current}
            current={currentAgg}
            previous={previousAgg.outgoing > 0 ? previousAgg : null}
          />
          <ColdChart days={current} />
          <ErrorBreakdown aggregate={currentAgg} />
          <TemplatesTable
            templates={templates ?? []}
            sends={templateSends ?? []}
            sendWindowDays={TEMPLATE_SEND_DAYS}
          />
        </div>
      </div>
    </HealthPage>
  );
}

function LiveCheckStatus({
  checking,
  check,
  error,
}: {
  checking: boolean;
  check: LiveHealthCheck | null | undefined;
  error: Error | null;
}) {
  const { translate: t } = useTranslation();
  const failure =
    error?.message ?? (check?.status === "failed" ? check.error : null);

  let status: ReactNode = null;

  if (checking) {
    status = (
      <span className="inline-flex items-center gap-[6px]">
        <LoaderCircle className="w-[12px] h-[12px] animate-spin" />
        {t("Checking with Meta…")}
      </span>
    );
  } else if (failure) {
    status = (
      <span className={TONE.destructive.text} title={failure}>
        {t("Live check failed")}
      </span>
    );
  } else if (check?.status === "live") {
    status = (
      <span
        className={`inline-flex items-center gap-[6px] ${TONE.success.text}`}
      >
        <span className={`rounded-full w-[6px] h-[6px] ${TONE.success.dot}`} />
        {t("Live from Meta")}
      </span>
    );
  }

  if (!status) return null;

  return (
    <>
      <span>·</span>
      {status}
    </>
  );
}
