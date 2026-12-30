import dayjs, { type Dayjs } from "dayjs";
import type { PipelineLead } from "@/queries/useLeads";
import type { SessionRow } from "@/queries/useAppointments";
import type { ContactActivity } from "@/queries/useContactActivity";
import type {
  ListedContact,
  LeadField,
  LeadFlow,
  LeadStage,
} from "@/supabase/client";
import {
  applyContactFilter,
  emptyContactFilter,
  type ContactFilterValue,
} from "./contactFilter";
import {
  currentLead,
  isOpenPhase,
  queueGroupOf,
  stageOf,
  waitingSince,
} from "./leads";
import { dealFields, fieldValueText, statusRank } from "./deals";
import { groupBy } from "./groups";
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

/** Where a patient's reports stand: one to approve, one missing for a saved
 *  recording, one being written, or nothing left to do. */
export type ReportState = "draft" | "missing" | "writing" | "done";

export type PersonSessions = {
  next: string | null;
  last: string | null;
  held: number;
  unpaidCount: number;
  unpaidAmount: number;
};

export type Person = {
  id: string;
  contact: ListedContact;
  lead: PipelineLead | null;
  /** Every lead of theirs that was won, the latest first. */
  deals: PipelineLead[];
  stage: LeadStage | null;
  /** A clinic's patient in treatment, as opposed to someone who inquired. */
  inCare: boolean;
  sessions: PersonSessions | null;
  /** Null for someone who has never had a report. */
  report: ReportState | null;
  group: PersonGroup;
  section: PersonSection;
  tab: string;
  needsToday: boolean;
  /** Null until message history has loaded. */
  activity: ContactActivity | null;
  waitingReply: boolean;
  arrivedAt: string;
  /** The same in milliseconds, as sorting compares it many times. */
  arrivedTime: number;
};

export type PeopleData = {
  contacts: ListedContact[];
  leads: PipelineLead[];
  flow: LeadFlow | null;
  isTherapy: boolean;
  sessions?: Map<string, SessionRow[]>;
  reports?: Map<string, ReportState>;
  /** Sessions that have a report, so they are over whatever their booked end. */
  reportedSessions?: Set<string>;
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

function personSessions(
  rows: SessionRow[],
  price: number | null | undefined,
  reported: Set<string> | undefined,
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
    next:
      starts(
        (r) => !dayjs(r.ends_at).isBefore(now) && !reported?.has(r.id),
      )[0] ?? null,
    last: starts((r) => dayjs(r.ends_at).isBefore(now)).at(-1) ?? null,
  };
}

function contactActivity(
  contact: ListedContact,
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

const dealTime = ({ pipeline, created_time }: PipelineLead) =>
  Date.parse(pipeline.closed_at ?? created_time);

function groupOf(
  person: Pick<
    Person,
    | "contact"
    | "lead"
    | "stage"
    | "inCare"
    | "sessions"
    | "report"
    | "arrivedAt"
  >,
  data: PeopleData,
  now: Dayjs,
): PersonGroup {
  const { contact, lead, stage, inCare, sessions, report, arrivedAt } = person;
  if (contact.archived_at) return "archived";

  if (inCare) {
    if (sessions?.next && dayjs(sessions.next).isSame(now, "day")) {
      return "session_today";
    }
    if (report && report !== "done") return "no_report";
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
    const theirLeads = leadsByContact.get(contact.id) ?? [];
    const lead = currentLead(theirLeads);
    const stage = (lead && stageOf(flow, lead.pipeline.stage)) ?? null;
    const sessions = isTherapy
      ? personSessions(
          data.sessions?.get(contact.id) ?? [],
          contact.extra?.session_price,
          data.reportedSessions,
          now,
        )
      : null;
    const report = data.reports?.get(contact.id) ?? null;
    const inCare =
      isTherapy &&
      (stage
        ? stage.phase === "won"
        : !!sessions?.next || !!sessions?.held || !!report);
    const arrivedAt = lead?.created_time ?? contact.created_at;
    const group = groupOf(
      { contact, lead, stage, inCare, sessions, report, arrivedAt },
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
      deals: theirLeads
        .filter((l) => l.pipeline.phase === "won")
        .sort((a, b) => dealTime(b) - dealTime(a)),
      stage,
      inCare,
      sessions,
      report,
      group,
      section:
        isTherapy && INQUIRY_GROUPS.includes(group) ? "inquiries" : group,
      tab: contact.archived_at
        ? ARCHIVED_TAB
        : (stage?.id ??
          (inCare ? (careStage?.id ?? IN_CARE_TAB) : NO_STAGE_TAB)),
      needsToday:
        NEEDS_TODAY.has(group) &&
        !(group === "no_report" && report === "writing"),
      activity,
      waitingReply:
        !!activity?.lastReceivedAt &&
        activity.lastReceivedAt > (activity.lastSentAt ?? 0),
      arrivedAt,
      arrivedTime: Date.parse(arrivedAt),
    };
  });
}

