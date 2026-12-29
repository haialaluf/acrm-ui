/** Pill toggle for filters: a period, a level, a number. */
export default function FilterPill({
  label,
  active,
  onClick,
}: {
  label: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={
        "text-[13px] rounded-full px-[12px] py-[5px] border cursor-pointer transition-colors " +
        (active
          ? "border-primary bg-primary/10 text-primary"
          : "border-border bg-transparent text-foreground hover:bg-accent")
      }
    >
      {label}
    </button>
  );
}
