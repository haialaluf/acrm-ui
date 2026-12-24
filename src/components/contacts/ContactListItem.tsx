import type { ReactNode } from "react";
import Avatar, { avatarHue } from "@/components/Avatar";
import Checkbox from "@/components/Checkbox";
import { useTranslation } from "@/hooks/useTranslation";
import type { ContactWithAddressesRow } from "@/supabase/client";
import { contactPicture } from "@/utils/ContactAddressUtils";
import RemovedBadge from "./RemovedBadge";
import { nameInitials } from "@/utils/FormatUtils";

export default function ContactListItem({
  contact,
  subtitle,
  dense,
  selected,
  active,
  onToggle,
  onOpen,
  disabledReason,
  children,
}: {
  contact: ContactWithAddressesRow;
  /** Usually the one address this row stands for, formatted for display. */
  subtitle: ReactNode;
  dense?: boolean;
  /** Ticked. */
  selected?: boolean;
  /** Open beside the list. */
  active?: boolean;
  /** Draws the checkbox. Without `onOpen` the whole row ticks it. */
  onToggle?: () => void;
  onOpen?: () => void;
  disabledReason?: string;
  /** Column cells, laid out after the name. */
  children?: ReactNode;
}) {
  const { translate: t } = useTranslation();
  const disabled = !!disabledReason;
  const activate = onOpen ?? onToggle;
  const interactive = !disabled && !!activate;
  // Reachable by keyboard; its click bubbles to the row.
  const NameTag = interactive && onOpen ? "button" : "div";

  return (
    <div
      title={disabledReason ?? contact.name ?? undefined}
      aria-disabled={disabled || undefined}
      onClick={interactive ? activate : undefined}
      className={
        `flex items-center h-full rounded-xl px-[10px] ${dense ? "gap-[10px]" : "gap-[15px]"} ` +
        (disabled
          ? "cursor-not-allowed opacity-50 "
          : interactive
            ? "cursor-pointer "
            : "") +
        (active
          ? "bg-accent "
          : selected
            ? "bg-primary/8 "
            : interactive
              ? "hover:bg-accent "
              : "")
      }
    >
      {onToggle && (
        <Checkbox
          checked={!!selected}
          label={`${t("Select")}: ${contact.name || t("No name")}`}
          onChange={disabled ? () => {} : onToggle}
        />
      )}
      <div
        className={`flex items-center min-w-0 basis-0 ${children ? "grow-[2]" : "grow"} ${dense ? "gap-[10px]" : "gap-[15px]"}`}
      >
        <Avatar
          src={contactPicture(contact)}
          fallback={nameInitials(contact.name || "?")}
          size={dense ? 34 : 40}
          // Unnamed contacts keep the flat grey: there is no name to
          // colour-code, and grey is itself the signal.
          hue={contact.name ? avatarHue(contact.id) : null}
          className="shrink-0 bg-muted text-muted-foreground"
        />
        <div className="flex flex-col justify-center grow min-w-0">
          <div className="flex items-center gap-[8px] min-w-0">
            <NameTag
              className={`truncate text-start text-foreground ${dense ? "text-[14px]" : "text-[16px]"}`}
            >
              {contact.name || t("No name")}
            </NameTag>
            {contact.status === "removed" && <RemovedBadge />}
          </div>
          <div
            className={`mt-[2px] truncate text-muted-foreground ${dense ? "text-[12px]" : "text-[14px]"}`}
          >
            {subtitle}
          </div>
        </div>
      </div>
      {children}
    </div>
  );
}
