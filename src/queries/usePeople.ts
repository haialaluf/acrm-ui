import { useContext, useEffect } from "react";
import type { Dayjs } from "dayjs";
import { TickContext } from "@/contexts/useTick";
import { useWorkspace } from "@/hooks/useWorkspace";
import type { ContactWithAddressesRow } from "@/supabase/client";
import { buildPeople, type PeopleData, type Person } from "@/utils/people";
import { useSessionsByContact } from "./useAppointments";
import { useActivityByAddress } from "./useContactActivity";
import { useArchivedContacts, useContacts } from "./useContacts";
import { useLeadFlow, useLeads } from "./useLeads";
import {
  useWaitingRecordings,
  type WaitingRecording,
} from "./useSessionRecordings";

type Inputs = [
  contacts: ContactWithAddressesRow[] | undefined,
  archived: ContactWithAddressesRow[] | undefined,
  leads: PeopleData["leads"] | undefined,
  flow: PeopleData["flow"] | undefined,
  isTherapy: boolean,
  sessions: PeopleData["sessions"],
  recordings: WaitingRecording[] | undefined,
  activity: PeopleData["activity"],
  now: Dayjs,
];

let last: { inputs: Inputs; people: Person[] } | null = null;

/** The menu, the list and the card ask for the same people at once, so the
 *  latest join is shared instead of kept once per component. */
function joinPeople(inputs: Inputs): Person[] {
  if (last?.inputs.every((input, i) => input === inputs[i])) return last.people;

  const [
    contacts = [],
    archived = [],
    leads = [],
    flow = null,
    isTherapy,
    sessions,
    recordings = [],
    activity,
    now,
  ] = inputs;
  const listed = new Set(contacts.map((c) => c.id));

  const people = buildPeople(
    {
      contacts: [...contacts, ...archived.filter((c) => !listed.has(c.id))],
      leads,
      flow,
      isTherapy,
      sessions,
      missingReports: new Set(
        recordings.flatMap((r) => (r.state === "writing" ? [] : r.contact_id)),
      ),
      activity,
    },
    now,
  );
  last = { inputs, people };
  return people;
}

/**
 * Everyone the workspace knows, one row each: the contact, the lead they are
 * worked through and, in a clinic, their sessions and archived patients.
 * Message activity arrives after the list, which does not wait for it.
 */
export function usePeople() {
  const now = useContext(TickContext);
  const { isTherapy } = useWorkspace();
  const contacts = useContacts();
  const leads = useLeads();
  const flow = useLeadFlow();
  const archived = useArchivedContacts(isTherapy);
  const sessions = useSessionsByContact(isTherapy);
  const recordings = useWaitingRecordings(undefined, isTherapy);
  const activity = useActivityByAddress();

  const people = joinPeople([
    contacts.data,
    archived.data,
    leads.data,
    flow.data,
    isTherapy,
    sessions.data,
    recordings.data,
    activity.data,
    now,
  ]);

  // Contacts stay cached for minutes while leads refetch on every focus, so a
  // new lead can arrive before the contact it belongs to.
  const { refetch: refetchContacts } = contacts;
  const isMissingContact =
    !!contacts.data &&
    !!leads.data &&
    (!isTherapy || !!archived.data) &&
    contacts.dataUpdatedAt < leads.dataUpdatedAt &&
    hasUnknownContact(leads.data, people);
  useEffect(() => {
    if (isMissingContact) void refetchContacts({ cancelRefetch: false });
  }, [isMissingContact, refetchContacts]);

  const required = [
    contacts,
    leads,
    flow,
    ...(isTherapy ? [archived, sessions] : []),
  ];

  return {
    people,
    flow: flow.data ?? null,
    isTherapy,
    isPending:
      required.some((q) => q.isPending) || (isTherapy && recordings.isPending),
    isError: required.some((q) => q.isError && !q.data),
    refetch: () =>
      Promise.all(required.filter((q) => q.isError).map((q) => q.refetch())),
  };
}

function hasUnknownContact(leads: PeopleData["leads"], people: Person[]) {
  const known = new Set(people.map((p) => p.id));
  return leads.some((l) => l.contact_id && !known.has(l.contact_id));
}
