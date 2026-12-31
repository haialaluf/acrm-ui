/** One filter in a phone's filter grid: its name, and what was chosen in it. */
export default function FilterTile({
  label,
  value,
  isOn,
  isToggle = false,
  onClick,
}: {
  label: string;
  value?: string;
  isOn: boolean;
  /** Turned on and off in place, rather than opening its options. */
  isToggle?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={isToggle ? isOn : undefined}
      aria-haspopup={isToggle ? undefined : "dialog"}
      onClick={onClick}
      className={`flex h-[48px] min-w-0 flex-col justify-center rounded-[12px] border px-[12px] text-start leading-tight ${
        isOn
          ? "border-primary bg-accent text-accent-foreground solid:bg-primary solid:text-primary-foreground"
          : "border-border bg-background text-foreground active:bg-muted solid:border-input"
      }`}
    >
      <span
        className={`w-full truncate ${isOn && value ? "text-[12px]" : "text-[15px]"}`}
      >
        {label}
      </span>
      {isOn && value && (
        <span className="w-full truncate text-[15px] font-medium">{value}</span>
      )}
    </button>
  );
}
