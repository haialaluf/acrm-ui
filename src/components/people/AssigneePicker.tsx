import type { ReactNode } from "react";
import { Bot, ChevronDown, User, UserRound } from "lucide-react";
import { useAssignees } from "@/hooks/useAssignees";
import { useTranslation } from "@/hooks/useTranslation";
import { useAssignContacts } from "@/queries/useContacts";
import type { ContactWithAddressesRow } from "@/supabase/client";
import AssigneeMenu from "./AssigneeMenu";

/** Whom a contact is assigned to, which opens the list to change it. */
export default function AssigneePicker({
  contact,
  icon,
  suffix,
  nameClassName = "",
  className = "text-[14px]",
  onAssigned,
  onLost,
}: {
  contact: Pick<ContactWithAddressesRow, "id" | "assigned_to">;
  /** In place of the person or robot. */
  icon?: ReactNode;
  /** After the name. */
  suffix?: ReactNode;
  nameClassName?: string;
  className?: string;
  onAssigned?: (assignedTo: string | null) => void;
  /** A member handed the contact over and can no longer see it. */
  onLost?: () => void;
}) {
  const { translate: t } = useTranslation();
  const { assigneeOf, isLoaded } = useAssignees();
  const assign = useAssignContacts();

  if (!isLoaded) return null;

  const assignee = assigneeOf(contact.assigned_to);
  const isDefault = assignee?.id !== contact.assigned_to;
  const Icon = !assignee ? UserRound : assignee.ai ? Bot : User;
  const name = assignee?.name ?? t("No one");

  async function save(assigned_to: string | null) {
    try {
      const { hasLost } = await assign.mutateAsync([
        { id: contact.id, assigned_to },
      ]);
      if (hasLost) onLost?.();
      else onAssigned?.(assigned_to);
    } catch {
      // Shown below.
    }
  }

  return (
    <AssigneeMenu
      value={isDefault ? null : contact.assigned_to}
      onPick={(assignedTo) => void save(assignedTo)}
      disabled={assign.isPending}
    >
      <button
        type="button"
        aria-label={`${t("Assigned to")}: ${name}`}
        title={
          assign.error
            ? t("Could not save. Please try again.")
            : t("Assigned to")
        }
        className={`tap-area group inline-flex items-center gap-[6px] min-w-0 ${
          assign.isPending ? "opacity-60" : ""
        } ${className}`}
      >
        {icon ?? (
          <Icon className="w-[14px] h-[14px] shrink-0 text-muted-foreground" />
        )}
        <span
          dir="auto"
          className={`truncate ${
            assign.error
              ? "text-destructive"
              : assignee
                ? ""
                : "text-muted-foreground"
          } ${nameClassName}`}
        >
          {assign.error ? t("Could not save. Please try again.") : name}
        </span>
        {suffix}
        <ChevronDown className="w-[13px] h-[13px] shrink-0 text-muted-foreground group-hover:text-foreground" />
      </button>
    </AssigneeMenu>
  );
}
