import {
  emptyPeopleFilter,
  PAYMENTS,
  type PeopleFilter,
  type PeopleSort,
} from "./people";

/** How the page shows the people it found. */
export type PeopleLook = { sort: PeopleSort; view: "list" | "board" };

/** The page's filter and look as kept in the address. Anything at its default
 *  is left out. */
export type PeopleSearch = Partial<PeopleFilter> & Partial<PeopleLook>;

const SORTS: PeopleSort[] = ["attention", "newest", "name"];

const isObject = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === "object" && !Array.isArray(v);

const strings = (v: unknown) =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];

const isEmpty = (v: unknown) =>
  v == null ||
  v === "" ||
  v === false ||
  (Array.isArray(v) && !v.length) ||
  (isObject(v) && Object.values(v).every(isEmpty));

/** Drops defaults, so an unfiltered page has a clean address. */
export function toPeopleSearch(
  filter: PeopleFilter,
  { sort, view }: PeopleLook,
): PeopleSearch {
  return {
    ...Object.fromEntries(
      Object.entries(filter).filter(([, value]) => !isEmpty(value)),
    ),
    ...(sort === "attention" ? {} : { sort }),
    ...(view === "list" ? {} : { view }),
  };
}

/** Reads an address anyone may have edited: wrong types become defaults. */
export function parsePeopleSearch(raw: Record<string, unknown>): PeopleSearch {
  // A phone number typed into the address arrives as a number.
  const text = (v: unknown) =>
    typeof v === "string" || typeof v === "number" ? String(v) : "";
  const time = (v: unknown) =>
    typeof v === "number" && Number.isFinite(v) ? v : null;

  return toPeopleSearch(
    {
      ...emptyPeopleFilter(),
      search: text(raw.search),
      stage: text(raw.stage) || null,
      today: raw.today === true,
      waitingReply: raw.waitingReply === true,
      tags: strings(raw.tags),
      excludeTags: strings(raw.excludeTags),
      sources: strings(raw.sources),
      assignedTo: strings(raw.assignedTo),
      payments: PAYMENTS.filter((p) => strings(raw.payments).includes(p)),
      fields: isObject(raw.fields)
        ? Object.fromEntries(
            Object.entries(raw.fields).map(([id, v]) => [id, strings(v)]),
          )
        : {},
      dateFrom: time(raw.dateFrom),
      dateTo: time(raw.dateTo),
      recvSince: time(raw.recvSince),
      notRecvSince: time(raw.notRecvSince),
      sentSince: time(raw.sentSince),
      notSentSince: time(raw.notSentSince),
    },
    {
      sort: SORTS.find((s) => s === raw.sort) ?? "attention",
      view: raw.view === "board" ? "board" : "list",
    },
  );
}
