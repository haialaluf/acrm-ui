import { useState } from "react";
import { ChevronRight } from "lucide-react";
import { useTranslation } from "@/hooks/useTranslation";
import {
  Controller,
  type Control,
  type FieldValues,
  type Path,
} from "react-hook-form";
import DrillIn from "@/components/DrillIn";

interface TextAreaFieldProps<T extends FieldValues> {
  name: Path<T>;
  control: Control<T>;
  label: string;
  placeholder?: string;
  disabled?: boolean;
}

export default function TextAreaField<T extends FieldValues>({
  name,
  control,
  label,
  placeholder,
  disabled,
}: TextAreaFieldProps<T>) {
  const { translate: t } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);

  return (
    <Controller
      name={name}
      control={control}
      render={({ field }) => {
        const charCount = (field.value || "").length;
        return (
          <>
            <button
              type="button"
              className="text w-full flex justify-between items-center text-start"
              onClick={() => !disabled && setIsOpen(true)}
              disabled={disabled}
            >
              <div className="flex flex-col gap-[2px]">
                <span className="text-foreground">{label}</span>
                <span className="text-muted-foreground text-[14px]">
                  {charCount > 0
                    ? `${charCount} ${t("characters")}`
                    : t("None")}
                </span>
              </div>
              <ChevronRight className="w-[20px] h-[20px] text-muted-foreground shrink-0" />
            </button>

            {isOpen && (
              <DrillIn title={label} onBack={() => setIsOpen(false)}>
                <textarea
                  className="text grow font-mono text-[14px]"
                  value={field.value || ""}
                  onChange={(e) => field.onChange(e.target.value)}
                  placeholder={placeholder}
                  autoFocus
                />
              </DrillIn>
            )}
          </>
        );
      }}
    />
  );
}
