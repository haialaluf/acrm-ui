import { useTranslation } from "@/hooks/useTranslation";
import StatTile from "@/components/StatTile";
import SectionBody from "@/components/SectionBody";

import WizardHeader, { type WizardPlace } from "./WizardHeader";

/** Step 5 - in-flight stage. SVG ring with percentage + 3-up stat tiles. */
export default function SendingStep({
  place,
  total,
  progress,
  scheduled = 0,
  isScheduling,
}: {
  place: WizardPlace;
  total: number;
  progress: { sent: number; failed: number };
  /** Messages queued for later days (split sends). */
  scheduled?: number;
  /** Nothing goes out now, all of it is for later. */
  isScheduling: boolean;
}) {
  const { translate: t } = useTranslation();
  const done = progress.sent + progress.failed;
  const pct = total > 0 ? Math.round((done / total) * 100) : 0;
  const isDone = done >= total;

  // Circle geometry - r=56 ⇒ circumference ≈ 351.85
  const radius = 56;
  const circumference = 2 * Math.PI * radius;

  return (
    <>
      <WizardHeader {...place} />
      <SectionBody>
        <div className="flex flex-col items-center mb-[24px]">
          <div className="relative" style={{ width: 128, height: 128 }}>
            <svg width="128" height="128" viewBox="0 0 128 128">
              <circle
                cx="64"
                cy="64"
                r={radius}
                stroke="var(--muted)"
                strokeWidth="8"
                fill="none"
              />
              <circle
                cx="64"
                cy="64"
                r={radius}
                stroke="var(--primary)"
                strokeWidth="8"
                fill="none"
                strokeDasharray={`${(pct / 100) * circumference} ${circumference}`}
                strokeLinecap="round"
                transform="rotate(-90 64 64)"
                style={{ transition: "stroke-dasharray .3s ease" }}
              />
            </svg>
            <div
              style={{
                position: "absolute",
                inset: 0,
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <div className="text-[26px] font-semibold">{pct}%</div>
              <div className="text-[12px] text-muted-foreground">
                {done} {t("of")} {total}
              </div>
            </div>
          </div>
          <div
            className="text-[13px] mt-[16px] text-center text-muted-foreground"
            style={{ maxWidth: 320 }}
          >
            {isDone
              ? t("Sending completed")
              : isScheduling
                ? t("Scheduling messages…")
                : t(
                    "Sending messages… you can close - it will continue in the background.",
                  )}
          </div>
          {scheduled > 0 && (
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

        <div className="grid grid-cols-3 gap-[8px]">
          <StatTile
            label={t("Sent")}
            value={progress.sent}
            color="var(--foreground)"
          />
          <StatTile
            label={t("Pending")}
            value={Math.max(0, total - done)}
            color="oklch(from var(--primary) calc(l - 0.05) c h)"
          />
          <StatTile
            label={t("Failed")}
            value={progress.failed}
            color="var(--destructive)"
          />
        </div>
      </SectionBody>
    </>
  );
}
