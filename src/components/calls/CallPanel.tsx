import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Mic, MicOff, PhoneOff, X } from "lucide-react";
import { useTranslation } from "@/hooks/useTranslation";
import { queryKeys } from "@/queries/queryKeys";
import useCallStore from "@/stores/useCallStore";
import { formatCallDuration } from "@/utils/calls";

const DISMISS_AFTER_MS = 4000;
/** Twilio reports how the call ended a moment after the browser knows. */
const FINAL_STATUS_DELAY_MS = 2500;

function useSecondsSince(start: number | null, end: number | null) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!start || end) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [start, end]);
  return start ? Math.max(0, Math.floor(((end ?? now) - start) / 1000)) : 0;
}

export default function CallPanel() {
  const { translate: t } = useTranslation();
  const queryClient = useQueryClient();
  const {
    phase,
    target,
    name,
    contactId,
    recorded,
    answeredAt,
    endedAt,
    muted,
    waitingForMicrophone,
    error,
    hangUp,
    toggleMute,
    dismiss,
  } = useCallStore();
  const seconds = useSecondsSince(answeredAt, endedAt);

  useEffect(() => {
    if (!target || !contactId) return;
    // A number typed on the keypad may have just become a contact.
    if (phase === "connecting" && "phone" in target) {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.contacts.all(target.organizationId),
      });
    }
    if (phase !== "ended") return;
    // Left running on dismiss, so closing the panel still refreshes the log.
    setTimeout(
      () =>
        void queryClient.invalidateQueries({
          queryKey: queryKeys.calls.all(target.organizationId),
        }),
      FINAL_STATUS_DELAY_MS,
    );
  }, [phase, target, contactId, queryClient]);

  useEffect(() => {
    if (phase !== "ended" || error) return;
    const timer = setTimeout(dismiss, DISMISS_AFTER_MS);
    return () => clearTimeout(timer);
  }, [phase, error, dismiss]);

  if (phase === "idle" || !target) return null;

  const status = {
    connecting: waitingForMicrophone
      ? t("Waiting for your microphone…")
      : t("Connecting…"),
    ringing: t("Ringing…"),
    active: formatCallDuration(seconds),
    ended: answeredAt
      ? `${t("Call ended")} · ${formatCallDuration(seconds)}`
      : t("Call ended"),
  }[phase];

  const errorText =
    error === "microphone"
      ? t("Allow microphone access in the browser to call.")
      : error === "taken"
        ? t("Already assigned to another team member")
        : error === "failed"
          ? t("The call could not be connected. Please try again.")
          : null;

  return (
    <div
      role="status"
      className="fixed z-[100] top-[12px] inset-x-0 mx-auto w-[min(360px,calc(100vw-24px))] flex items-center gap-[10px] rounded-2xl border border-border bg-background text-foreground shadow-lg px-[16px] py-[12px]"
    >
      <div className="grow min-w-0">
        <div className="text-[15px] font-semibold truncate">{name}</div>
        <div
          className={
            "text-[13px] tabular-nums " +
            (errorText ? "text-destructive" : "text-muted-foreground")
          }
        >
          {errorText ?? status}
          {phase === "active" && recorded && (
            <span className="text-destructive">
              {" · "}
              <span className="inline-block w-[8px] h-[8px] rounded-full bg-destructive me-[5px]" />
              {t("Recording")}
            </span>
          )}
        </div>
      </div>
      {phase === "ended" ? (
        <button
          type="button"
          title={t("Close")}
          aria-label={t("Close")}
          onClick={dismiss}
          className="w-[40px] h-[40px] rounded-full inline-flex items-center justify-center shrink-0 text-muted-foreground hover:bg-muted"
        >
          <X className="w-[18px] h-[18px]" />
        </button>
      ) : (
        <>
          <button
            type="button"
            title={muted ? t("Unmute") : t("Mute")}
            aria-label={muted ? t("Unmute") : t("Mute")}
            aria-pressed={muted}
            disabled={phase === "connecting"}
            onClick={toggleMute}
            className={
              "w-[40px] h-[40px] rounded-full inline-flex items-center justify-center shrink-0 disabled:opacity-40 " +
              (muted
                ? "bg-primary text-primary-foreground"
                : "bg-accent text-accent-foreground")
            }
          >
            {muted ? (
              <MicOff className="w-[18px] h-[18px]" />
            ) : (
              <Mic className="w-[18px] h-[18px]" />
            )}
          </button>
          <button
            type="button"
            title={t("Hang up")}
            aria-label={t("Hang up")}
            onClick={hangUp}
            className="w-[40px] h-[40px] rounded-full inline-flex items-center justify-center shrink-0 bg-destructive text-on-color"
          >
            <PhoneOff className="w-[18px] h-[18px]" />
          </button>
        </>
      )}
    </div>
  );
}
