import { useState } from "react";
import { Plus } from "lucide-react";
import { useTranslation } from "@/hooks/useTranslation";
import { useFieldOptions } from "@/queries/useFieldOptions";
import type { LeadField } from "@/supabase/client";
import { findOption } from "@/utils/deals";
import { Chip } from "./LeadBits";
import NewOptionInput from "./NewOptionInput";

/** Picks one option by a tap. About a deal, one that is missing can be typed. */
export default function ChoicePicker({
  field,
  value,
  onChange,
}: {
  field: LeadField;
  value: string;
  onChange: (value: string) => void;
}) {
  const { translate: t } = useTranslation();
  const known = useFieldOptions(field);
  const [isAdding, setIsAdding] = useState(false);
  const options =
    field.deal && value && !known.includes(value) ? [...known, value] : known;

  return (
    <div className="flex flex-wrap gap-[6px]">
      {options.map((option) => (
        <Chip
          key={option}
          active={value === option}
          onClick={() => onChange(option)}
        >
          {option}
        </Chip>
      ))}
      {field.deal &&
        (isAdding ? (
          <NewOptionInput
            placeholder={t("New option")}
            onAdd={(typed) => onChange(findOption(options, typed) ?? typed)}
            onLeave={() => setIsAdding(false)}
            className="w-[180px] rounded-full border border-primary bg-background ps-[12px] pe-[6px]"
          />
        ) : (
          <Chip onClick={() => setIsAdding(true)}>
            <Plus className="w-[13px] h-[13px]" />
            {t("Add")}
          </Chip>
        ))}
    </div>
  );
}
