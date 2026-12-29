import { useEffect, type CSSProperties } from "react";
import { Check } from "lucide-react";
import { useTheme } from "@/contexts/ThemeContext";
import { useTranslation } from "@/hooks/useTranslation";
import { stageToneStyle } from "@/utils/leads";
import { findTheme, THEMES, type ThemeId } from "@/themes/registry";

/** Shown at once on the whole app, and dropped again unless it is saved. */
export default function ThemeField({
  value,
  savedValue,
  onChange,
  disabled,
}: {
  value: ThemeId;
  savedValue: ThemeId;
  onChange: (theme: ThemeId) => void;
  disabled?: boolean;
}) {
  const { translate: t } = useTranslation();
  const { setPreview } = useTheme();
  const isUnsaved = value !== savedValue;

  useEffect(() => {
    setPreview(isUnsaved ? value : null);
  }, [isUnsaved, value, setPreview]);

  useEffect(() => () => setPreview(null), [setPreview]);

  return (
    <fieldset disabled={disabled} className="min-w-0">
      <legend className="label">{t("App colors")}</legend>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-[12px]">
        {THEMES.map((theme) => {
          const isChosen = theme.id === value;
          return (
            <label
              key={theme.id}
              className={`relative flex flex-col gap-[10px] p-[10px] rounded-[14px] border-2 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ring ${
                isChosen ? "border-primary" : "border-border"
              } ${
                disabled
                  ? "opacity-50"
                  : `cursor-pointer ${isChosen ? "" : "hover:border-input"}`
              }`}
            >
              <input
                type="radio"
                name="theme"
                className="sr-only"
                value={theme.id}
                checked={isChosen}
                onChange={() => onChange(theme.id)}
              />
              <ThemeSample theme={theme.id} />
              <span className="flex items-start gap-[8px] px-[2px]">
                <span className="grow min-w-0">
                  <span className="block text-[15px] font-semibold text-foreground">
                    {t(theme.name)}
                  </span>
                  <span className="block text-[14px] text-muted-foreground">
                    {t(theme.description)}
                  </span>
                </span>
                <span
                  className={`shrink-0 w-[22px] h-[22px] rounded-full flex items-center justify-center ${
                    isChosen
                      ? "bg-primary text-primary-foreground"
                      : "border-2 border-input"
                  }`}
                >
                  {isChosen && <Check className="w-[14px] h-[14px]" />}
                </span>
              </span>
            </label>
          );
        })}
      </div>
      <p className="mt-[8px] text-[12px] text-muted-foreground">
        {isUnsaved
          ? t(
              "This is how it will look. Press Update to use it for everyone in the organization.",
            )
          : t("Everyone in the organization sees these colors.")}
      </p>
    </fieldset>
  );
}

/** A tiny app painted with the theme's own tokens. */
function ThemeSample({ theme }: { theme: ThemeId }) {
  return (
    <span
      data-theme={theme}
      data-fill={findTheme(theme)?.fill}
      aria-hidden
      className="flex h-[104px] rounded-[8px] overflow-hidden border border-border bg-background"
    >
      <span className="main-menu w-[30%] flex flex-col gap-[6px] p-[8px] bg-sidebar border-e border-sidebar-border">
        <span className="tonal h-[14px] rounded-[4px] flex items-center px-[5px]">
          <span className="h-[4px] w-full rounded-full bg-current" />
        </span>
        {["w-[80%]", "w-[60%]", "w-[70%]"].map((width) => (
          <span
            key={width}
            className={`h-[4px] ms-[5px] rounded-full bg-sidebar-foreground ${width}`}
          />
        ))}
      </span>
      <span className="grow flex flex-col">
        <span className="h-[24px] px-[10px] flex items-center border-b border-border solid:border-tonal solid:bg-secondary">
          <span className="h-[6px] w-[45%] rounded-full bg-foreground" />
        </span>
        <span className="grow flex items-center gap-[6px] px-[10px]">
          {[60, 250, 300].map((hue) => (
            <span
              key={hue}
              className="stage-tone grow h-[16px] rounded-full bg-(--stage-bg) solid:bg-(--stage-dot)"
              style={stageToneStyle({ hue })}
            />
          ))}
        </span>
        <span className="flex items-center justify-between px-[10px] pb-[10px]">
          <span className="flex gap-[4px]">
            {[75, 292, 248].map((hue) => (
              <span
                key={hue}
                className="avatar-tint w-[14px] h-[14px] rounded-full"
                style={{ "--avatar-hue": hue } as CSSProperties}
              />
            ))}
          </span>
          <span className="btn-gradient w-[44px] h-[18px] rounded-full" />
        </span>
      </span>
    </span>
  );
}
