import { Select } from "antd";
import OptionsTile from "@/components/OptionsTile";
import { useIsMobile } from "@/hooks/useIsMobile";

export type FilterOption = { value: string; label: string; count: number };

const overflow = { shiftX: true, adjustY: true };

/** Under the filter, moved sideways where the screen would cut it. */
const PLACEMENTS = {
  bottomLeft: { points: ["tl", "bl"], offset: [0, 4], overflow },
  bottomRight: { points: ["tr", "br"], offset: [0, 4], overflow },
  topLeft: { points: ["bl", "tl"], offset: [0, -4], overflow },
  topRight: { points: ["br", "tr"], offset: [0, -4], overflow },
};

/** One filter in the row above the list: its name, or what was chosen in it. */
export default function FilterSelect({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: FilterOption[];
  value: string[];
  onChange: (value: string[]) => void;
}) {
  const isMobile = useIsMobile();
  if (!options.length && !value.length) return null;

  const nameOf = (id: string) =>
    options.find((o) => o.value === id)?.label ?? id;

  const summary = `${label}: ${nameOf(value[0])}${value.length > 1 ? ` +${value.length - 1}` : ""}`;

  if (isMobile) {
    return (
      <OptionsTile
        label={label}
        options={options}
        value={value}
        onChange={onChange}
      />
    );
  }

  return (
    <Select
      mode="multiple"
      aria-label={label}
      className={`filter-pill ${value.length ? "filter-pill-on" : ""}`}
      placeholder={label}
      style={{ minWidth: `calc(${label.length}ch + 60px)` }}
      optionFilterProp="label"
      showSearch={options.length > 8}
      popupMatchSelectWidth={false}
      builtinPlacements={PLACEMENTS}
      maxTagCount={0}
      maxTagPlaceholder={summary}
      value={value}
      onChange={onChange}
      options={options}
      optionRender={({ data }) => (
        <span className="flex items-center justify-between gap-[24px] min-w-[150px]">
          <span className="truncate">{data.label}</span>
          <span className="text-[12px] text-muted-foreground">
            {data.count}
          </span>
        </span>
      )}
    />
  );
}
