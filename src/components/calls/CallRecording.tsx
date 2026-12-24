import { useEffect, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";
import Spinner from "@/components/Spinner";
import { useTranslation } from "@/hooks/useTranslation";
import { fetchCallRecording } from "@/queries/useCalls";
import { formatCallDuration } from "@/utils/calls";

/** Plays one call's recording, downloaded on the first press. */
export default function CallRecording({
  callId,
  seconds,
}: {
  callId: string;
  seconds: number;
}) {
  const { translate: t } = useTranslation();
  const audio = useRef<HTMLAudioElement>(null);
  const [src, setSrc] = useState<string | null>(null);
  const [status, setStatus] = useState<"idle" | "loading" | "failed">("idle");
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [length, setLength] = useState(seconds);

  useEffect(() => {
    if (!src) return;
    // Safari may refuse to start sound this long after the press; the button
    // then shows play again and the next press starts it at once.
    audio.current?.play().catch(() => {});
    return () => URL.revokeObjectURL(src);
  }, [src]);

  const toggle = async () => {
    if (src) {
      if (playing) audio.current?.pause();
      else void audio.current?.play().catch(() => {});
      return;
    }
    setStatus("loading");
    try {
      setSrc(URL.createObjectURL(await fetchCallRecording(callId)));
      setStatus("idle");
    } catch {
      setStatus("failed");
    }
  };

  const label = playing ? t("Pause") : t("Play recording");

  return (
    <div className="mt-[10px]">
      <div
        dir="ltr"
        className="rounded-[12px] bg-accent text-accent-foreground p-[8px] pe-[14px] flex items-center gap-[12px]"
      >
        <button
          type="button"
          title={label}
          aria-label={label}
          disabled={status === "loading"}
          onClick={() => void toggle()}
          className="w-[40px] h-[40px] rounded-full inline-flex items-center justify-center shrink-0 bg-primary text-primary-foreground"
        >
          {status === "loading" ? (
            <Spinner size={18} />
          ) : playing ? (
            <Pause className="w-[17px] h-[17px]" fill="currentColor" />
          ) : (
            <Play className="w-[17px] h-[17px]" fill="currentColor" />
          )}
        </button>
        <div className="relative grow min-w-0 h-[24px] flex items-center rounded-full focus-within:outline-2 focus-within:outline-primary">
          <div className="w-full h-[5px] rounded-full bg-primary/25 overflow-hidden">
            <div
              className="h-full bg-primary"
              style={{ width: `${length ? (time / length) * 100 : 0}%` }}
            />
          </div>
          <input
            type="range"
            aria-label={t("Recording")}
            min={0}
            max={length || 1}
            step={0.1}
            value={time}
            disabled={!src}
            onChange={(event) => {
              if (audio.current)
                audio.current.currentTime = Number(event.target.value);
            }}
            className="absolute inset-0 w-full h-full opacity-0 cursor-pointer disabled:cursor-default"
          />
        </div>
        <span className="text-[12px] tabular-nums shrink-0">
          {formatCallDuration(Math.floor(time))} /{" "}
          {formatCallDuration(Math.round(length))}
        </span>
      </div>
      {status === "failed" && (
        <div className="text-[12px] text-destructive mt-[4px]">
          {t("The recording could not be loaded. Please try again.")}
        </div>
      )}
      <audio
        ref={audio}
        src={src ?? undefined}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onTimeUpdate={(event) => setTime(event.currentTarget.currentTime)}
        onLoadedMetadata={(event) => {
          const { duration } = event.currentTarget;
          if (Number.isFinite(duration)) setLength(duration);
        }}
      />
    </div>
  );
}
