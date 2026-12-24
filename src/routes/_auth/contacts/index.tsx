import { useMemo, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Archive, ListChecks, Plus, Trash2, Upload } from "lucide-react";

import SectionHeader from "@/components/SectionHeader";
import Button from "@/components/Button";
import KeypadButton from "@/components/calls/KeypadButton";
import ContactList, {
  type ContactListRow,
} from "@/components/contacts/ContactList";
import ContactListToolbar from "@/components/contacts/ContactListToolbar";
import ContactFilter, {
  activeFilterCount,
  applyContactFilter,
  emptyContactFilter,
  type ContactFilterValue,
} from "@/components/ContactFilter";
import dayjs from "dayjs";
import { useTranslation } from "@/hooks/useTranslation";
import { useWorkspace } from "@/hooks/useWorkspace";
import {
  useArchiveContacts,
  useArchivedContacts,
  useContacts,
  useDeleteContacts,
} from "@/queries/useContacts";
import { useCanCall } from "@/queries/useCalls";
import { useNextAppointmentByContact } from "@/queries/useAppointments";
import { useContactActivityMatch } from "@/queries/useContactActivity";
import { contactDisplayAddress } from "@/utils/ContactAddressUtils";

/**
 * The A-Z index letter a contact files under. Anything that does not start
 * with a letter - unnamed contacts, names starting with a digit or a symbol -
 * collects under "#", which the sort keeps at the end so an unnamed contact
 * never opens the list.
 */
function sectionLetter(name: string | null | undefined): string {
  const first = name?.trim().charAt(0);
  if (!first || !/\p{L}/u.test(first)) return "#";
  return first.toLocaleUpperCase();
}

export const Route = createFileRoute("/_auth/contacts/")({
  component: ListContacts,
});

