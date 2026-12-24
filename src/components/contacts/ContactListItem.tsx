import type { ReactNode } from "react";
import Avatar, { avatarHue } from "@/components/Avatar";
import ListRow from "@/components/ListRow";
import { useTranslation } from "@/hooks/useTranslation";
import type { ContactWithAddressesRow } from "@/supabase/client";
import { contactPicture } from "@/utils/ContactAddressUtils";
import RemovedBadge from "./RemovedBadge";
import { nameInitials } from "@/utils/FormatUtils";

export default function ContactListItem({
  contact,
  dense,
  badge,
  ...row
}: {
  contact: ContactWithAddressesRow;
  /** Usually the one address this row stands for, formatted for display. */
  subtitle: ReactNode;
  badge?: ReactNode;
  dense?: boolean;
  isTable?: boolean;
  selected?: boolean;
  active?: boolean;
  onToggle?: () => void;
  onOpen?: () => void;
  disabledReason?: string;
  children?: ReactNode;
}) {
  const { translate: t } = useTranslation();

  return (
    <ListRow
      {...row}
      dense={dense}
      name={contact.name || t("No name")}
      badge={
        <>
          {contact.status === "removed" && <RemovedBadge />}
          {badge && <div className="ms-auto shrink-0 max-w-[50%]">{badge}</div>}
        </>
      }
      aside={
        <Avatar
          src={contactPicture(contact)}
          fallback={nameInitials(contact.name || "?")}
          size={dense ? 34 : 40}
          // Unnamed contacts keep the flat grey: there is no name to
          // colour-code, and grey is itself the signal.
          hue={contact.name ? avatarHue(contact.id) : null}
          className="shrink-0 bg-muted text-muted-foreground"
        />
      }
    />
  );
}
