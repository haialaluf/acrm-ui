import { useState } from "react";
import FilterTile from "@/components/FilterTile";
import OptionsSheet, { type SheetOption } from "@/components/OptionsSheet";

/** A filter that takes several options, on a phone. */
export default function OptionsTile({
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
  const [isOpen, setIsOpen] = useState(false);
  const chosen = value.map(
    (v) => options.find((o) => o.value === v)?.label ?? v,
  );

  return (
    <>
      <FilterTile
        label={label}
        value={chosen.join(", ")}
        isOn={chosen.length > 0}
        onClick={() => setIsOpen(true)}
      />
      {isOpen && (
        <OptionsSheet
          title={label}
          options={options}
          value={value}
          onChange={onChange}
          onClose={() => setIsOpen(false)}
        />
      )}
    </>
  );
}
