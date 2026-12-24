import dayjs, { type Dayjs } from "dayjs";
import type { PipelineLead } from "@/queries/useLeads";
import type { SessionRow } from "@/queries/useAppointments";
import type { ContactActivity } from "@/queries/useContactActivity";
import type {
  ContactWithAddressesRow,
  LeadFlow,
  LeadStage,
} from "@/supabase/client";
import { currentLead, queueGroupOf, stageOf, waitingSince } from "./leads";
import { sessionStats } from "./sessions";

export type PersonGroup =
  | "session_today"
  | "overdue"
  | "today"
  | "fresh"
  | "no_report"
  | "new_here"
  | "no_session"
  | "session_planned"
  | "waiting"
  | "planned"
  | "closed"
  | "none"
  | "archived";

/** A heading in the list. A clinic shows every inquiry due today as one. */
export type PersonSection = PersonGroup | "inquiries";

export type PersonSessions = {
  next: string | null;
  last: string | null;
  held: number;
  unpaidCount: number;
  unpaidAmount: number;
};

export type Person = {
  id: string;
  contact: ContactWithAddressesRow;
  lead: PipelineLead | null;
  stage: LeadStage | null;
  /** A clinic's patient in treatment, as opposed to someone who inquired. */
  inCare: boolean;
  sessions: PersonSessions | null;
  group: PersonGroup;
  section: PersonSection;
  tab: string;
  needsToday: boolean;
  /** Null until message history has loaded. */
  activity: ContactActivity | null;
  waitingReply: boolean;
  arrivedAt: string;
};

export type PeopleData = {
  contacts: ContactWithAddressesRow[];
  leads: PipelineLead[];
  flow: LeadFlow | null;
  isTherapy: boolean;
  sessions?: Map<string, SessionRow[]>;
  missingReports?: Set<string>;
  activity?: Map<string, ContactActivity>;
};

export const NO_STAGE_TAB = "none";
export const ARCHIVED_TAB = "archived";
/** The treatment tab of a clinic that has not set up stages. */
export const IN_CARE_TAB = "in_care";

const NEW_HERE_DAYS = 7;

const INQUIRY_GROUPS: PersonGroup[] = ["overdue", "today", "fresh"];

const NEEDS_TODAY = new Set<PersonGroup>([
  ...INQUIRY_GROUPS,
  "session_today",
  "no_report",
]);

const GROUP_ORDER: PersonGroup[] = [
  "session_today",
  ...INQUIRY_GROUPS,
  "no_report",
  "new_here",
  "no_session",
  "session_planned",
  "planned",
  "waiting",
  "closed",
  "none",
  "archived",
];

const COMPANY_GROUP_ORDER: PersonGroup[] = [
  ...INQUIRY_GROUPS,
  "waiting",
  "planned",
  "closed",
  "none",
];

function groupBy<T>(rows: T[], keyOf: (row: T) => string | null) {
  const groups = new Map<string, T[]>();
  for (const row of rows) {
    const key = keyOf(row);
    if (!key) continue;
    const group = groups.get(key);
    if (group) group.push(row);
    else groups.set(key, [row]);
  }
  return groups;
}

function personSessions(
  rows: SessionRow[],
  price: number | null | undefined,
  now: Dayjs,
): PersonSessions {
  const booked = rows.filter((r) => r.status !== "cancelled");
  const starts = (keep: (row: SessionRow) => boolean) =>
    booked
      .filter(keep)
      .map((r) => r.starts_at)
      .sort((a, b) => Date.parse(a) - Date.parse(b));

  return {
    ...sessionStats(booked, price, now),
    next: starts((r) => !dayjs(r.ends_at).isBefore(now))[0] ?? null,
    last: starts((r) => dayjs(r.ends_at).isBefore(now)).at(-1) ?? null,
  };
}

function contactActivity(
  contact: ContactWithAddressesRow,
  activity: Map<string, ContactActivity>,
): ContactActivity {
  const latest = (pick: (a: ContactActivity) => number | null) => {
    const times = contact.addresses.flatMap((a) => {
      const row = activity.get(a.address);
      return (row && pick(row)) ?? [];
    });
    return times.length ? Math.max(...times) : null;
  };
  return {
    lastReceivedAt: latest((a) => a.lastReceivedAt),
    lastSentAt: latest((a) => a.lastSentAt),
  };
}

function groupOf(
  person: Pick<
    Person,
    "contact" | "lead" | "stage" | "inCare" | "sessions" | "arrivedAt"
  >,
  data: PeopleData,
  now: Dayjs,
): PersonGroup {
  const { contact, lead, stage, inCare, sessions, arrivedAt } = person;
  if (contact.archived_at) return "archived";

  if (inCare) {
    if (sessions?.next && dayjs(sessions.next).isSame(now, "day")) {
      return "session_today";
    }
    if (data.missingReports?.has(contact.id)) return "no_report";
    return sessions?.next ? "session_planned" : "no_session";
  }

  if (!lead || !stage) {
    const isNew =
      data.isTherapy &&
      !data.flow &&
      now.diff(dayjs(arrivedAt), "day") < NEW_HERE_DAYS;
    return isNew ? "new_here" : "none";
  }

  const group = queueGroupOf(lead, now);
  return group === "no_next" ? "today" : group;
}

