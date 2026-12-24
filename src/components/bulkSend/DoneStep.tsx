import {
  AlertTriangle,
  Check,
  Megaphone,
  MessageSquare,
  RotateCcw,
} from "lucide-react";

import HeaderButton from "@/components/HeaderButton";
import { Btn } from "@/components/leads/LeadBits";
import SectionBody from "@/components/SectionBody";
import StatTile from "@/components/StatTile";
import { useTranslation } from "@/hooks/useTranslation";

import ActionRow from "./ActionRow";
import WizardHeader, { type WizardPlace } from "./WizardHeader";

/** Step 6 - result screen: success, or the failure that actually happened. */
export default function DoneStep({
  place,
  progress,
  total,
  scheduled = 0,
  error = null,
  onReset,
  onRetry,
  onClose,
  onOpenBroadcasts,
}: {
  place: WizardPlace;
  progress: { sent: number; failed: number };
  total: number;
  /** Messages queued for later days (split sends). */
  scheduled?: number;
  /** Why the send failed. The broadcast is one transaction, so when this is set
   *  nothing was written and nothing was sent. */
  error?: string | null;
  onReset: () => void;
  /** Back to review so the user can send again - safe because a failed send is
   *  all-or-nothing, so there is never a partial broadcast to duplicate. */
  onRetry?: () => void;
  onClose: () => void;
  onOpenBroadcasts: () => void;
}) {
  const { translate: t } = useTranslation();
  const isAllScheduled = scheduled > 0 && progress.sent === 0;

  // A failed broadcast used to render the green success screen reading
  // "0 mensajes enviados", with the real error only in the console - the user
  // was told it failed but not why, and could not tell it apart from a send
  // that genuinely reached nobody.
  if (error) {
    return (
      <>
        <WizardHeader
          {...place}
          action={
            <>
              <Btn onClick={onClose}>{t("Close")}</Btn>
              <HeaderButton label={t("Retry")} onClick={onRetry ?? onReset} />
            </>
          }
        />
        <SectionBody>
          <div className="flex flex-col items-center mb-[20px]">
            <div
              className="rounded-full flex items-center justify-center"
              style={{
                width: 72,
                height: 72,
                background: "oklch(from var(--destructive) l c h / 0.12)",
              }}
            >
              <AlertTriangle
                className="w-[32px] h-[32px]"
                strokeWidth={2.5}
                style={{ color: "var(--destructive)" }}
              />
            </div>
            <div className="text-[18px] mt-[16px]">
              {t("No messages were sent")}
            </div>
            <div
              className="text-[13px] mt-[4px] text-center text-muted-foreground"
              style={{ maxWidth: 320 }}
            >
              {t(
                "The send is cancelled entirely if it fails, so you can retry without duplicating messages.",
              )}
            </div>
          </div>

          <div
            className="rounded-[12px] p-[14px] mb-[16px]"
            style={{
              background: "oklch(from var(--destructive) l c h / 0.06)",
              border: "1px solid oklch(from var(--destructive) l c h / 0.25)",
            }}
          >
            <div className="text-[12px] mb-[6px] text-muted-foreground">
              {t("Error details")}
            </div>
            <div className="text-[13px] break-words">{error}</div>
          </div>

          <div className="grid grid-cols-2 gap-[8px]">
            <StatTile
              label={t("Recipients")}
              value={total}
              color="var(--foreground)"
            />
            <StatTile label={t("Sent")} value={0} color="var(--destructive)" />
          </div>
        </SectionBody>
      </>
    );
  }

  return (
    <>
      <WizardHeader
        {...place}
        action={
          <>
            <Btn onClick={onReset}>{t("Another send")}</Btn>
            <HeaderButton label={t("Done")} onClick={onClose} />
          </>
        }
      />
      <SectionBody>
        <div className="flex flex-col items-center mb-[20px]">
          <div
            className="rounded-full flex items-center justify-center"
            style={{
              width: 72,
              height: 72,
              background: "oklch(from var(--success) l c h / 0.12)",
            }}
          >
            <Check
              className="w-[32px] h-[32px]"
              strokeWidth={2.5}
              style={{ color: "oklch(from var(--success) calc(l - 0.1) c h)" }}
            />
          </div>
          <div className="text-[18px] mt-[16px]">
            {isAllScheduled
              ? `${scheduled} ${t("messages scheduled")}`
              : `${progress.sent} ${t("messages sent")}`}
          </div>
          <div className="text-[13px] mt-[4px] text-muted-foreground">
            {isAllScheduled
              ? t("They will go out at the time you chose")
              : t("Track deliveries in the created conversations")}
          </div>
          {scheduled > 0 && !isAllScheduled && (
            <div
              className="text-[12px] mt-[10px] rounded-full px-[14px] py-[6px]"
              style={{
                color: "var(--primary)",
                background: "oklch(from var(--primary) l c h / 0.08)",
              }}
            >
              {scheduled} {t("scheduled for the coming days")}
            </div>
          )}
        </div>

        <div className="grid grid-cols-3 gap-[8px] mb-[16px]">
          <StatTile
            label={isAllScheduled ? t("Scheduled messages") : t("Sent")}
            value={isAllScheduled ? scheduled : progress.sent}
            color="var(--foreground)"
          />
          <StatTile
            label={t("Total")}
            value={total}
            color="oklch(from var(--success) calc(l - 0.1) c h)"
          />
          <StatTile
            label={t("Failed")}
            value={progress.failed}
            color="var(--destructive)"
          />
        </div>

        <div
          className="rounded-[12px] p-[14px]"
          style={{
            background: "var(--background)",
            border: "1px solid var(--border)",
          }}
        >
          <div className="text-[14px] mb-[10px] font-medium">
            {t("Next steps")}
          </div>
          {isAllScheduled ? (
            <ActionRow
              icon={<Megaphone className="w-[14px] h-[14px] text-primary" />}
              title={t("Open Broadcasts")}
              subtitle={t("See, pause or cancel the scheduled broadcast")}
              onClick={onOpenBroadcasts}
            />
          ) : (
            <ActionRow
              icon={
                <MessageSquare className="w-[14px] h-[14px] text-primary" />
              }
              title={t("Open created conversations")}
              subtitle={`${progress.sent} ${t("new conversations in the list")}`}
              onClick={onClose}
            />
          )}
          <ActionRow
            icon={<RotateCcw className="w-[14px] h-[14px] text-primary" />}
            title={t("Retry with failed")}
            subtitle={`${progress.failed} ${t("recipients")}`}
            disabled={progress.failed === 0}
          />
        </div>
      </SectionBody>
    </>
  );
}