function ListContacts() {
  const { translate: t, currentLanguage } = useTranslation();
  const { isTherapy, terms } = useWorkspace();
  const navigate = useNavigate();
  const hasKeypad = useCanCall() && !isTherapy;
  const [showArchived, setShowArchived] = useState(false);
  const { data: activeContacts } = useContacts();
  const { data: archivedContacts } = useArchivedContacts(
    isTherapy && showArchived,
  );
  const contacts = showArchived ? archivedContacts : activeContacts;
  const { data: nextSessions } = useNextAppointmentByContact(isTherapy);
  const deleteContacts = useDeleteContacts();
  const archiveContacts = useArchiveContacts();
  const removeContacts = isTherapy ? archiveContacts : deleteContacts;
  const [filter, setFilter] = useState<ContactFilterValue>(emptyContactFilter);
  const { match: activityMatch } = useContactActivityMatch(filter);

  const [selectionMode, setSelectionMode] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [confirming, setConfirming] = useState(false);

  const allContacts = useMemo(() => contacts ?? [], [contacts]);
  const filtered = useMemo(
    () => applyContactFilter(allContacts, filter, activityMatch),
    [allContacts, filter, activityMatch],
  );

  /** `filtered` flattened into A-Z letter headers followed by their contacts.
     Sorted here rather than relying on the query's `order("name")`: the
     section letters only read correctly if the order is monotonic in the same
     collation we group by. */
  const rows = useMemo<ContactListRow[]>(() => {
    const sorted = [...filtered].sort((a, b) => {
      const aOther = sectionLetter(a.name) === "#";
      const bOther = sectionLetter(b.name) === "#";
      if (aOther !== bOther) return aOther ? 1 : -1;
      return (a.name ?? "").localeCompare(b.name ?? "", undefined, {
        sensitivity: "base",
      });
    });

    const out: ContactListRow[] = [];
    let letter = "";
    for (const contact of sorted) {
      const next = sectionLetter(contact.name);
      if (next !== letter) {
        letter = next;
        out.push({ kind: "letter", key: `letter:${letter}`, letter });
      }
      out.push({
        kind: "contact",
        key: contact.id,
        contact,
        subtitle: isTherapy
          ? nextSessionLabel(nextSessions?.get(contact.id))
          : (contactDisplayAddress(contact) ?? t("No address")),
      });
    }
    return out;

    function nextSessionLabel(startsAt: string | undefined) {
      if (!startsAt) return t("No upcoming session");
      const start = dayjs(startsAt).locale(currentLanguage);
      const day = start.isSame(dayjs(), "day")
        ? t("today")
        : start.isSame(dayjs().add(1, "day"), "day")
          ? t("tomorrow")
          : start.format("ddd D MMM");
      return `${t("Next:")} ${day} ${start.format("HH:mm")}`;
    }
  }, [filtered, t, isTherapy, nextSessions, currentLanguage]);

  const hasAnyFilter =
    filter.search.length > 0 || activeFilterCount(filter) > 0;
  const allSelected =
    filtered.length > 0 && filtered.every((c) => selected.has(c.id));

  function exitSelection() {
    setSelectionMode(false);
    setSelected(new Set());
    setConfirming(false);
  }

  function toggleContact(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  return (
    <>
      <SectionHeader
        title={showArchived ? t("Archived") : terms.people}
        action={
          !selectionMode ? (
            <div className="flex items-center gap-[8px]">
              {hasKeypad && <KeypadButton />}
              {isTherapy && (
                <button
                  className={`w-[36px] h-[36px] rounded-[10px] flex items-center justify-center border border-border text-tonal-foreground hover:bg-accent${
                    showArchived ? " bg-accent" : ""
                  }`}
                  title={showArchived ? terms.people : t("Archived")}
                  onClick={() => setShowArchived((on) => !on)}
                >
                  <Archive className="w-[17px] h-[17px]" />
                </button>
              )}
              {allContacts.length > 0 && !showArchived && (
                <button
                  className="w-[36px] h-[36px] rounded-[10px] flex items-center justify-center border border-border text-tonal-foreground hover:bg-accent"
                  title={t("Select")}
                  onClick={() => setSelectionMode(true)}
                >
                  <ListChecks className="w-[17px] h-[17px]" />
                </button>
              )}
              <button
                className="w-[36px] h-[36px] rounded-[10px] flex items-center justify-center border border-border text-tonal-foreground hover:bg-accent"
                title={t("Import contacts")}
                onClick={() =>
                  navigate({
                    to: "/contacts/import",
                    hash: (prevHash: string | undefined) => prevHash!,
                  })
                }
              >
                <Upload className="w-[17px] h-[17px]" />
              </button>
              <button
                className={`btn-gradient h-[36px] rounded-full flex items-center justify-center gap-[7px] text-[14px] font-semibold ${
                  hasKeypad
                    ? "w-[36px] md:w-auto md:ps-[12px] md:pe-[15px]"
                    : "ps-[12px] pe-[15px]"
                }`}
                title={terms.newPerson}
                aria-label={terms.newPerson}
                onClick={() =>
                  navigate({
                    to: "/contacts/new",
                    hash: (prevHash: string | undefined) => prevHash!,
                  })
                }
              >
                <Plus className="w-[17px] h-[17px]" />
                <span className={hasKeypad ? "hidden md:inline" : undefined}>
                  {t("Add")}
                </span>
              </button>
            </div>
          ) : undefined
        }
      />

      <ContactFilter
        value={filter}
        onChange={setFilter}
        contacts={allContacts}
      />

      <ContactListToolbar
        count={filtered.length}
        label={terms.people.toLocaleLowerCase()}
        selectedCount={selectionMode ? selected.size : undefined}
        onSelectAll={
          selectionMode && !allSelected
            ? () => setSelected(new Set(filtered.map((c) => c.id)))
            : undefined
        }
        onClearAll={selectionMode ? () => setSelected(new Set()) : undefined}
      >
        {selectionMode && (
          <>
            <button
              className="flex items-center gap-[6px] text-[13px] text-destructive disabled:text-muted-foreground disabled:opacity-50"
              disabled={selected.size === 0 || removeContacts.isPending}
              onClick={() => setConfirming(true)}
            >
              {isTherapy ? (
                <Archive className="w-[14px] h-[14px]" />
              ) : (
                <Trash2 className="w-[14px] h-[14px]" />
              )}
              {isTherapy ? t("Archive") : t("Delete")}
            </button>
            <button className="text-[13px]" onClick={exitSelection}>
              {t("Cancel")}
            </button>
          </>
        )}
      </ContactListToolbar>

      {confirming && (
        <div
          className="mx-[20px] mb-[12px] rounded-[14px] p-[14px] border"
          style={{
            background: "oklch(from var(--destructive) l c h / 0.06)",
            borderColor: "oklch(from var(--destructive) l c h / 0.25)",
          }}
        >
          <div className="text-[14px] leading-[1.5]">
            {isTherapy ? (
              <>
                {t("Archive the selected?")} ({selected.size}){" "}
                {t("Their records are kept and can be restored.")}
              </>
            ) : (
              <>
                {t("Delete the selected contacts?")} ({selected.size}){" "}
                {t("Their leads will be deleted too.")}{" "}
                {t("This action cannot be undone.")}
              </>
            )}
          </div>
          <div className="flex items-center gap-[10px] mt-[12px]">
            <Button
              className="bg-destructive text-white hover:bg-destructive/90 rounded-full font-semibold text-[14px] px-[22px] py-[9px]"
              loading={removeContacts.isPending}
              onClick={() =>
                removeContacts.mutate(Array.from(selected), {
                  onSuccess: exitSelection,
                })
              }
            >
              {isTherapy ? t("Archive") : t("Delete")}
            </Button>
            <button
              className="text-[14px] text-muted-foreground px-[6px] py-[9px]"
              onClick={() => setConfirming(false)}
            >
              {t("Cancel")}
            </button>
          </div>
        </div>
      )}

      <ContactList
        rows={rows}
        scrollResetKey={filter}
        selectedKeys={selectionMode ? selected : undefined}
        onToggle={toggleContact}
        onOpen={(id) =>
          navigate({
            to: `/contacts/${id}`,
            hash: (prevHash: string | undefined) => prevHash!,
          })
        }
        empty={
          hasAnyFilter ? (
            <div className="py-[32px] text-center text-muted-foreground text-[14px]">
              {t("No results")}
            </div>
          ) : null
        }
      />
    </>
  );
}