export type PeopleSort = "attention" | "newest" | "name";

/**
 * The A-Z index letter a contact files under. Anything that does not start
 * with a letter - unnamed contacts, names starting with a digit or a symbol -
 * collects under "#", which the sort keeps at the end so an unnamed contact
 * never opens the list.
 */
export function sectionLetter(name: string | null | undefined): string {
  const first = name?.trim().charAt(0);
  if (!first || !/\p{L}/u.test(first)) return "#";
  return first.toLocaleUpperCase();
}

const NAME_ORDER = new Intl.Collator(undefined, { sensitivity: "base" });

function byName(a: Person, b: Person) {
  const [nameA, nameB] = [a.contact.name ?? "", b.contact.name ?? ""];
  return (
    Number(sectionLetter(nameA) === "#") -
      Number(sectionLetter(nameB) === "#") ||
    NAME_ORDER.compare(nameA, nameB) ||
    a.id.localeCompare(b.id)
  );
}

const byNewest = (a: Person, b: Person) =>
  b.arrivedTime - a.arrivedTime || byName(a, b);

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

/** Sorted for the list. Without stages or sessions nobody needs attention
 *  before the others, so a company that has not set up a flow gets names. */
export function sortPeople(
  people: Person[],
  sort: PeopleSort,
  { flow, isTherapy }: Pick<PeopleData, "flow" | "isTherapy">,
): Person[] {
  if (sort === "newest") return [...people].sort(byNewest);
  if (sort === "name" || (!flow && !isTherapy)) return [...people].sort(byName);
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

export type PeopleColumn = {
  id: string;
  /** Null for the people who are in no stage. */
  stage: LeadStage | null;
  people: Person[];
  /** Still being worked, so the column is open unless someone closes it. */
  isActive: boolean;
};

/** The board's columns: every stage, then the people in none, if any. */
export function boardColumns(people: Person[], flow: LeadFlow): PeopleColumn[] {
  const byTab = groupBy(people, (p) => p.tab);
  const none = byTab.get(NO_STAGE_TAB);
  return [
    ...flow.stages.map((stage) => ({
      id: stage.id,
      stage,
      people: byTab.get(stage.id) ?? [],
      isActive: isOpenPhase(stage.phase),
    })),
    ...(none
      ? [{ id: NO_STAGE_TAB, stage: null, people: none, isActive: false }]
      : []),
  ];
}

export type PeopleFilter = ContactFilterValue & {
  /** A `PeopleTab` id. Null is everyone who is not archived. */
  stage: string | null;
  today: boolean;
  waitingReply: boolean;
  /** Whom they are assigned to, the default included: agent ids, or `NO_ONE`. */
  assignedTo: string[];
  /** Whether patients owe for sessions. */
  payments: Payment[];
  /** Chosen options by lead field id. */
  fields: Record<string, string[]>;
};

export const NO_ONE = "none";

export const PAYMENTS = ["due", "paid"] as const;
export type Payment = (typeof PAYMENTS)[number];

/** Null for someone who has not had a session. */
export const paymentOf = ({ sessions }: Person): Payment | null =>
  sessions?.held ? (sessions.unpaidCount ? "due" : "paid") : null;

export const emptyPeopleFilter = (): PeopleFilter => ({
  ...emptyContactFilter(),
  stage: null,
  today: false,
  waitingReply: false,
  assignedTo: [],
  payments: [],
  fields: {},
});

export type PeopleDimension =
  | "search"
  | "stage"
  | "today"
  | "tags"
  | "sources"
  | "assignedTo"
  | "payments"
  | "more"
  | `field:${string}`;

export const fieldValue = (p: Person, fieldId: string) =>
  fieldValueText(p.lead?.pipeline.fields[fieldId]);

/** Where a person's deals stand on a status such as payment: the least advanced
 *  of them, so an older deal that is still unpaid is not lost behind a new one. */
export function dealStatus({ deals }: Person, field: LeadField) {
  const [least = ""] = deals
    .map((d) => fieldValueText(d.pipeline.fields[field.id]))
    .filter(Boolean)
    .sort((a, b) => statusRank(field, a) - statusRank(field, b));
  return least;
}

/** The value a person is filtered and counted by. */
export const filterValue = (p: Person, field: LeadField) =>
  field.deal === "after" ? dealStatus(p, field) : fieldValue(p, field.id);

/** A field's value as it is read, with its currency when it is money. */
export function fieldText(
  person: Person,
  field: LeadField,
  money: (amount: number) => string,
) {
  const value = fieldValue(person, field.id);
  const isAmount = field.type === "money" && value.trim() && !isNaN(+value);
  return isAmount ? money(+value) : value;
}

/**
 * Applies the filter one dimension at a time. The returned function leaves out
 * the dimensions it is given, which is how a tab or an option counts the people
 * it would show if it were the one chosen.
 */
export function peopleMatcher(
  people: Person[],
  filter: PeopleFilter,
  flow: LeadFlow | null,
  activityMatch: ((contact: ListedContact) => boolean) | null = null,
  assigneeIdOf: (contact: ListedContact) => string = () => NO_ONE,
) {
  const contacts = people.map((p) => p.contact);
  const contactHits = (
    part: Partial<ContactFilterValue>,
    match?: typeof activityMatch,
  ) => {
    const hits = new Set(
      applyContactFilter(contacts, { ...emptyContactFilter(), ...part }, match),
    );
    return (p: Person) => hits.has(p.contact);
  };

  const { search, tags, sources, stage } = filter;
  const inMore = contactHits(
    {
      excludeTags: filter.excludeTags,
      dateFrom: filter.dateFrom,
      dateTo: filter.dateTo,
    },
    activityMatch,
  );

  const checks: [PeopleDimension, (p: Person) => boolean][] = [
    ["search", contactHits({ search })],
    ["stage", stage ? (p) => p.tab === stage : (p) => p.tab !== ARCHIVED_TAB],
    ["tags", contactHits({ tags })],
    ["sources", contactHits({ sources })],
    ["more", (p) => inMore(p) && (!filter.waitingReply || p.waitingReply)],
  ];
  if (filter.assignedTo.length) {
    checks.push([
      "assignedTo",
      (p) => filter.assignedTo.includes(assigneeIdOf(p.contact)),
    ]);
  }
  if (filter.payments.length) {
    checks.push([
      "payments",
      (p) => {
        const payment = paymentOf(p);
        return !!payment && filter.payments.includes(payment);
      },
    ]);
  }
  if (filter.today) {
    checks.push(["today", (p) => p.needsToday]);
  }
  for (const field of flow?.fields ?? []) {
    const chosen = filter.fields[field.id];
    if (chosen?.length) {
      checks.push([
        `field:${field.id}`,
        (p) => chosen.includes(filterValue(p, field)),
      ]);
    }
  }

  return (...skip: PeopleDimension[]) => {
    const active = checks.filter(([dimension]) => !skip.includes(dimension));
    return people.filter((p) => active.every(([, check]) => check(p)));
  };
}

/** Fields a person can be filtered by: the ones with options. */
export const filterFields = (flow: LeadFlow | null) =>
  (flow?.fields ?? []).filter((f) => f.type === "select" && f.options?.length);

/** Fields asked for when a lead is lost, such as the reason. They are empty for
 *  everyone else. */
export const lostFields = (flow: LeadFlow | null) =>
  new Set(
    flow?.stages.filter((s) => s.phase === "lost").flatMap((s) => s.requires),
  );

/** The one field shown as a column. */
export function columnField(flow: LeadFlow | null) {
  const lost = lostFields(flow);
  const deal = dealFields(flow)?.ids;
  const fields = (flow?.fields ?? []).filter(
    (f) => !lost.has(f.id) && !deal?.has(f.id),
  );
  return fields.find((f) => filterFields(flow).includes(f)) ?? fields[0];
}
