import { useCallback, useContext, useState, type ReactNode } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Dropdown } from "antd";
import {
  Check,
  ChevronDown,
  LoaderCircle,
  MoreVertical,
  Plus,
  Settings,
  Upload,
  Users,
} from "lucide-react";
import KeypadButton from "@/components/calls/KeypadButton";
import ContactList, {
  type ContactListRow,
} from "@/components/contacts/ContactList";
import { Btn } from "@/components/leads/LeadBits";
import LeadPanel from "@/components/leads/LeadPanel";
import type { OutcomeSubmit } from "@/components/leads/OutcomeForm";
import { useLeadActions } from "@/components/leads/useLeadActions";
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
import { dueState, outcomePlan } from "@/utils/leads";
import {
  ARCHIVED_TAB,
  emptyPeopleFilter,
  peopleMatcher,
  peopleTabs,
  sectionLetter,
  sortPeople,
  type PeopleFilter,
  type Person,
  type PersonSection,
} from "@/utils/people";
import { toPeopleSearch, type PeopleSearch } from "@/utils/peopleSearch";
import { isAdminRole } from "@/utils/roles";
import PeopleFilters from "./PeopleFilters";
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

type Move = { lead: PipelineLead; toStage: string };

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
}: {
  title: string;
  count: number;
  hint?: string;
  isLate: boolean;
  /** Set for a section that folds. */
  isOpen?: boolean;
  onToggle: () => void;
}) {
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
  const now = new Date().toISOString();
  return {
    leadgen_id: "",
    contact_id: contact.id,
    created_time: now,
    platform: null,
    form_id: null,
    form_name: null,
    campaign_id: null,
    adset_id: null,
    ad_id: null,
    contact,
    pipeline: {
      stage: null,
      phase: "new",
      stage_since: now,
      closed_at: null,
      attempts: 0,
      next: null,
      fields: {},
      answers: {},
    },
  } as PipelineLead;
};

export default function PeoplePage({
  search,
  onSearch,
}: {
  search: PeopleSearch;
  onSearch: (search: PeopleSearch) => void;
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
  const actions = useLeadActions(flow);
  const [showWaiting, setShowWaiting] = useState(false);
  const [move, setMove] = useState<Move | null>(null);

  const [query, setQuery] = useSearchText(
    search.search ?? "",
    useCallback(
      (text: string) => onSearch({ ...search, search: text || undefined }),
      [onSearch, search],
    ),
  );

  const kind = { flow, isTherapy };
  const hasGroups = !!flow || isTherapy;
  const { sort: chosenSort = "attention", ...chosen } = search;
  const sort = hasGroups ? chosenSort : "name";
  const filter: PeopleFilter = {
    ...emptyPeopleFilter(),
    ...chosen,
    search: query,
    // A link to a stage that was since removed shows everyone.
    stage:
      peopleTabs([], kind).find((tab) => tab.id === search.stage)?.id ?? null,
    today: hasGroups && !!search.today,
  };
  const { match: activityMatch } = useContactActivityMatch(filter);
  const matching = peopleMatcher(people, filter, flow, activityMatch);

  const isNarrowed =
    Object.keys(
      toPeopleSearch({ ...filter, stage: null, today: false }, "attention"),
    ).length > 0;
  const isFiltered = isNarrowed || !!filter.stage || filter.today;

  function setFilter(next: PeopleFilter) {
    setQuery(next.search);
    onSearch(toPeopleSearch(next, sort));
  }

  // The backlog stays in reach while working on today, as one folded line.
  const byAttention = sort === "attention" && hasGroups;
  const shown = sortPeople(
    filter.today && byAttention
      ? matching("today").filter((p) => p.needsToday || p.group === "waiting")
      : matching(),
    sort,
    kind,
  );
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
  const showElsewhere = () =>
    setFilter({
      ...emptyPeopleFilter(),
      search: query,
      stage: elsewhere.every((p) => p.tab === ARCHIVED_TAB)
        ? ARCHIVED_TAB
        : null,
    });
  const elsewhereText =
    elsewhere.length === 1
      ? t("The search found one more person elsewhere")
      : fill(t, "The search found {n} more people elsewhere", {
          n: elsewhere.length,
        });

  async function save(lead: PipelineLead, submit: OutcomeSubmit) {
    let leadId = lead.leadgen_id;
    if (!leadId) {
      try {
        leadId = await createLead.mutateAsync(lead.contact_id!);
      } catch (e) {
        actions.fail(e instanceof Error ? e.message : String(e));
        return false;
      }
    }
    const saved = await actions.submit(
      { leadgen_id: leadId, contact_id: lead.contact_id },
      submit,
    );
    if (saved) setMove(null);
    return saved;
  }

  /** Saves at once when nothing is missing; otherwise asks for it. */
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
      (await save(lead, {
        toStage,
        fields: values,
        next: plan.needsNext ? next : null,
        note: "",
        sendTemplate: false,
      }));
    if (!isSaved) setMove({ lead, toStage });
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
      content: (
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
      ),
    });
  }

  const openImport = () => void navigate({ to: "/contacts/import" });
  const openNew = () => void navigate({ to: "/contacts/new" });

  const searchBar = (
    <SearchBar
      value={query}
      onChange={setQuery}
      placeholder={t("Search by name, phone, email...")}
      className={isMobile ? "px-[20px] pb-[8px] flex shrink-0" : "w-[340px]"}
    />
  );

  return (
    <div className="h-full flex flex-col relative">
      <SectionHeader
        title={terms.people}
        action={
          <div className="flex items-center gap-[8px]">
            {!isMobile && searchBar}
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
                  ...(canSetup
                    ? [
                        {
                          key: "setup",
                          label: flow ? t("Edit stages") : t("Set up stages"),
                          icon: <Settings className="w-[15px] h-[15px]" />,
                          onClick: () => void navigate({ to: "/leads/setup" }),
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
          {isMobile && searchBar}
          {hasGroups && (
            <StageTabs
              tabs={peopleTabs(matching("stage"), kind)}
              active={filter.stage}
              hasFlow={!!flow}
              onChange={(stage) => setFilter({ ...filter, stage })}
            />
          )}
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
              hasGroups
                ? (next) => onSearch(toPeopleSearch(filter, next))
                : undefined
            }
          />
          <ContactList
            rows={rows}
            columns={columns}
            dense={!isMobile}
            nameLabel={isMobile ? undefined : t("Name")}
            scrollResetKey={JSON.stringify([filter, sort])}
            onOpen={(contactId) =>
              void navigate({
                to: "/contacts/$contactId",
                params: { contactId },
              })
            }
            empty={
              elsewhere.length ? (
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
                  body={
                    isNarrowed
                      ? t("Try removing some of the filters.")
                      : undefined
                  }
                >
                  {isFiltered && (
                    <Btn onClick={() => setFilter(emptyPeopleFilter())}>
                      {t("Show everyone")}
                    </Btn>
                  )}
                </Empty>
              )
            }
          />
        </>
      )}

      {move && flow && (
        <>
          <div
            className="absolute inset-0 z-20 bg-black/20"
            onClick={() => setMove(null)}
          />
          <div className="absolute inset-y-0 end-0 z-30 w-[min(720px,100%)] shadow-2xl">
            <LeadPanel
              flow={flow}
              lead={move.lead}
              queueMode={false}
              initialIntent={{ toStage: move.toStage }}
              onClose={() => setMove(null)}
              saving={createLead.isPending || actions.saving}
              error={actions.error}
              onSubmit={save}
              onSnooze={actions.snooze}
            />
          </div>
        </>
      )}
      {actions.toast}
    </div>
  );
}
