import { useState, type ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import DrillIn from "@/components/DrillIn";

interface SectionFieldProps {
  label: string;
  description?: string;
  children: ReactNode;
  disabled?: boolean;
}

export default function SectionField({
  label,
  description,
  children,
  disabled,
}: SectionFieldProps) {
  const [isOpen, setIsOpen] = useState(false);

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
          {description && (
            <span className="text-muted-foreground text-[14px]">
              {description}
            </span>
          )}
        </div>
        <ChevronRight className="w-[20px] h-[20px] text-muted-foreground shrink-0" />
      </button>

      {isOpen && (
        <DrillIn title={label} onBack={() => setIsOpen(false)}>
          {children}
        </DrillIn>
      )}
    </>
  );
}
