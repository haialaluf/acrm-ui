import { Select } from "antd";

export type FilterOption = { value: string; label: string; count: number };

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
  if (!options.length && !value.length) return null;

  const nameOf = (id: string) =>
    options.find((o) => o.value === id)?.label ?? id;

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
      maxTagCount={0}
      maxTagPlaceholder={() =>
        `${label}: ${nameOf(value[0])}${value.length > 1 ? ` +${value.length - 1}` : ""}`
      }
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
