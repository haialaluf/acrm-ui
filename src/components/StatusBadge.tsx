export type StatusTone =
  | "primary"
  | "warning"
  | "success"
  | "neutral"
  | "destructive";

const TONE_CLASSES: Record<StatusTone, string> = {
  primary: "bg-primary/20 text-primary",
  warning: "bg-warning/20 text-warning-strong",
  success: "bg-success/20 text-success-strong",
  neutral: "bg-muted text-muted-foreground",
  destructive: "bg-destructive/20 text-destructive-strong",
};

export default function StatusBadge({
  label,
  tone,
}: {
  label: string;
  tone: StatusTone;
}) {
  return (
    <span
      className={`inline-block max-w-full truncate align-middle text-xs px-2 py-0.5 rounded-full first-letter:uppercase ${TONE_CLASSES[tone]}`}
    >
      {label}
    </span>
  );
}
