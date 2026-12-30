import PageLoader from "@/components/PageLoader";
import {
  startTransition,
  useCallback,
  useOptimistic,
  useState,
  type ComponentProps,
} from "react";
import { useNavigate } from "@tanstack/react-router";
import { Dropdown } from "antd";
import {
  Check,
  ChevronDown,
  List,
  ListChecks,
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
import type { OutcomeSubmit } from "@/components/leads/OutcomeForm";
import ViewSwitch from "@/components/leads/ViewSwitch";
import SearchBar from "@/components/SearchBar";
import SectionHeader from "@/components/SectionHeader";
import SidePanel, { type PanelPlace } from "@/components/SidePanel";
import { useAssignees } from "@/hooks/useAssignees";
import { useIsMobile } from "@/hooks/useIsMobile";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { useSearchText } from "@/hooks/useSearchText";
import { useTranslation } from "@/hooks/useTranslation";
import { useWorkspace } from "@/hooks/useWorkspace";
import { useCurrentAgent } from "@/queries/useAgents";
import { useCanCall } from "@/queries/useCalls";
import { useContactActivityMatch } from "@/queries/useContactActivity";
import { useUpdateLeadFields } from "@/queries/useLeads";
import { usePeople } from "@/queries/usePeople";
import useBoundStore from "@/stores/useBoundStore";
import { contactDisplayAddress } from "@/utils/ContactAddressUtils";
import { dealFields } from "@/utils/deals";
import { fill } from "@/utils/fill";
import { stageOf } from "@/utils/leads";
import {
  ARCHIVED_TAB,
  boardColumns,
  emptyPeopleFilter,
  NO_ONE,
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
import { DealLine } from "./DealStatus";
import Empty from "./Empty";
import PeopleBoard from "./PeopleBoard";
import PeopleFilters from "./PeopleFilters";
import { useOpenPatientScreen, type PatientScreen } from "./patientScreen";
import PatientScreens, { AskAi } from "./PatientScreens";
import PersonChat from "./PersonChat";
import PersonNext from "./PersonNext";
import PersonPanel from "./PersonPanel";
import { useChatPerson, usePersonThread } from "./personThread";
import SetupInvite from "./SetupInvite";
import StageTabs from "./StageTabs";
import { usePeopleColumns } from "./usePeopleColumns";
import { usePersonWork, type OpenOptions } from "./usePersonWork";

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
  no_report: "Reports to finish",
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
  no_report: "Left to approve or to write",
  new_here: "They have not booked a session yet",
};

const hasNextStep = (p: Person) => p.inCare || (!!p.lead && !!p.stage);

const HEADING_HEIGHT = 44;
const DONE_HEIGHT = 104;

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
      className={`text-[14px] font-semibold ${isLate ? "text-destructive" : "text-foreground solid:text-primary"} solid:text-[15px] solid:font-bold`}
    >
      {title}
    </span>
  );
  const size = (
    <span
      className={`text-[13px] text-muted-foreground solid:rounded-full solid:px-[8px] solid:font-semibold ${
        isLate
          ? "solid:bg-destructive solid:text-on-color"
          : "solid:bg-tonal solid:text-tonal-foreground"
      }`}
    >
      {count}
    </span>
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
          className="tap-area inline-flex items-center gap-[8px]"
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

/** Shows each letter at once, while the list of thousands catches up. */
function ListSearch({
  value,
  onChange,
  ...props
}: ComponentProps<typeof SearchBar>) {
  const [text, setText] = useOptimistic(value);

  return (
    <SearchBar
      {...props}
      value={text}
      onChange={(next) =>
        startTransition(() => {
          setText(next);
          onChange(next);
        })
      }
    />
  );
}

export default function PeoplePage({
  search,
  onSearch,
  personId,
  screen: requestedScreen,
  onOpen,
  onTalk,
}: {
  search: PeopleSearch;
  onSearch: (search: PeopleSearch) => void;
  /** Whose card is open. */
  personId: string | null;
  /** What is open about that person in the list's place. */
  screen: PatientScreen | null;
  /** Opens a card, or closes it. `force` leaves without asking about what was
   *  typed in the one open now. */
  onOpen: (personId: string | null, options?: OpenOptions) => void;
  /** Shows a chat in place of the list, or the list again. */
  onTalk: (threadKey: string | null, options: { keepsCard: boolean }) => void;
}) {
  const { translate: t } = useTranslation();
  const navigate = useNavigate();
  const isMobile = useIsMobile();
  const { terms } = useWorkspace();
  const { data: me } = useCurrentAgent();
  const canSetup = isAdminRole(me?.extra?.role);
  const { people, flow, isTherapy, isPending, isError, refetch } = usePeople();
  const hasKeypad = useCanCall() && !isTherapy;
  const isNarrow = useMediaQuery("(max-width: 1023px)");
  const hasRoomToWiden = useMediaQuery("(min-width: 1200px)");
  const isTalking = useBoundStore((state) => !!state.ui.activeThreadKey);
  const chatPerson = useChatPerson(people);
  // Recording and reports are a clinic's.
  const person = people.find((p) => p.id === personId);
  const screen = isTherapy && (person || isPending) ? requestedScreen : null;
  const isListCovered = isTalking || !!screen;
  const canWiden = hasRoomToWiden && !isListCovered;
  const prefersWide = useBoundStore((state) => state.ui.isCardWide);
  const setCardWide = useBoundStore((state) => state.ui.setCardWide);
  const isCardWide = canWiden && prefersWide && !!personId;
  /** The list has the width of a phone, and is laid out like on one. */
  const isCompact = isMobile || isCardWide;
  const openScreen = useOpenPatientScreen();
  const { findThread } = usePersonThread(isTherapy);
  const work = usePersonWork({ flow, personId, onOpen: goTo });
  const updateFields = useUpdateLeadFields();
  const [showWaiting, setShowWaiting] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  /** A phone has no room for checkboxes until someone asks to select. */
  const [isSelecting, setIsSelecting] = useState(false);
  /** Board columns opened or closed by hand, by column. */
  const [columnsOpen, setColumnsOpen] = useState<Record<string, boolean>>({});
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
  const sort = !hasGroups && chosenSort === "attention" ? "name" : chosenSort;
  const view = flow ? chosenView : "list";
  const isBoard = view === "board" && !isCardWide;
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
  const { assigneeOf } = useAssignees();
  const assigneeIdOf = (contact: Person["contact"]) =>
    assigneeOf(contact.assigned_to)?.id ?? NO_ONE;
  const matching = peopleMatcher(
    people,
    filter,
    flow,
    activityMatch,
    assigneeIdOf,
  );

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

  function openPerson(id: string | null, options?: OpenOptions) {
    work.reset(id);
    void goTo(id, options);
  }

  async function goTo(id: string | null, options?: OpenOptions) {
    const next = people.find((p) => p.id === id);
    if (!isTalking || !next || next === chatPerson) return onOpen(id, options);

    // The chat goes along to the next person.
    const thread = await findThread(next).catch(() => null);
    onOpen(id, { ...options, thread });
  }

  const deal = dealFields(flow);
  const columns = usePeopleColumns({
    people,
    flow,
    isTherapy,
    isMobile: isCompact,
    showsDeals: stageOf(flow, filter.stage)?.phase === "won",
    onPickStage: (person, stageId) => void work.pickStage(person, stageId),
    onDealStatus: (leadId, fieldId, value) =>
      updateFields.mutate(
        { leadId, fields: { [fieldId]: value } },
        {
          onError: () => work.notify(t("Could not save. Please try again.")),
        },
      ),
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
                    isWaiting && foldWaiting && !isCompact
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
        isCompact && hasGroups && hasNextStep(person) ? (
          deal && person.stage?.phase === "won" ? (
            <DealLine person={person} deal={deal} />
          ) : (
            <PersonNext person={person} />
          )
        ) : (
          // Reads in its own direction, so a long one is cut at its end.
          <span
            dir="auto"
            className="inline-block align-top max-w-full truncate"
          >
            {contactDisplayAddress(contact) ?? t("No address")}
          </span>
        ),
      badge: isCompact && columns[0]?.render(person.id),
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
      (work.isWorkedOn &&
        around.prev !== spot.prev &&
        around.next !== spot.next));
  if (
    !hasMoved &&
    (!isSpot ||
      spot.index !== index ||
      around.prev !== spot.prev ||
      around.next !== spot.next)
  )
    setSpot({ personId, scope, index, ...around });

  const others = hasMoved ? order.filter((id) => id !== personId) : order;
  const place: PanelPlace | null =
    spot.index < 0
      ? null
      : {
          position: hasMoved ? null : index + 1,
          total: order.length,
          previous: others[spot.index - 1] ?? null,
          next: others[hasMoved ? spot.index : index + 1] ?? null,
        };

  const isAskingSession = screen?.kind === "report" && !!screen.ai;
  const isCardHidden = !!person && !!screen && (isNarrow || isAskingSession);

  function closeSessionAi() {
    if (personId && screen?.kind === "report") {
      openScreen(personId, { ...screen, ai: false }, { replace: true });
    }
  }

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
    const isSaved = await work.save(current, submit, after?.message);
    if (isSaved && after) {
      work.setSavedFrom(current.id);
      openPerson(after.nextId, { force: follow === "go" });
    }
    return isSaved;
  }

  const openImport = () => void navigate({ to: "/contacts/import" });
  const openNew = () => void navigate({ to: "/contacts/new" });

  const searchBar = (
    <ListSearch
      value={query}
      onChange={setQuery}
      placeholder={t("Search by name, phone, email...")}
      className={
        isCompact
          ? "grow min-w-0 flex"
          : "w-[120px] @min-[620px]:w-[180px] @min-[900px]:w-[300px]"
      }
    />
  );

  const viewSwitch = flow && !isCardWide && (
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
      {/* Kept in place while a chat covers it, so it does not lose its spot. */}
      <div
        inert={isListCovered}
        className={`@container min-w-0 flex flex-col ${
          isListCovered
            ? "opacity-0 absolute inset-y-0 start-0 w-full"
            : isCardWide
              ? "w-[340px] shrink-0"
              : "grow"
        }`}
      >
        <SectionHeader
          title={terms.people}
          hideBackButton
          action={
            <div className="flex items-center gap-[8px]">
              {!isCompact && searchBar}
              {!isCompact && viewSwitch}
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
                              void navigate({ to: "/contacts/setup" }),
                          },
                        ]
                      : []),
                  ],
                }}
              >
                <button
                  type="button"
                  className="w-[36px] h-[36px] rounded-[10px] flex items-center justify-center border border-border text-tonal-foreground solid:border-primary solid:bg-background hover:bg-accent"
                  title={t("Options")}
                >
                  <MoreVertical className="w-[17px] h-[17px]" />
                </button>
              </Dropdown>
              <button
                type="button"
                className="btn-gradient header-action"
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
          <PageLoader />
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
            {isCompact && (
              <div className="shrink-0 flex items-center gap-[8px] px-[20px] pt-[12px] pb-[4px]">
                {searchBar}
                {viewSwitch}
              </div>
            )}
            {hasGroups && !isBoard && (
              <StageTabs
                // Drawn anew when it gets narrow, so the chosen tab is in view.
                key={isCompact ? "compact" : "full"}
                tabs={peopleTabs(matching("stage"), kind)}
                active={filter.stage}
                hasFlow={!!flow}
                onChange={(stage) => setFilter({ ...filter, stage })}
              />
            )}
            {isTherapy && !flow && canSetup && <SetupInvite />}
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
                notify={work.notify}
              />
            ) : (
              <PeopleFilters
                filter={filter}
                onChange={(patch) => setFilter({ ...filter, ...patch })}
                onClear={() => setFilter(emptyPeopleFilter())}
                isFiltered={isFiltered}
                people={people}
                matching={matching}
                assigneeIdOf={assigneeIdOf}
                flow={flow}
                isTherapy={isTherapy}
                todayCount={
                  hasGroups
                    ? matching("today").filter((p) => p.needsToday).length
                    : null
                }
                isCompact={isCompact}
                sort={sort}
                onSort={
                  !isBoard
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
                onOpen={(id) => openPerson(id)}
                onMove={(id, stageId) => {
                  const moved = people.find((p) => p.id === id);
                  if (moved && moved.tab !== stageId) {
                    void work.pickStage(moved, stageId);
                  }
                }}
              />
            ) : (
              <ContactList
                tableId="people"
                rows={rows}
                columns={isCompact ? undefined : columns}
                dense={!isCompact}
                nameLabel={isCompact ? undefined : t("Name")}
                scrollResetKey={scope}
                activeKey={personId}
                selectedKeys={
                  canSelect && (!isCompact || isTicking) ? selected : undefined
                }
                onToggle={toggle}
                onToggleAll={canSelect ? toggleAll : undefined}
                onOpen={
                  isMobile && isTicking ? undefined : (id) => openPerson(id)
                }
                empty={empty}
              />
            )}
          </>
        )}
      </div>

      {screen && person && (
        <PatientScreens
          person={person}
          screen={screen}
          onBack={() => openScreen(person.id, null, { replace: true })}
          onCardTab={(tab) => {
            work.setTab(tab);
            // A phone shows one at a time.
            if (isNarrow) openScreen(person.id, null, { replace: true });
          }}
          notify={work.notify}
        />
      )}

      {isTalking && !screen && (
        <PersonChat
          person={chatPerson}
          flow={flow}
          isTherapy={isTherapy}
          isCardOpen={!!personId && personId === chatPerson?.id}
          onOpenPerson={(id) => openPerson(id === personId ? null : id)}
          onPickStage={(chosen, stageId) =>
            void work.pickStage(chosen, stageId)
          }
          onBack={() => onTalk(null, { keepsCard: !isNarrow })}
        />
      )}

      {personId && !isPending && !isError && (
        // Hidden rather than closed, so what was typed in it stays.
        <div className={isCardHidden ? "hidden" : "contents"}>
          <PersonPanel
            person={person}
            flow={flow}
            isTherapy={isTherapy}
            work={work}
            place={place}
            canFollow={
              !!place?.next || (byAttention && !!person && person.needsToday)
            }
            onSave={saveReport}
            onOpen={(id, options) => openPerson(id, options)}
            isTalking={isTalking && !isNarrow}
            isWide={isCardWide}
            onWide={canWiden ? setCardWide : undefined}
            screen={person && screen}
            onOpenThread={(thread) => onTalk(thread, { keepsCard: !isNarrow })}
          />
        </div>
      )}
      {isAskingSession && person && (
        <SidePanel label={t("Contact card")} isFlush>
          <AskAi
            person={person}
            reportId={screen.reportId}
            onClose={closeSessionAi}
            onCardTab={(tab) => {
              work.setTab(tab);
              closeSessionAi();
            }}
          />
        </SidePanel>
      )}
      {work.toast}
    </div>
  );
}
