import { useCallback, useContext, useState, type ReactNode } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Dropdown } from "antd";
import dayjs from "dayjs";
import {
  Check,
  ChevronDown,
  List,
  ListChecks,
  LoaderCircle,
  MoreVertical,
  Plus,
  Settings,
  SquareKanban,
  Upload,
  Users,
} from "lucide-react";
import KeypadButton from "@/components/calls/KeypadButton";
import ContactList, {
  type ContactListRow,
} from "@/components/contacts/ContactList";
import { Btn } from "@/components/leads/LeadBits";
import type {
  OutcomeIntent,
  OutcomeSubmit,
} from "@/components/leads/OutcomeForm";
import { useLeadActions } from "@/components/leads/useLeadActions";
import ViewSwitch from "@/components/leads/ViewSwitch";
import SearchBar from "@/components/SearchBar";
import SectionHeader from "@/components/SectionHeader";
import { TickContext } from "@/contexts/useTick";
import { useIsMobile } from "@/hooks/useIsMobile";
import { useSearchText } from "@/hooks/useSearchText";
import { useTranslation } from "@/hooks/useTranslation";
import { useWorkspace } from "@/hooks/useWorkspace";
import { useCurrentAgent } from "@/queries/useAgents";
import { useCanCall } from "@/queries/useCalls";
import { useContactActivityMatch } from "@/queries/useContactActivity";
import { useCreateLead, type PipelineLead } from "@/queries/useLeads";
import { usePeople } from "@/queries/usePeople";
import { contactDisplayAddress } from "@/utils/ContactAddressUtils";
import { fill } from "@/utils/fill";
import { dueState, newPipeline, outcomePlan } from "@/utils/leads";
import {
  ARCHIVED_TAB,
  boardColumns,
  emptyPeopleFilter,
  peopleMatcher,
  peopleTabs,
  sectionLetter,
  sortPeople,
  type PeopleColumn,
  type PeopleFilter,
  type Person,
  type PersonSection,
} from "@/utils/people";
import {
  toPeopleSearch,
  type PeopleLook,
  type PeopleSearch,
} from "@/utils/peopleSearch";
import { isAdminRole } from "@/utils/roles";
import BulkBar from "./BulkBar";
import PeopleBoard from "./PeopleBoard";
import PeopleFilters from "./PeopleFilters";
import PersonCard, {
  CardFrame,
  type CardPlace,
  type CardTab,
} from "./PersonCard";
import PersonNext from "./PersonNext";
import StageTabs from "./StageTabs";
import { usePeopleColumns } from "./usePeopleColumns";

const COMPANY_TITLES: Partial<Record<PersonSection, string>> = {
  overdue: "Overdue",
  today: "Today",
  fresh: "New - not contacted yet",
  waiting: "Waiting more than a week",
  planned: "Planned for later",
  closed: "Already closed",
  none: "Not in the sales process",
};

const CLINIC_TITLES: Partial<Record<PersonSection, string>> = {
  session_today: "Sessions today",
  inquiries: "Inquiries waiting for an answer",
  no_report: "Sessions without a report",
  new_here: "New this week",
  no_session: "No upcoming session",
  session_planned: "Upcoming sessions",
  planned: "Inquiries with a next step",
  waiting: "Inquiries waiting more than a week",
  closed: "Not relevant",
  none: "No stage",
  archived: "Archived",
};

const HINTS: Partial<Record<PersonSection, string>> = {
  fresh: "The sooner you call, the better the odds of closing",
  no_report: "The recording is saved and still needs a report",
  new_here: "They have not booked a session yet",
};

const hasNextStep = (p: Person) => p.inCare || (!!p.lead && !!p.stage);

const HEADING_HEIGHT = 44;
const DONE_HEIGHT = 104;

function Empty({
  icon,
  title,
  body,
  children,
}: {
  icon?: ReactNode;
  title: string;
  body?: string;
  children?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-[8px] text-center px-[30px] py-[64px]">
      {icon && (
        <div className="w-[52px] h-[52px] rounded-full flex items-center justify-center bg-accent text-primary">
          {icon}
        </div>
      )}
      <div className="text-[17px] font-semibold">{title}</div>
      {body && <div className="text-[14px] text-muted-foreground">{body}</div>}
      {children && <div className="flex gap-[8px] mt-[8px]">{children}</div>}
    </div>
  );
}

