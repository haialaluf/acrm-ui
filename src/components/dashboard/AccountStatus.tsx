import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import Chip from "@/components/Chip";
import Ltr from "@/components/Ltr";
import ServiceBadge from "@/components/ServiceBadge";
import {
  buildEmailHealthIssues,
  coalesceEmailHealth,
  deriveEmailRisk,
  RULE_WINDOW_DAYS as EMAIL_RULE_DAYS,
} from "@/components/stats/health/email/emailHealthState";
import {
  fillEmailDays,
  filterByAddress as filterEmailByAddress,
} from "@/components/stats/health/email/emailMetrics";
import {
  buildHealthIssues,
  coalesceHealth,
  deriveRisk,
  RISK_LABELS,
  RISK_TONES,
  RULE_WINDOW_DAYS,
  type RiskLevel,
} from "@/components/stats/health/healthState";
import { fillDays, filterByAddress } from "@/components/stats/health/metrics";
import { useIntegrations } from "@/hooks/useIntegrations";
import { useTranslation } from "@/hooks/useTranslation";
import {
  useEmailDailyMetrics,
  useEmailHealthSnapshots,
} from "@/queries/useEmailHealth";
import {
  useHealthSnapshots,
  useMessageTemplatesMirror,
  useWhatsAppDailyMetrics,
} from "@/queries/useWhatsAppHealth";

function Account({
  service,
  name,
  detail,
  children,
}: {
  service: string;
  name: string;
  detail?: string | null;
  children: ReactNode;
}) {
  return (
    <li className="flex items-center gap-[12px] py-[10px] first:pt-0 last:pb-0 not-first:border-t border-border">
      <span className="relative shrink-0 w-[22px] h-[22px]">
        <ServiceBadge service={service} size={18} />
      </span>
      <div className="min-w-0 grow flex flex-wrap items-center gap-x-[12px] gap-y-[6px]">
        <span className="min-w-0 grow basis-[110px]">
          <span className="block text-[14px] wrap-anywhere">
            <Ltr>{name}</Ltr>
          </span>
          {detail && (
            <span className="block text-[12px] leading-[17px] text-muted-foreground">
              {detail}
            </span>
          )}
        </span>
        {children}
      </div>
    </li>
  );
}

function Verdict({
  to,
  risk,
}: {
  to: "/stats/health" | "/stats/email";
  risk: RiskLevel | null;
}) {
  const { translate: t } = useTranslation();
  return (
    <Link to={to} className="shrink-0 rounded-full">
      <Chip tone={risk ? RISK_TONES[risk] : "neutral"} dot={!!risk}>
        {risk ? t(RISK_LABELS[risk]) : t("Not checked yet")}
      </Chip>
    </Link>
  );
}

/** The same rules as the monitoring page, which look at the last week. */
function WhatsAppAccount({ address }: { address: string }) {
  const { translate: t } = useTranslation();
  const snapshots = useHealthSnapshots(address);
  const metrics = useWhatsAppDailyMetrics(RULE_WINDOW_DAYS);
  const templates = useMessageTemplatesMirror(address);
  if (snapshots.isLoading || metrics.isLoading || templates.isLoading) {
    return <Account service="whatsapp" name={address} children={null} />;
  }

  const state = coalesceHealth(snapshots.data ?? []);
  const days = fillDays(
    filterByAddress(metrics.data ?? [], address),
    RULE_WINDOW_DAYS,
  );
  const issues = buildHealthIssues(state, days, templates.data ?? [], t);

  return (
    <Account service="whatsapp" name={address} detail={issues[0]?.title}>
      <Verdict to="/stats/health" risk={state && deriveRisk(state, issues)} />
    </Account>
  );
}

function EmailAccount({ address }: { address: string }) {
  const { translate: t } = useTranslation();
  const snapshots = useEmailHealthSnapshots(address);
  const metrics = useEmailDailyMetrics(EMAIL_RULE_DAYS);
  if (snapshots.isLoading || metrics.isLoading) {
    return <Account service="email" name={address} children={null} />;
  }

  const state = coalesceEmailHealth(snapshots.data ?? []);
  const days = fillEmailDays(
    filterEmailByAddress(metrics.data ?? [], address),
    EMAIL_RULE_DAYS,
  );
  const issues = buildEmailHealthIssues(state, days, t);

  return (
    <Account service="email" name={address} detail={issues[0]?.title}>
      <Verdict
        to="/stats/email"
        risk={state && deriveEmailRisk(state, issues)}
      />
    </Account>
  );
}

export default function AccountStatus() {
  const { translate: t } = useTranslation();
  const { allRows } = useIntegrations();
  const { whatsapp, email, instagram, facebook } = allRows;

  if (![whatsapp, email, instagram, facebook].some((rows) => rows.length)) {
    return (
      <p className="m-0 text-[13px] text-muted-foreground">
        {t("No channel is connected")}
      </p>
    );
  }

  const connected = (service: string, rows: typeof instagram) =>
    rows.map(({ address, extra }) => {
      const { name, username } = (extra ?? {}) as Record<string, string>;
      return (
        <Account
          key={address}
          service={service}
          name={username ?? name ?? address}
        >
          <Chip tone="success" dot>
            {t("Connected")}
          </Chip>
        </Account>
      );
    });

  return (
    <ul className="m-0 p-0 list-none">
      {whatsapp.map(({ address }) => (
        <WhatsAppAccount key={address} address={address} />
      ))}
      {email.map(({ address }) => (
        <EmailAccount key={address} address={address} />
      ))}
      {connected("instagram", instagram)}
      {connected("facebook_messenger", facebook)}
    </ul>
  );
}
