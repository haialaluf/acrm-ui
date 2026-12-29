/** Whether something is good or bad, and the colors that say so. */
export type Tone =
  | "success"
  | "warning"
  | "destructive"
  | "neutral"
  | "primary";

type ToneClasses = {
  /** Tinted background + readable foreground, for chips. */
  chip: string;
  /** Solid fill, for dots and bars. */
  dot: string;
  /** Readable foreground on the page background, for large numbers. */
  text: string;
  /** Tinted background only. */
  tint: string;
};

export const TONE: Record<Tone, ToneClasses> = {
  success: {
    chip: "bg-success/15 text-success-strong",
    dot: "bg-success",
    text: "text-success-strong",
    tint: "bg-success/15",
  },
  warning: {
    chip: "bg-warning/20 text-warning-strong",
    dot: "bg-warning",
    text: "text-warning-strong",
    tint: "bg-warning/20",
  },
  destructive: {
    chip: "bg-destructive/15 text-destructive-strong",
    dot: "bg-destructive",
    text: "text-destructive-strong",
    tint: "bg-destructive/15",
  },
  neutral: {
    chip: "bg-muted text-muted-foreground",
    dot: "bg-muted-foreground",
    text: "text-muted-foreground",
    tint: "bg-muted",
  },
  primary: {
    chip: "bg-primary/10 text-primary",
    dot: "bg-primary",
    text: "text-primary",
    tint: "bg-primary/10",
  },
};

/** Charts need real color values, not Tailwind classes. */
export const TONE_VAR: Record<Tone, string> = {
  success: "var(--success)",
  warning: "var(--warning)",
  destructive: "var(--destructive)",
  neutral: "var(--muted-foreground)",
  primary: "var(--primary)",
};
