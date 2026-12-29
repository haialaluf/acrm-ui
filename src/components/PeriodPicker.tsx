import { useTranslation } from "@/hooks/useTranslation";
import FilterPill from "./FilterPill";

const PERIODS = [7, 30, 90];
const YEAR = 365;

/** How many days back a page of numbers looks. */
export default function PeriodPicker({
  days,
  onChange,
  options = PERIODS,
}: {
  days: number;
  onChange: (days: number) => void;
  options?: number[];
}) {
  const { translate: t } = useTranslation();
  return (
    <div className="flex flex-wrap gap-[6px]">
      {options.map((n) => (
        <FilterPill
          key={n}
          label={n === YEAR ? t("12 months") : `${n} ${t("days")}`}
          active={days === n}
          onClick={() => onChange(n)}
        />
      ))}
    </div>
  );
}
