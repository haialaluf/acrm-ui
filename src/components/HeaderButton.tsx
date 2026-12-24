import type { ComponentProps } from "react";
import type { LucideIcon } from "lucide-react";
import Spinner from "./Spinner";

/** The main action of a page, at the end of its header. */
export default function HeaderButton({
  icon: Icon,
  label,
  loading,
  invalid,
  disabled,
  disabledReason,
  type = "button",
  ...props
}: Omit<ComponentProps<"button">, "children" | "className" | "title"> & {
  /** Where there is no room for words, a button with an icon keeps only it. */
  icon?: LucideIcon;
  label: string;
  loading?: boolean;
  /** Something is still missing or nothing was changed. */
  invalid?: boolean;
  disabledReason?: string;
}) {
  return (
    <button
      {...props}
      type={type}
      disabled={disabled || invalid || loading}
      title={disabled && disabledReason ? disabledReason : label}
      className="btn-gradient header-action relative"
    >
      {loading && (
        <span className="absolute inset-0 flex items-center justify-center">
          <Spinner size={18} />
        </span>
      )}
      <span
        className={`inline-flex items-center gap-[7px] ${loading ? "invisible" : ""}`}
      >
        {Icon && <Icon className="w-[17px] h-[17px]" />}
        <span className={Icon ? "@max-[360px]:sr-only" : ""}>{label}</span>
      </span>
    </button>
  );
}
