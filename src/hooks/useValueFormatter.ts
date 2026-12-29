import { useTranslation } from "@/hooks/useTranslation";
import { formatValue, type ValueFormat } from "@/utils/numbers";

export function useValueFormatter(format: ValueFormat) {
  const { translate: t, currentLanguage: locale } = useTranslation();
  return {
    full: (value: number) => formatValue(value, format, { locale, t }),
    short: (value: number) =>
      formatValue(value, format, { locale, t, isShort: true }),
  };
}
