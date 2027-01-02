import { useCallback, useMemo, useState, type ReactNode } from "react";

import HeaderButton from "@/components/HeaderButton";
import SectionFooter from "@/components/SectionFooter";
import ContactList, {
  type ContactRow,
} from "@/components/contacts/ContactList";
import ContactListToolbar from "@/components/contacts/ContactListToolbar";
import { useTranslation } from "@/hooks/useTranslation";
import type { ListedContact } from "@/supabase/client";
import { useContacts } from "@/queries/useContacts";
import { useContactActivityMatch } from "@/queries/useContactActivity";
import ContactFilter from "@/components/ContactFilter";
import {
  applyContactFilter,
  emptyContactFilter,
  type ContactFilterValue,
} from "@/utils/contactFilter";

import QuotaMeter from "./QuotaMeter";
import WizardHeader, { type WizardPlace } from "./WizardHeader";
import {
  contactRecipients,
  recipientAddressLabel,
  type Channel,
  type Recipient,
} from "./types";

/**
 * Reachability is per-channel and per-ADDRESS; opt-out is neither.
 *
 * `contacts.status` is the single "remove me from everything" flag - the same
 * field regardless of which channel the request came in on (WhatsApp `הסר` or
 * an email unsubscribe click) - so it applies to every address the contact
 * has. Each address row's own `status` is a *narrower* signal: `'inactive'`
 * means this exact address is undeliverable (a bounced/complained mailbox, a
 * superseded WhatsApp number) and says nothing about the contact's other
 * addresses - which is exactly why it is read off the row being listed rather
 * than off the contact.
 */

/**
 * Step 2 - pick recipients with the unified filter (search + tags + source +
 * date).
 *
 * One row per ADDRESS, not per contact: a contact with two phone numbers is
 * listed twice, once against each number, and each is selected (and sent to)
 * on its own. `selectedIds` therefore holds addresses - unique across the org,
 * since they are `contacts_addresses`' primary key.
 */
export default function RecipientsStep({
  place,
  channel,
  selectedIds,
  setSelectedIds,
  firstIds,
  onNext,
  dailyLimit,
  tier,
  recipientsOf,
  noteOf,
}: {
  place: WizardPlace;
  /** Fixed by the template chosen in step 1, and it decides what is listed at
   *  all: an email template lists email addresses, a WhatsApp one phone
   *  numbers. */
  channel: Channel;
  /** Selected ADDRESSES, not contact ids. */
  selectedIds: Set<string>;
  setSelectedIds: (s: Set<string>) => void;
  /** Contacts to list before the rest: the ones the wizard was opened with. */
  firstIds?: string[] | null;
  onNext: () => void;
  dailyLimit: number | null;
  tier?: string | null;
  /** Instead of everyone with an address on the channel. */
  recipientsOf?: (contact: ListedContact) => Recipient[];
  /** Shown beside the name. Nobody is left out then: whoever picks decides. */
  noteOf?: (recipient: Recipient) => ReactNode;
}) {
  const { translate: t } = useTranslation();
  const { data: contacts } = useContacts();
  const [filter, setFilter] = useState<ContactFilterValue>(emptyContactFilter);
  const { match: activityMatch } = useContactActivityMatch(filter);

  // useCallback so it is a stable dependency of the `rows` memo below - a
  // fresh closure each render would rebuild the list on every keystroke in the
  // search box.
  const disabledReason = useCallback(
    (r: Recipient) => {
      if (r.contact.status === "removed") {
        return t("This contact asked to be removed");
      }
      if (r.status === "inactive") {
        return t("This address is unreachable");
      }
      return undefined;
    },
    [t],
  );

  const listOf = useCallback(
    (contact: ListedContact) =>
      recipientsOf?.(contact) ?? contactRecipients(contact, channel),
    [recipientsOf, channel],
  );

  const withAddress = useMemo(
    () => (contacts ?? []).filter((c) => listOf(c).length > 0),
    [contacts, listOf],
  );

  const filtered = useMemo(
    () => applyContactFilter(withAddress, filter, activityMatch),
    [withAddress, filter, activityMatch],
  );

  const ordered = useMemo(() => {
    if (!firstIds?.length) return filtered;
    const first = new Set(firstIds);
    return [
      ...filtered.filter((c) => first.has(c.id)),
      ...filtered.filter((c) => !first.has(c.id)),
    ];
  }, [filtered, firstIds]);

  // The filter runs on contacts (a search hit on one of a contact's numbers is
  // a hit on the contact), then every surviving contact is expanded into its
  // addresses - so both of someone's numbers stay listed together.
  const rows = useMemo<ContactRow[]>(
    () =>
      ordered.flatMap((c) =>
        listOf(c).map((r) => ({
          kind: "contact" as const,
          key: r.address,
          contact: r.contact,
          subtitle: recipientAddressLabel(r.address, channel),
          badge: noteOf?.(r),
          disabledReason: noteOf ? undefined : disabledReason(r),
        })),
      ),
    [ordered, channel, disabledReason, listOf, noteOf],
  );

  const selectable = useMemo(
    () => rows.filter((r) => !r.disabledReason),
    [rows],
  );

  const allSelected =
    selectable.length > 0 && selectable.every((r) => selectedIds.has(r.key));

  function toggleAddress(address: string) {
    const next = new Set(selectedIds);
    if (next.has(address)) next.delete(address);
    else next.add(address);
    setSelectedIds(next);
  }

  return (
    <>
      <WizardHeader
        {...place}
        action={
          <HeaderButton
            label={t("Continue")}
            onClick={onNext}
            invalid={selectedIds.size === 0}
          />
        }
      />
      <div className="page-column grow min-h-0 flex flex-col pt-[10px]">
        <ContactFilter
          value={filter}
          onChange={setFilter}
          contacts={withAddress}
          className="px-[20px] pt-[6px]"
        />

        <ContactListToolbar
          count={rows.length}
          label={t("recipients")}
          selectedCount={selectedIds.size}
          onSelectAll={
            allSelected
              ? undefined
              : () =>
                  setSelectedIds(
                    new Set([...selectedIds, ...selectable.map((r) => r.key)]),
                  )
          }
          onClearAll={() => setSelectedIds(new Set())}
        />

        <ContactList
          dense
          rows={rows}
          scrollResetKey={filter}
          selectedKeys={selectedIds}
          onToggle={toggleAddress}
          className="pb-[12px]"
          empty={
            <div className="py-[40px] text-center text-muted-foreground text-[14px]">
              {/* "No results" is only the right answer when a filter excluded
                everyone. When the channel did, say so - otherwise an org whose
                contacts have phones but no email addresses just sees an empty
                list with no hint why. */}
              {withAddress.length === 0
                ? channel === "email"
                  ? t("None of your contacts have an email address")
                  : t("None of your contacts have a WhatsApp number")
                : t("No results")}
            </div>
          }
        />

        {dailyLimit != null && (
          <SectionFooter>
            <QuotaMeter
              selected={selectedIds.size}
              dailyLimit={dailyLimit}
              tier={tier}
            />
          </SectionFooter>
        )}
      </div>
    </>
  );
}