function SectionTitle({
  title,
  count,
  hint,
  isLate,
  isOpen,
  onToggle,
  onSelect,
}: {
  title: string;
  count: number;
  hint?: string;
  isLate: boolean;
  /** Set for a section that folds. */
  isOpen?: boolean;
  onToggle: () => void;
  /** Offered while the section is folded and nobody in it can be ticked. */
  onSelect?: () => void;
}) {
  const { translate: t } = useTranslation();
  const text = (
    <span
      className={`text-[14px] font-semibold ${isLate ? "text-destructive" : "text-foreground"}`}
    >
      {title}
    </span>
  );
  const size = (
    <span className="text-[13px] text-muted-foreground">{count}</span>
  );

  return (
    <div className="h-full flex items-end gap-[8px] px-[10px] pb-[7px] whitespace-nowrap">
      {isOpen === undefined ? (
        <>
          {text}
          {size}
        </>
      ) : (
        <button
          type="button"
          aria-expanded={isOpen}
          onClick={onToggle}
          className="inline-flex items-center gap-[8px]"
        >
          <ChevronDown
            className={`w-[16px] h-[16px] text-muted-foreground transition-transform ${isOpen ? "" : "-rotate-90 rtl:rotate-90"}`}
          />
          {text}
          {size}
        </button>
      )}
      {onSelect && (
        <button
          type="button"
          className="text-[13px] text-primary hover:underline"
          onClick={onSelect}
        >
          {t("Select them")}
        </button>
      )}
      {hint && (
        <span className="hidden md:inline truncate text-[13px] text-muted-foreground">
          {hint}
        </span>
      )}
    </div>
  );
}

/** A lead to show in the form before it exists. Saving opens the real one, so
 *  closing the form leaves the person as they were. */
const draftLead = ({ contact }: Person): PipelineLead => {
  const now = dayjs();
  return {
    leadgen_id: "",
    contact_id: contact.id,
    created_time: now.toISOString(),
    platform: null,
    form_id: null,
    form_name: null,
    campaign_id: null,
    adset_id: null,
    ad_id: null,
    contact,
    pipeline: newPipeline(now),
  } as PipelineLead;
};

