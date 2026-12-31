import { Select } from "antd";
import { FilterField } from "@/components/DateFilters";
import { type SheetOption } from "@/components/OptionsSheet";
import OptionsTile from "@/components/OptionsTile";
import { useIsMobile } from "@/hooks/useIsMobile";
import { useTranslation } from "@/hooks/useTranslation";

/** A filter that takes several options: a dropdown, or a tile on a phone. */
export default function MultiSelect({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: SheetOption[];
  value: string[];
  onChange: (value: string[]) => void;
}) {
  const { translate: t } = useTranslation();
  const isMobile = useIsMobile();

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
    <FilterField label={label}>
      <Select
        mode="multiple"
        allowClear
        showSearch
        optionFilterProp="label"
        aria-label={label}
        placeholder={t("Select")}
        value={value}
        onChange={onChange}
        maxTagCount="responsive"
        style={{ width: "100%" }}
        options={options.map(({ count, ...option }) => ({
          ...option,
          label: count == null ? option.label : `${option.label} (${count})`,
        }))}
      />
    </FilterField>
  );
}
