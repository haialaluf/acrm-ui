import { useTranslation } from "@/hooks/useTranslation";
import { Card, CardHead, Fact } from "@/components/Card";
import Chip from "@/components/Chip";
import Ltr from "@/components/Ltr";
import type { EmailHealthState } from "./emailHealthState";
import {
  SENDING_STATUS_LABEL,
  toneForReputation,
  toneForSendingStatus,
} from "./emailHealthState";

const REPUTATION_LABEL: Record<string, string> = {
  none: "No findings",
  low: "Minor warning",
  high: "Serious warning",
};

/**
 * What Amazon SES currently holds on this organization's tenant.
 *
 * Every value here comes from SES rather than from our own tables, which is the
 * point: our copy of the data says what we sent, and this says what the
 * provider concluded about it.
 */
export default function EmailAccountFacts({
  state,
}: {
  state: EmailHealthState | null;
}) {
  const { translate: t } = useTranslation();

  if (!state) return null;

  return (
    <Card>
      <CardHead title={t("Amazon SES status")} />
      <dl className="grid grid-cols-2 @2xl:grid-cols-4 gap-[16px] m-0">
        <Fact label={t("Sending")}>
          <Chip tone={toneForSendingStatus(state.sendingStatus)} dot>
            {t(
              SENDING_STATUS_LABEL[state.sendingStatus ?? ""] ??
                state.sendingStatus ??
                "Unknown",
            )}
          </Chip>
        </Fact>
        <Fact label={t("Reputation")}>
          <Chip tone={toneForReputation(state.reputationStatus)} dot>
            {t(
              REPUTATION_LABEL[state.reputationStatus ?? ""] ??
                state.reputationStatus ??
                "Unknown",
            )}
          </Chip>
        </Fact>
        {state.suppressedCount != null && (
          <Fact label={t("Blocked addresses")}>
            <span className="tabular-nums">
              {state.suppressedCount.toLocaleString()}
            </span>
          </Fact>
        )}
        {state.tenantName && (
          <Fact label={t("Sender ID")}>
            {/* An AWS identifier - must not be bidi-reordered in RTL. */}
            <Ltr className="text-[13px] font-mono text-muted-foreground">
              {state.tenantName}
            </Ltr>
          </Fact>
        )}
      </dl>
    </Card>
  );
}
