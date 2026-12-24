import Switch from "@/components/Switch";
import { useTranslation } from "@/hooks/useTranslation";
import { useSetCallRecording, useVoiceLine } from "@/queries/useCalls";

/** Saved as soon as it is switched; absent when calling isn't turned on. */
export default function CallRecordingSetting({
  disabled,
}: {
  disabled: boolean;
}) {
  const { translate: t } = useTranslation();
  const line = useVoiceLine();
  const setRecording = useSetCallRecording();

  if (!line) return null;

  const checked = setRecording.isPending
    ? setRecording.variables
    : line.record_calls;

  return (
    <>
      <div className="border-t border-border" />
      <label
        className={`flex items-center gap-[12px] justify-between ${
          disabled ? "" : "cursor-pointer"
        }`}
      >
        <div className="flex flex-col gap-[2px]">
          <div className="text-foreground">{t("Record calls")}</div>
          <div className="text-muted-foreground text-[14px]">
            {t(
              "Calls made from here are recorded, and saved in the contact's activity. The other person is not told automatically, so tell them yourself.",
            )}
          </div>
          {setRecording.isError && (
            <div className="text-destructive text-[14px]">
              {t("Could not save. Please try again.")}
            </div>
          )}
        </div>
        <Switch
          checked={checked}
          onCheckedChange={(on) => setRecording.mutate(on)}
          disabled={disabled || setRecording.isPending}
          className="shrink-0"
        />
      </label>
    </>
  );
}