export default function PeoplePage({
  search,
  onSearch,
  personId,
  onOpen,
}: {
  search: PeopleSearch;
  onSearch: (search: PeopleSearch) => void;
  /** Whose card is open. */
  personId: string | null;
  /** Opens a card, or closes it. `force` leaves without asking about what was
   *  typed in the one open now. */
  onOpen: (personId: string | null, options?: { force?: boolean }) => void;
}) {
  const { translate: t } = useTranslation();
  const navigate = useNavigate();
  const isMobile = useIsMobile();
  const now = useContext(TickContext);
  const { terms } = useWorkspace();
  const { data: me } = useCurrentAgent();
  const canSetup = isAdminRole(me?.extra?.role);
  const { people, flow, isTherapy, isPending, isError, refetch } = usePeople();
  const hasKeypad = useCanCall() && !isTherapy;
  const createLead = useCreateLead();
  // Undoing after "save and next" goes back to whom it was about.
  const [savedFrom, setSavedFrom] = useState<string | null>(null);
  const actions = useLeadActions(flow, () => {
    if (savedFrom) onOpen(savedFrom);
    setSavedFrom(null);
  });
  const [showWaiting, setShowWaiting] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  /** A phone has no room for checkboxes until someone asks to select. */
  const [isSelecting, setIsSelecting] = useState(false);
  /** Board columns opened or closed by hand, by column. */
  const [columnsOpen, setColumnsOpen] = useState<Record<string, boolean>>({});
  /** What is being reported, by person: the card asked to open can have one
   *  while the one open now still waits to be saved or left. */
  const [reports, setReports] = useState<Record<string, OutcomeIntent>>({});
  const [cardTab, setCardTab] = useState<CardTab>("history");
  const [startError, setStartError] = useState<string | null>(null);
  /** The open person was worked on, so their place in the list may change. */
  const [isWorkedOn, setIsWorkedOn] = useState(false);
  const [shownId, setShownId] = useState(personId);
  if (shownId !== personId) {
    setShownId(personId);
    setIsWorkedOn(false);
    setStartError(null);
    const current = personId && reports[personId];
    setReports(current ? { [personId]: current } : {});
  }

  const [query, setQuery] = useSearchText(
    search.search ?? "",
    useCallback(
      (text: string) => onSearch({ ...search, search: text || undefined }),
      [onSearch, search],
    ),
  );

  const kind = { flow, isTherapy };
  const hasGroups = !!flow || isTherapy;
  const {
    sort: chosenSort = "attention",
    view: chosenView = "list",
    ...chosen
  } = search;
  const sort = hasGroups ? chosenSort : "name";
  const view = flow ? chosenView : "list";
  const isBoard = view === "board";
  const filter: PeopleFilter = {
    ...emptyPeopleFilter(),
    ...chosen,
    search: query,
    // A link to a stage that was since removed shows everyone.
    stage:
      (!isBoard &&
        peopleTabs([], kind).find((tab) => tab.id === search.stage)?.id) ||
      null,
    today: hasGroups && !!search.today,
  };
  const { match: activityMatch } = useContactActivityMatch(filter);
  const matching = peopleMatcher(people, filter, flow, activityMatch);

  const isNarrowed =
    Object.keys(
      toPeopleSearch(
        { ...filter, stage: null, today: false },
        { sort: "attention", view: "list" },
      ),
    ).length > 0;
  const isFiltered = isNarrowed || !!filter.stage || filter.today;

  const look: PeopleLook = { sort: chosenSort, view };

  function setFilter(next: PeopleFilter) {
    setQuery(next.search);
    onSearch(toPeopleSearch(next, look));
  }

  function clearSelection() {
    setSelected(new Set());
    setIsSelecting(false);
  }

  function setView(next: PeopleLook["view"]) {
    clearSelection();
    if (next === "board") {
      // The tab being looked at stays open as a column.
      setColumnsOpen(filter.stage ? { [filter.stage]: true } : {});
    }
    onSearch(
      toPeopleSearch({ ...filter, stage: null }, { ...look, view: next }),
    );
  }

  // The backlog stays in reach while working on today, as one folded line.
  const byAttention = sort === "attention" && hasGroups && !isBoard;
  const shown = sortPeople(
    filter.today && byAttention
      ? matching("today").filter((p) => p.needsToday || p.group === "waiting")
      : matching(),
    isBoard ? "attention" : sort,
    kind,
  );
  const board = isBoard ? boardColumns(shown, flow!) : [];
  const isColumnOpen = ({ id, isActive, people: found }: PeopleColumn) =>
    columnsOpen[id] ?? (isActive || (!!query.trim() && found.length > 0));
  const canFold =
    byAttention && !query && (filter.today || (!isNarrowed && !filter.stage));
  const foldWaiting = canFold && !showWaiting;
  const isDone = filter.today && !shown.some((p) => p.needsToday);

  const shownIds = new Set(shown.map((p) => p.id));
  const elsewhere = query.trim()
    ? peopleMatcher(
        people,
        { ...emptyPeopleFilter(), search: query },
        flow,
      )("stage").filter((p) => !shownIds.has(p.id))
    : [];
  function showElsewhere() {
    const areArchived = elsewhere.every((p) => p.tab === ARCHIVED_TAB);
    onSearch(
      toPeopleSearch(
        {
          ...emptyPeopleFilter(),
          search: query,
          stage: areArchived ? ARCHIVED_TAB : null,
        },
        // The board has no column for archived patients.
        areArchived ? { ...look, view: "list" } : look,
      ),
    );
  }
  const elsewhereText =
    elsewhere.length === 1
      ? t("The search found one more person elsewhere")
      : fill(t, "The search found {n} more people elsewhere", {
          n: elsewhere.length,
        });

  const elsewhereLine = (
    <div className="h-full flex items-center justify-center gap-[8px] text-[14px] text-muted-foreground">
      {elsewhereText}
      <button
        type="button"
        className="text-primary hover:underline"
        onClick={showElsewhere}
      >
        {t("Show")}
      </button>
    </div>
  );

  function setReport(id: string, intent: OutcomeIntent | null) {
    setReports(({ [id]: _, ...others }) =>
      intent ? { ...others, [id]: intent } : others,
    );
  }

  function openPerson(id: string | null, options?: { force?: boolean }) {
    if (id && id !== personId) setReport(id, null);
    actions.clearError();
    onOpen(id, options);
  }

  async function save(
    { id, lead }: Person,
    submit: OutcomeSubmit,
    suffix?: string,
  ) {
    if (id === personId) setIsWorkedOn(true);
    const isOpened = !lead;
    let leadId = lead?.leadgen_id;
    if (!leadId) {
      try {
        leadId = await createLead.mutateAsync(id);
      } catch (e) {
        actions.fail(e instanceof Error ? e.message : String(e));
        return false;
      }
    }
    setSavedFrom(null);
    const isSaved = await actions.submit(
      { leadgen_id: leadId, contact_id: id, isOpened },
      submit,
      suffix,
    );
    if (isSaved) setReport(id, null);
    return isSaved;
  }

  /** Saves at once when nothing is missing; otherwise the card asks for it. */
  async function pickStage(person: Person, toStage: string) {
    actions.clearError();
    const lead = person.lead ?? draftLead(person);
    const { fields, next } = lead.pipeline;
    const plan = outcomePlan(flow!, lead.pipeline, { toStage });
    const values = Object.fromEntries(
      plan.required.map((id) => [id, String(fields[id] ?? "").trim()]),
    );
    const isComplete =
      Object.values(values).every(Boolean) &&
      (!plan.needsNext || dueState(next, now) === "future");

    const isSaved =
      isComplete &&
      (await save(person, {
        toStage,
        fields: values,
        next: plan.needsNext ? next : null,
        note: "",
        sendTemplate: false,
      }));
    if (isSaved) return;
    setReport(person.id, { toStage });
    if (person.id !== personId) onOpen(person.id);
  }

  const columns = usePeopleColumns({
    people,
    flow,
    isTherapy,
    isMobile,
    onPickStage: (person, stageId) => void pickStage(person, stageId),
  });

  const rows: ContactListRow[] = [];
  if (isDone && shown.length > 0) {
    rows.push({
      kind: "heading",
      key: "done",
      height: DONE_HEIGHT,
      content: (
        <div className="h-full flex flex-col items-center justify-center text-center">
          <div className="text-[17px] font-semibold">
            {t("You are done for today")}
          </div>
          <div className="text-[14px] text-muted-foreground">
            {t("Nobody is waiting for you right now.")}
          </div>
        </div>
      ),
    });
  }
  const titles = isTherapy ? CLINIC_TITLES : COMPANY_TITLES;
  const waiting = shown.flatMap((p) => (p.section === "waiting" ? p.id : []));
  const sizes = new Map<PersonSection, number>();
  for (const p of shown) sizes.set(p.section, (sizes.get(p.section) ?? 0) + 1);
  let heading = "";
  for (const person of shown) {
    const { section, contact } = person;
    const isWaiting = section === "waiting";
    const next =
      sort === "name"
        ? sectionLetter(contact.name)
        : byAttention
          ? section
          : "";
    if (next !== heading) {
      heading = next;
      rows.push(
        sort === "name"
          ? { kind: "letter", key: `letter:${next}`, letter: next }
          : {
              kind: "heading",
              key: `heading:${section}`,
              height: HEADING_HEIGHT,
              content: (
                <SectionTitle
                  title={
                    section === "none" && isTherapy && !flow
                      ? t("No sessions yet")
                      : t(titles[section]!)
                  }
                  count={sizes.get(section)!}
                  hint={HINTS[section] && t(HINTS[section])}
                  isLate={section === "overdue"}
                  isOpen={isWaiting && canFold ? showWaiting : undefined}
                  onToggle={() => setShowWaiting(!showWaiting)}
                  onSelect={
                    isWaiting && foldWaiting && !isMobile
                      ? () => select(waiting)
                      : undefined
                  }
                />
              ),
            },
      );
    }
    if (isWaiting && foldWaiting) continue;
    rows.push({
      kind: "contact",
      key: person.id,
      contact,
      subtitle:
        isMobile && hasGroups && hasNextStep(person) ? (
          <PersonNext person={person} />
        ) : (
          (contactDisplayAddress(contact) ?? t("No address"))
        ),
    });
  }
  if (elsewhere.length && shown.length) {
    rows.push({
      kind: "heading",
      key: "elsewhere",
      height: HEADING_HEIGHT + 12,
      content: elsewhereLine,
    });
  }

  const rowIds = rows.flatMap((row) => (row.kind === "contact" ? row.key : []));
  const order = isBoard
    ? board.filter(isColumnOpen).flatMap((c) => c.people.map((p) => p.id))
    : rowIds;
  const index = personId ? order.indexOf(personId) : -1;
  const scope = JSON.stringify([filter, look]);
  const around = { prev: order[index - 1], next: order[index + 1] };
  // Working on someone can move them down the list or off it. The arrows then
  // go on from where they were, not from where they landed.
  const [spot, setSpot] = useState({ personId, scope, index, ...around });
  const isSpot = spot.personId === personId && spot.scope === scope;
  const hasMoved =
    isSpot &&
    spot.index >= 0 &&
    (index < 0 ||
      (isWorkedOn && around.prev !== spot.prev && around.next !== spot.next));
  if (
    !hasMoved &&
    (!isSpot ||
      spot.index !== index ||
      around.prev !== spot.prev ||
      around.next !== spot.next)
  )
    setSpot({ personId, scope, index, ...around });

  const others = hasMoved ? order.filter((id) => id !== personId) : order;
  const place: CardPlace | null =
    spot.index < 0
      ? null
      : {
          position: hasMoved ? null : index + 1,
          total: order.length,
          previous: others[spot.index - 1] ?? null,
          next: others[hasMoved ? spot.index : index + 1] ?? null,
        };
  const person = people.find((p) => p.id === personId);

  // Archived patients are only restored, one at a time from their card.
  const canSelect = !isBoard && filter.stage !== ARCHIVED_TAB;
  const ticked = canSelect
    ? people.filter((p) => selected.has(p.id) && p.tab !== ARCHIVED_TAB)
    : [];
  const isTicking =
    canSelect && (ticked.length > 0 || (isMobile && isSelecting));
  const areAllTicked =
    rowIds.length > 0 && rowIds.every((id) => selected.has(id));

  function toggle(id: string) {
    setSelected((ids) => {
      const next = new Set(ids);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }

  function select(ids: string[]) {
    setSelected(new Set([...selected, ...ids]));
  }

  function toggleAll() {
    if (!areAllTicked) return select(rowIds);
    const shownRows = new Set(rowIds);
    setSelected(new Set([...selected].filter((id) => !shownRows.has(id))));
  }

  /** Whom "save and next" goes to. Today's work ends with today's people
   *  instead of running on into the ones planned for later. */
  function personAfter(current: Person) {
    const nextId = place?.next ?? null;
    if (!byAttention || !current.needsToday) return { nextId };
    if (people.find((p) => p.id === nextId)?.needsToday) return { nextId };

    const left = matching("today").filter(
      (p) => p.needsToday && p.id !== current.id,
    ).length;
    return {
      nextId: null,
      message: left
        ? fill(t, "{n} left for today", { n: left })
        : t("You are done for today"),
    };
  }

  async function saveReport(
    current: Person,
    submit: OutcomeSubmit,
    follow: false | "go" | "ask",
  ) {
    const after = follow ? personAfter(current) : null;
    const isSaved = await save(current, submit, after?.message);
    if (isSaved && after) {
      setSavedFrom(current.id);
      onOpen(after.nextId, { force: follow === "go" });
    }
    return isSaved;
  }

  async function start(current: Person) {
    setStartError(null);
    try {
      await createLead.mutateAsync(current.id);
    } catch (e) {
      setStartError(e instanceof Error ? e.message : String(e));
    }
  }

  const openImport = () => void navigate({ to: "/contacts/import" });
  const openNew = () => void navigate({ to: "/contacts/new" });

  const searchBar = (
    <SearchBar
      value={query}
      onChange={setQuery}
      placeholder={t("Search by name, phone, email...")}
      className={
        isMobile
          ? "grow min-w-0 flex"
          : "w-[120px] @min-[620px]:w-[180px] @min-[900px]:w-[300px]"
      }
    />
  );

  const viewSwitch = flow && (
    <ViewSwitch
      views={[
        { id: "list", Icon: List, label: t("List") },
        { id: "board", Icon: SquareKanban, label: t("Board") },
      ]}
      view={view}
      onView={setView}
      labelClassName="hidden @min-[620px]:inline"
    />
  );

  const empty = elsewhere.length ? (
    <Empty title={t("No results here")} body={elsewhereText}>
      <Btn onClick={showElsewhere}>{t("Show results")}</Btn>
    </Empty>
  ) : isDone && !isNarrowed ? (
    <Empty
      icon={<Check className="w-[24px] h-[24px]" />}
      title={t("You are done for today")}
      body={t("Nobody is waiting for you right now.")}
    >
      <Btn onClick={() => setFilter({ ...filter, today: false })}>
        {t("Show everyone")}
      </Btn>
    </Empty>
  ) : (
    <Empty
      title={t("No results")}
      body={isNarrowed ? t("Try removing some of the filters.") : undefined}
    >
      {isFiltered && (
        <Btn onClick={() => setFilter(emptyPeopleFilter())}>
          {t("Show everyone")}
        </Btn>
      )}
    </Empty>
  );

  return (
    <div className="h-full flex relative">
      <div className="@container grow min-w-0 flex flex-col">
        <SectionHeader
          title={terms.people}
          hideBackButton
          action={
            <div className="flex items-center gap-[8px]">
              {!isMobile && searchBar}
              {!isMobile && viewSwitch}
              {hasKeypad && <KeypadButton />}
              <Dropdown
                trigger={["click"]}
                menu={{
                  items: [
                    {
                      key: "import",
                      label: t("Import contacts"),
                      icon: <Upload className="w-[15px] h-[15px]" />,
                      onClick: openImport,
                    },
                    ...(isMobile && canSelect && rowIds.length > 0
                      ? [
                          {
                            key: "select",
                            label: t("Select people"),
                            icon: <ListChecks className="w-[15px] h-[15px]" />,
                            onClick: () => setIsSelecting(true),
                          },
                        ]
                      : []),
                    ...(canSetup
                      ? [
                          {
                            key: "setup",
                            label: flow ? t("Edit stages") : t("Set up stages"),
                            icon: <Settings className="w-[15px] h-[15px]" />,
                            onClick: () =>
                              void navigate({ to: "/leads/setup" }),
                          },
                        ]
                      : []),
                  ],
                }}
              >
                <button
                  type="button"
                  className="w-[36px] h-[36px] rounded-[10px] flex items-center justify-center border border-border text-tonal-foreground hover:bg-accent"
                  title={t("Options")}
                >
                  <MoreVertical className="w-[17px] h-[17px]" />
                </button>
              </Dropdown>
              <button
                type="button"
                className="btn-gradient h-[36px] rounded-full flex items-center justify-center gap-[7px] text-[14px] font-semibold ps-[12px] pe-[15px]"
                title={terms.newPerson}
                aria-label={terms.newPerson}
                onClick={openNew}
              >
                <Plus className="w-[17px] h-[17px]" />
                {t("Add")}
              </button>
            </div>
          }
        />

        {isPending ? (
          <div className="grow flex items-center justify-center">
            <LoaderCircle className="w-8 h-8 animate-spin text-primary" />
          </div>
        ) : isError ? (
          <Empty
            title={t("The list could not be loaded")}
            body={t("Check your connection and try again.")}
          >
            <Btn onClick={() => void refetch()}>{t("Try again")}</Btn>
          </Empty>
        ) : people.length === 0 ? (
          <Empty
            icon={<Users className="w-[24px] h-[24px]" />}
            title={t("Nobody is here yet")}
            body={t(
              "People who write to you or fill in a form will appear here. You can also add them yourself.",
            )}
          >
            <Btn onClick={openImport}>{t("Import contacts")}</Btn>
            <Btn kind="primary" onClick={openNew}>
              {terms.newPerson}
            </Btn>
          </Empty>
        ) : (
          <>
            {isMobile && (
              <div className="shrink-0 flex items-center gap-[8px] px-[20px] pb-[8px]">
                {searchBar}
                {viewSwitch}
              </div>
            )}
            {hasGroups && !isBoard && (
              <StageTabs
                tabs={peopleTabs(matching("stage"), kind)}
                active={filter.stage}
                hasFlow={!!flow}
                onChange={(stage) => setFilter({ ...filter, stage })}
              />
            )}
            {isTicking ? (
              <BulkBar
                chosen={ticked}
                hiddenCount={
                  ticked.filter((p) => !rowIds.includes(p.id)).length
                }
                flow={flow}
                isTherapy={isTherapy}
                onSelectAll={
                  isMobile && !areAllTicked ? () => select(rowIds) : undefined
                }
                onClear={clearSelection}
                onRemoved={(ids) => {
                  if (personId && ids.includes(personId)) {
                    openPerson(null, { force: true });
                  }
                }}
                notify={actions.notify}
              />
            ) : (
              <PeopleFilters
                filter={filter}
                onChange={(patch) => setFilter({ ...filter, ...patch })}
                onClear={() => setFilter(emptyPeopleFilter())}
                isFiltered={isFiltered}
                people={people}
                matching={matching}
                flow={flow}
                todayCount={
                  hasGroups
                    ? matching("today").filter((p) => p.needsToday).length
                    : null
                }
                sort={sort}
                onSort={
                  hasGroups && !isBoard
                    ? (next) =>
                        onSearch(
                          toPeopleSearch(filter, { ...look, sort: next }),
                        )
                    : undefined
                }
              />
            )}
            {isBoard && shown.length > 0 && elsewhere.length > 0 && (
              <div className="shrink-0 pb-[10px]">{elsewhereLine}</div>
            )}
            {isBoard && shown.length > 0 ? (
              <PeopleBoard
                columns={board}
                isOpen={isColumnOpen}
                onToggle={(column) =>
                  setColumnsOpen({
                    ...columnsOpen,
                    [column.id]: !isColumnOpen(column),
                  })
                }
                flow={flow!}
                activeId={personId}
                onOpen={openPerson}
                onMove={(id, stageId) => {
                  const moved = people.find((p) => p.id === id);
                  if (moved && moved.tab !== stageId) {
                    void pickStage(moved, stageId);
                  }
                }}
              />
            ) : (
              <ContactList
                rows={rows}
                columns={columns}
                dense={!isMobile}
                nameLabel={isMobile ? undefined : t("Name")}
                scrollResetKey={scope}
                activeKey={personId}
                selectedKeys={
                  canSelect && (!isMobile || isTicking) ? selected : undefined
                }
                onToggle={toggle}
                onToggleAll={canSelect ? toggleAll : undefined}
                onOpen={isMobile && isTicking ? undefined : openPerson}
                empty={empty}
              />
            )}
          </>
        )}
      </div>

      {personId && !isPending && !isError && (
        <CardFrame
          place={place}
          onGo={openPerson}
          onClose={() => openPerson(null)}
        >
          {person ? (
            <PersonCard
              key={person.id}
              person={person}
              lead={person.lead ?? draftLead(person)}
              flow={flow}
              isTherapy={isTherapy}
              intent={reports[person.id] ?? null}
              onIntent={(intent) => {
                actions.clearError();
                setReport(person.id, intent);
              }}
              onPickStage={(stageId) => void pickStage(person, stageId)}
              onStart={() => void start(person)}
              startError={startError}
              canFollow={!!place?.next || (byAttention && person.needsToday)}
              onSave={(submit, follow) => saveReport(person, submit, follow)}
              onSnooze={(next) => {
                setIsWorkedOn(true);
                if (person.lead) actions.snooze(person.lead, next);
              }}
              isSaving={createLead.isPending || actions.saving}
              error={actions.error}
              tab={cardTab}
              onTab={setCardTab}
              onMerged={(survivorId) => openPerson(survivorId, { force: true })}
              onDeleted={() => openPerson(null, { force: true })}
            />
          ) : (
            <Empty
              title={t("This person is not here anymore")}
              body={t(
                "They may have been deleted, or belong to another business.",
              )}
            />
          )}
        </CardFrame>
      )}
      {actions.toast}
    </div>
  );
}
