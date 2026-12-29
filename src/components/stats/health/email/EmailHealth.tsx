import { useMemo, useState } from "react";
import { MailWarning } from "lucide-react";
import { useTranslation } from "@/hooks/useTranslation";
import { useIntegrations } from "@/hooks/useIntegrations";
import { usePageRefresh } from "@/hooks/usePageRefresh";
import { queryKeys } from "@/queries/queryKeys";
import useBoundStore from "@/stores/useBoundStore";
import {
  useEmailDailyMetrics,
  useEmailHealthEvents,
  useEmailHealthSnapshots,
} from "@/queries/useEmailHealth";
import EventsTimeline from "../EventsTimeline";
import HealthIssues from "../HealthIssues";
import HealthPage, {
  HealthLoading,
  NothingConnected,
  NotYetChecked,
} from "../HealthPage";
import EmailAccountFacts from "./EmailAccountFacts";
import EmailHero from "./EmailHero";
import EmailRateTiles from "./EmailRateTiles";
import EmailVolumeChart from "./EmailVolumeChart";
import SuppressionSummary from "./SuppressionSummary";
import {
  buildEmailHealthIssues,
  coalesceEmailHealth,
  deriveEmailRisk,
} from "./emailHealthState";
import {
  aggregateEmail,
  filterByAddress,
  splitEmailWindows,
} from "./emailMetrics";

/**
 * Per-domain email deliverability.
 *
 * The counterpart of AccountHealth, answering the two questions that had no
 * answer anywhere in this product: is anyone reporting our email as spam, and
 * are we mailing addresses that do not exist. Both signals were already being
 * captured - by email-webhook, from SNS - and then read by nothing.
 */
export default function EmailHealth() {
  const { translate: t } = useTranslation();
  const orgId = useBoundStore((state) => state.ui.activeOrgId);
  const [range, setRange] = useState<number>(30);
  const [selected, setSelected] = useState<string | null>(null);

  const { allRows, isLoading: addressesLoading } = useIntegrations();
  const domains = allRows.email;

  const address = selected ?? domains[0]?.address ?? null;

  // Twice the displayed window, so the previous-period deltas come out of the
  // same request rather than a second round trip.
  const { data: metricRows, isLoading: metricsLoading } = useEmailDailyMetrics(
    range * 2,
  );
  const { data: snapshots, isLoading: snapshotsLoading } =
    useEmailHealthSnapshots(address);
  const { data: events } = useEmailHealthEvents(address);

  const refresh = usePageRefresh([
    queryKeys.emailHealth.all(orgId),
    [orgId, "contacts_addresses", "suppressed"],
  ]);

  const { current, currentAgg, previousAgg } = useMemo(() => {
    const rows = filterByAddress(metricRows ?? [], address);
    const windows = splitEmailWindows(rows, range);

    return {
      current: windows.current,
      currentAgg: aggregateEmail(windows.current),
      previousAgg: aggregateEmail(windows.previous),
    };
  }, [metricRows, address, range]);

  const state = useMemo(
    () => coalesceEmailHealth(snapshots ?? []),
    [snapshots],
  );

  const issues = useMemo(
    () => buildEmailHealthIssues(state, current, t),
    [state, current, t],
  );

  const risk = deriveEmailRisk(state, issues);

  if (addressesLoading) return <HealthLoading />;

  if (!domains.length) {
    return (
      <NothingConnected
        icon={MailWarning}
        title={t("No sending domain connected")}
        body={t(
          "Connect a domain to start sending email and monitoring its bounce rate, spam complaints and blocked addresses.",
        )}
      />
    );
  }

  const isLoading = snapshotsLoading || metricsLoading;
  // Only the hero and the SES facts need a snapshot. Everything else is
  // computed from `messages`, so it is just as useful before the poller has
  // ever run - blocking the whole page on a snapshot would hide the data most
  // likely to explain why sending is going wrong.
  const hasNeverBeenChecked = !snapshotsLoading && !snapshots?.length;

  return (
    <HealthPage
      address={address}
      addresses={domains.map((domain) => domain.address)}
      onAddressChange={setSelected}
      days={range}
      onDaysChange={setRange}
      refresh={refresh}
      lastCheckedAt={state?.lastCheckedAt}
      isLoading={isLoading}
    >
      {hasNeverBeenChecked ? (
        <NotYetChecked
          icon={MailWarning}
          title={t("No health check has run for this domain yet")}
          body={t(
            "The health check runs every 4 hours. Amazon SES's own verdict on your sending appears here once it has run. The figures below are measured from your own messages and are already up to date.",
          )}
        />
      ) : (
        <EmailHero
          state={state}
          risk={risk}
          issues={issues}
          current={currentAgg}
        />
      )}

      <div className="grid gap-[16px] items-start grid-cols-1">
        <aside className="flex flex-col gap-[16px] order-2 @3xl:order-1">
          {!hasNeverBeenChecked && <EmailAccountFacts state={state} />}
          <SuppressionSummary />
          <EventsTimeline events={events ?? []} />
        </aside>
        <div className="flex flex-col gap-[16px] min-w-0 order-1 @3xl:order-2">
          <HealthIssues
            issues={issues}
            emptyBody={t(
              "No deliverability problems reported by Amazon SES, and your bounce and spam-complaint rates are within the safe range.",
            )}
          />
          <EmailRateTiles
            current={currentAgg}
            previous={previousAgg.sent > 0 ? previousAgg : null}
          />
          <EmailVolumeChart days={current} />
        </div>
      </div>
    </HealthPage>
  );
}
