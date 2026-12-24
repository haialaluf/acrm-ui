import type { StatusTone } from "@/components/StatusBadge";
import type { TemplateData } from "@/supabase/client";

type TemplateStatus = { label: string; tone: StatusTone; dot: string };

const WAITING = { tone: "warning", dot: "bg-warning" } as const;
const BLOCKED = { tone: "destructive", dot: "bg-destructive" } as const;
const OFF = { tone: "neutral", dot: "bg-input" } as const;

/** Meta's verdict on a template: amber is a wait, red is something to fix and
 *  grey is switched off. Labels are English source strings. */
const STATUSES: Record<TemplateData["status"], TemplateStatus> = {
  APPROVED: { label: "Approved", tone: "success", dot: "bg-success" },
  PENDING: { label: "In review", ...WAITING },
  IN_APPEAL: { label: "In appeal", ...WAITING },
  PENDING_DELETION: { label: "Being deleted", ...WAITING },
  REJECTED: { label: "Rejected", ...BLOCKED },
  DISABLED: { label: "Disabled", ...BLOCKED },
  LIMIT_EXCEEDED: { label: "Limit exceeded", ...BLOCKED },
  PAUSED: { label: "Paused", ...OFF },
  DELETED: { label: "Deleted", ...OFF },
};

/** Meta adds statuses without asking us, so an unknown one shows its own name. */
export function templateStatus(status: string): TemplateStatus {
  return (
    STATUSES[status as TemplateData["status"]] ?? {
      label: status.toLowerCase().replace(/_/g, " "),
      ...OFF,
    }
  );
}

export const CATEGORY_LABELS: Record<TemplateData["category"], string> = {
  MARKETING: "Marketing",
  UTILITY: "Utility",
};

export function languageLabel(code: string, locale: string): string {
  try {
    const names = new Intl.DisplayNames([locale], { type: "language" });
    return names.of(code.replace("_", "-")) ?? code;
  } catch {
    return code;
  }
}
