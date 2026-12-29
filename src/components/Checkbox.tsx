import { Check } from "lucide-react";

/** Square primary-tinted checkbox used in the contact lists. */
export default function Checkbox({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: () => void;
  label?: string;
}) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={label}
      title={label}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onChange();
      }}
      className="relative inline-flex items-center justify-center rounded-[6px] shrink-0 transition-all before:absolute before:-inset-[10px]"
      style={{
        width: 20,
        height: 20,
        background: checked ? "var(--primary)" : "var(--background)",
        border: `1.5px solid ${checked ? "var(--primary)" : "var(--input)"}`,
      }}
    >
      {checked && (
        <Check
          className="w-[12px] h-[12px] text-primary-foreground"
          strokeWidth={3}
        />
      )}
    </button>
  );
}
