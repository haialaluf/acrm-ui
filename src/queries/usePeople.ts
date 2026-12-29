import { useContext, useEffect } from "react";
import type { Dayjs } from "dayjs";
import { TickContext } from "@/contexts/useTick";
import { useWorkspace } from "@/hooks/useWorkspace";
import type { ListedContact } from "@/supabase/client";
import {
  buildPeople,
  type PeopleData,
  type Person,
  type ReportState,
} from "@/utils/people";
import { useSessionsByContact } from "./useAppointments";
import { useActivityByAddress } from "./useContactActivity";
import { useArchivedContacts, useContacts } from "./useContacts";
import { useLeadFlow, useLeads } from "./useLeads";
import {
  useWaitingRecordings,
  type WaitingRecording,
} from "./useSessionRecordings";
import { useReportLabels, type ReportLabel } from "./useSessionReports";

type Inputs = [
  contacts: ListedContact[] | undefined,
  archived: ListedContact[] | undefined,
  leads: PeopleData["leads"] | undefined,
  flow: PeopleData["flow"] | undefined,
  isTherapy: boolean,
  sessions: PeopleData["sessions"],
  recordings: WaitingRecording[] | undefined,
  reports: ReportLabel[] | undefined,
  activity: PeopleData["activity"],
  now: Dayjs,
];

let last: { inputs: Inputs; people: Person[] } | null = null;

const REPORT_STATES: ReportState[] = ["done", "writing", "missing", "draft"];

/** Each patient's most pressing report. */
function reportStates(
  recordings: WaitingRecording[] = [],
  reports: ReportLabel[] = [],
) {
  const states = new Map<string, ReportState>();
  const add = (contactId: string, state: ReportState) => {
    const known = states.get(contactId);
    if (!known || REPORT_STATES.indexOf(state) > REPORT_STATES.indexOf(known)) {
      states.set(contactId, state);
    }
  };
  for (const { contact_id, status } of reports) {
    add(contact_id, status === "draft" ? "draft" : "done");
  }
  for (const { contact_id, state } of recordings) {
    add(contact_id, state === "writing" ? "writing" : "missing");
  }
  return states;
}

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
    recordings,
    reports,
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
      reports: reportStates(recordings, reports),
      reportedSessions: new Set(
        [
          ...(reports ?? []),
          ...(recordings ?? []).filter((r) => r.state === "writing"),
        ].flatMap((r) => r.appointment_id ?? []),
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
 *
 * All of it is large in a big workspace, so the menu, on every page, turns both
 * off and only follows what a page has loaded.
 */
export function usePeople({ load = true, needsActivity = true } = {}) {
  const now = useContext(TickContext);
  const { isTherapy } = useWorkspace();
  const contacts = useContacts({ load });
  const leads = useLeads({ load });
  const flow = useLeadFlow();
  const archived = useArchivedContacts(isTherapy);
  const sessions = useSessionsByContact(isTherapy);
  const recordings = useWaitingRecordings(undefined, isTherapy);
  const reports = useReportLabels(isTherapy);
  const activity = useActivityByAddress(needsActivity);

  const people = joinPeople([
    contacts.data,
    archived.data,
    leads.data,
    flow.data,
    isTherapy,
    sessions.data,
    recordings.data,
    reports.data,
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
      required.some((q) => q.isPending) ||
      (isTherapy && (recordings.isPending || reports.isPending)),
    isError: required.some((q) => q.isError && !q.data),
    refetch: () =>
      Promise.all(required.filter((q) => q.isError).map((q) => q.refetch())),
  };
}

function hasUnknownContact(leads: PeopleData["leads"], people: Person[]) {
  const known = new Set(people.map((p) => p.id));
  return leads.some((l) => l.contact_id && !known.has(l.contact_id));
}