/**
 * One row per person, joining the contact, the lead they are worked through
 * and, in a clinic, their sessions. Everything that shows or counts people
 * reads from here, so the list, the card, the board and the menu agree.
 */
export function buildPeople(data: PeopleData, now: Dayjs): Person[] {
  const { contacts, leads, flow, isTherapy } = data;
  const leadsByContact = groupBy(leads, (l) => l.contact_id);
  const careStage = flow?.stages.find((s) => s.phase === "won");

  return contacts.map((contact) => {
    const lead = currentLead(leadsByContact.get(contact.id) ?? []);
    const stage = (lead && stageOf(flow, lead.pipeline.stage)) ?? null;
    const sessions = isTherapy
      ? personSessions(
          data.sessions?.get(contact.id) ?? [],
          contact.extra?.session_price,
          now,
        )
      : null;
    const inCare =
      isTherapy &&
      (stage
        ? stage.phase === "won"
        : !!sessions && (!!sessions.next || sessions.held > 0));
    const arrivedAt = lead?.created_time ?? contact.created_at;
    const group = groupOf(
      { contact, lead, stage, inCare, sessions, arrivedAt },
      data,
      now,
    );
    const activity = data.activity
      ? contactActivity(contact, data.activity)
      : null;

    return {
      id: contact.id,
      contact,
      lead,
      stage,
      inCare,
      sessions,
      group,
      section:
        isTherapy && INQUIRY_GROUPS.includes(group) ? "inquiries" : group,
      tab: contact.archived_at
        ? ARCHIVED_TAB
        : (stage?.id ??
          (inCare ? (careStage?.id ?? IN_CARE_TAB) : NO_STAGE_TAB)),
      needsToday: NEEDS_TODAY.has(group),
      activity,
      waitingReply:
        !!activity?.lastReceivedAt &&
        activity.lastReceivedAt > (activity.lastSentAt ?? 0),
      arrivedAt,
    };
  });
}

export type PeopleSort = "attention" | "newest" | "name";

const nameOf = (p: Person) =>
  [p.contact.name, p.contact.surname].filter(Boolean).join(" ");

const byName = (a: Person, b: Person) =>
  nameOf(a).localeCompare(nameOf(b)) || a.id.localeCompare(b.id);

const byNewest = (a: Person, b: Person) =>
  Date.parse(b.arrivedAt) - Date.parse(a.arrivedAt) || byName(a, b);

const plannedAt = (p: Person) => {
  const at = p.inCare ? p.sessions?.next : p.lead?.pipeline.next?.at;
  return at ? Date.parse(at) : Infinity;
};

function byAttention(order: PersonGroup[]) {
  return (a: Person, b: Person) => {
    const groups = order.indexOf(a.group) - order.indexOf(b.group);
    if (groups) return groups;

    if (a.group === "waiting" && a.lead && b.lead) {
      return (
        Date.parse(waitingSince(b.lead)) - Date.parse(waitingSince(a.lead)) ||
        byName(a, b)
      );
    }

    const [atA, atB] = [plannedAt(a), plannedAt(b)];
    return atA === atB ? byNewest(a, b) : atA - atB;
  };
}

/** Sorted for the list. Without stages or sessions there is nothing to put
 *  first, so a company that has not set up a flow gets names. */
export function sortPeople(
  people: Person[],
  sort: PeopleSort,
  { flow, isTherapy }: Pick<PeopleData, "flow" | "isTherapy">,
): Person[] {
  if (sort === "name" || (!flow && !isTherapy)) return [...people].sort(byName);
  if (sort === "newest") return [...people].sort(byNewest);
  return [...people].sort(
    byAttention(isTherapy ? GROUP_ORDER : COMPANY_GROUP_ORDER),
  );
}

export type PeopleTab = {
  id: string;
  /** Null for the built-in tabs, which the page names itself. */
  stage: LeadStage | null;
  count: number;
};

/** The stage tabs in order. Everyone is in exactly one of them. */
export function peopleTabs(
  people: Person[],
  { flow, isTherapy }: Pick<PeopleData, "flow" | "isTherapy">,
): PeopleTab[] {
  if (!flow && !isTherapy) return [];

  const counts = new Map<string, number>();
  for (const p of people) counts.set(p.tab, (counts.get(p.tab) ?? 0) + 1);

  const stages = isTherapy
    ? [...(flow?.stages ?? [])].sort(
        (a, b) => Number(b.phase === "won") - Number(a.phase === "won"),
      )
    : (flow?.stages ?? []);
  const tab = (id: string, stage: LeadStage | null = null) => ({
    id,
    stage,
    count: counts.get(id) ?? 0,
  });

  return [
    ...(flow ? [] : [tab(IN_CARE_TAB)]),
    ...stages.map((s) => tab(s.id, s)),
    tab(NO_STAGE_TAB),
    ...(isTherapy ? [tab(ARCHIVED_TAB)] : []),
  ];
}
