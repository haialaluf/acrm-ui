import { useTranslation } from "@/hooks/useTranslation";
import {
  formatTier,
  humanizeEnum,
  toneFor,
  type AccountHealthState,
} from "./healthState";
import { Card, CardHead, Fact } from "@/components/Card";
import Chip from "@/components/Chip";
import Ltr from "@/components/Ltr";
import { TONE } from "@/components/tones";
import { formatNumber } from "@/utils/numbers";

const time = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleTimeString(document.documentElement.lang, {
        hour: "2-digit",
        minute: "2-digit",
      })
    : "-";

const date = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleDateString(document.documentElement.lang, {
        day: "numeric",
        month: "short",
      })
    : "-";

/** The raw account facts behind the hero, for when someone needs the details. */
export default function AccountFacts({
  state,
}: {
  state: AccountHealthState | null;
}) {
  const { translate: t } = useTranslation();

  if (!state) return null;

  const rows: {
    label: string;
    value?: string;
    status?: string | null;
    ltr?: boolean;
  }[] = [
    { label: t("WABA id"), value: state.wabaId ?? "-", ltr: true },
    ...(state.displayName
      ? [{ label: t("Display name"), value: state.displayName }]
      : []),
    { label: t("Name status"), status: state.nameStatus },
    { label: t("Account review"), status: state.accountReviewStatus },
    {
      label: t("Business verification"),
      status: state.businessVerificationStatus,
    },
    {
      label: t("Messaging tier"),
      value: state.messagingLimit
        ? `${state.messagingLimitTier ? `${formatTier(state.messagingLimitTier)} · ` : ""}${formatNumber(state.messagingLimit)}/${t("day")}`
        : formatTier(state.messagingLimitTier),
    },
    {
      label: t("Policy violation"),
      value: state.violationType
        ? `${state.violationType}${state.violationAt ? ` · ${date(state.violationAt)}` : ""}`
        : t("None"),
    },
  ];

  return (
    <Card>
      <CardHead
        title={t("Account")}
        note={
          state.lastCheckedAt
            ? `${t("Checked")} ${time(state.lastCheckedAt)}`
            : undefined
        }
      />
      <dl className="grid grid-cols-2 @2xl:grid-cols-4 gap-x-[16px] gap-y-[20px] m-0">
        {rows.map((row) => (
          <Fact key={row.label} label={row.label}>
            {row.status ? (
              <Chip tone={toneFor(row.status)} dot>
                {t(humanizeEnum(row.status))}
              </Chip>
            ) : row.ltr ? (
              <Ltr className="tabular-nums break-all">{row.value}</Ltr>
            ) : (
              (row.value ?? "-")
            )}
          </Fact>
        ))}
      </dl>

      {state.restrictions.length > 0 && (
        <div
          className={`mt-[16px] rounded-[10px] p-[12px] ${TONE.destructive.tint}`}
        >
          {state.restrictions.map((r) => (
            <div
              key={r.type}
              className="text-[13px] leading-snug text-destructive-strong"
            >
              {r.type}
              {r.expiration
                ? ` · ${t("until")} ${date(r.expiration)}`
                : ` · ${t("no end date")}`}
            </div>
          ))}
        </div>
      )}

      <div className="text-[12px] text-muted-foreground mt-[16px] leading-snug">
        {t(
          "Refreshed when you open this page, every 4 hours, and on every event from Meta.",
        )}
      </div>
    </Card>
  );
}
