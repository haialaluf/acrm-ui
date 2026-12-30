import dayjs from "dayjs";
import type { ContactColumn } from "@/components/contacts/ContactList";
import { useFormatAgo } from "@/components/leads/LeadBits";
import { useAssignees } from "@/hooks/useAssignees";
import { useTranslation } from "@/hooks/useTranslation";
import { useWorkspace } from "@/hooks/useWorkspace";
import { useSourceLabel } from "@/queries/useContactSources";
import type { LeadFlow } from "@/supabase/client";
import { stageOf } from "@/utils/leads";
import {
  ARCHIVED_TAB,
  columnField,
  dealStatus,
  fieldText,
  type Person,
} from "@/utils/people";
import { dealFields } from "@/utils/deals";
import AssigneePicker from "./AssigneePicker";
import DealStatus, { DealStatusPill } from "./DealStatus";
import PersonNext from "./PersonNext";
import StagePicker from "./StagePicker";

/** The list's columns after the name, as many as fit beside an open card. A
 *  phone has room for one: the stage, or when they came in without stages. */
export function usePeopleColumns({
  people,
  flow,
  isTherapy,
  isMobile,
  showsDeals,
  onPickStage,
  onDealStatus,
}: {
  people: Person[];
  flow: LeadFlow | null;
  isTherapy: boolean;
  isMobile: boolean;
  /** Only closed deals are listed: what they are worth and what is left to do,
   *  in place of a next step. */
  showsDeals: boolean;
  onPickStage: (person: Person, stageId: string) => void;
  onDealStatus: (leadId: string, fieldId: string, value: string) => void;
}): ContactColumn[] {
  const { translate: t } = useTranslation();
  const ago = useFormatAgo();
  const sourceLabel = useSourceLabel();
  const { money } = useWorkspace();
  const { isAdmin } = useAssignees();
  const byId = new Map(people.map((p) => [p.id, p]));
  const field = columnField(flow);
  const deal = showsDeals ? dealFields(flow) : null;
  const muted = "text-[14px] text-muted-foreground truncate";

  const column = (
    id: string,
    label: string,
    look: Partial<ContactColumn>,
    cell: (person: Person) => React.ReactNode,
  ): ContactColumn => ({
    id,
    label,
    ...look,
    render: (key) => {
      const person = byId.get(key);
      return person ? cell(person) : null;
    },
  });

  const stage =
    flow &&
    column(
      "stage",
      t("Stage"),
      { width: 190 },
      (p) =>
        p.tab !== ARCHIVED_TAB && (
          <StagePicker
            compact={isMobile}
            flow={flow}
            // A patient with sessions is in treatment without a stage of
            // their own; their tab says which one that is.
            stage={p.stage ?? stageOf(flow, p.tab)}
            onPick={(stageId) => onPickStage(p, stageId)}
          />
        ),
    );
  const arrived = column(
    "arrived",
    t("Came in"),
    {
      width: 120,
      hideBelow: flow || isTherapy ? 1360 : 480,
      className: "text-[13px] text-muted-foreground truncate",
    },
    (p) => (
      <span
        className="text-[13px] text-muted-foreground"
        title={dayjs(p.arrivedAt).format("D.M.YY HH:mm")}
      >
        {ago(p.arrivedAt)}
      </span>
    ),
  );
  if (isMobile) return stage ? [stage] : isTherapy ? [] : [arrived];

  return [
    // Everyone in the tab is in the same stage.
    ...(stage && !deal ? [stage] : []),
    ...(deal?.amount
      ? [
          column(
            "amount",
            deal.amount.label,
            { width: 120, hideBelow: 420, className: "text-[14px] truncate" },
            (p) => fieldText(p, deal.amount!, money),
          ),
        ]
      : []),
    ...(deal?.statuses ?? []).map((status, i) =>
      column(
        `status-${i}`,
        status.label,
        { width: 160, hideBelow: 500 + i * 160 },
        (p) => {
          const value = dealStatus(p, status);
          // With several deals it is not clear which one a pick is about.
          if (!p.lead || p.deals.length > 1) {
            return value && <DealStatusPill field={status} value={value} />;
          }
          const { leadgen_id } = p.lead;
          return (
            <DealStatus
              field={status}
              value={value}
              onPick={(next) => onDealStatus(leadgen_id, status.id, next)}
            />
          );
        },
      ),
    ),
    ...((flow || isTherapy) && !deal
      ? [
          column(
            "next",
            flow ? t("Next step") : t("Next session"),
            { width: 230, hideBelow: 620, className: muted },
            (p) => <PersonNext person={p} />,
          ),
        ]
      : []),
    ...(isTherapy
      ? [
          column(
            "payment",
            t("To pay"),
            { width: 110, hideBelow: 760, className: muted },
            ({ sessions }) =>
              sessions && sessions.unpaidCount > 0 ? (
                <span className="truncate">
                  {sessions.unpaidAmount
                    ? money(sessions.unpaidAmount)
                    : sessions.unpaidCount === 1
                      ? t("One session")
                      : `${sessions.unpaidCount} ${t("sessions")}`}
                </span>
              ) : null,
          ),
        ]
      : []),
    ...(isAdmin
      ? [
          column(
            "assignee",
            t("Assigned to"),
            { width: 170, hideBelow: 860 },
            (p) => <AssigneePicker contact={p.contact} />,
          ),
        ]
      : []),
    ...(field
      ? [
          column(
            "field",
            field.label,
            { grow: 1, hideBelow: 960, className: muted },
            (p) => fieldText(p, field, money),
          ),
        ]
      : []),
    ...(deal ? [] : [arrived]),
    column(
      "source",
      t("Source"),
      { grow: 1, hideBelow: 960, className: muted },
      (p) => (
        // Reads in its own direction, so a long name is cut at its end.
        <span dir="auto" className="inline-block align-top max-w-full truncate">
          {sourceLabel(p.contact.source)}
        </span>
      ),
    ),
    column("tags", t("Tags"), { grow: 1, hideBelow: 1200 }, (p) => (
      <span className="flex gap-[4px] overflow-hidden">
        {(p.contact.tags ?? []).map((tag) => (
          <span
            key={tag}
            className="first:shrink-0 max-w-full truncate rounded-[6px] px-[8px] py-[2px] text-[13px] bg-muted text-foreground"
          >
            {tag}
          </span>
        ))}
      </span>
    )),
    column(
      "last",
      t("Last message"),
      {
        width: 134,
        hideBelow: isTherapy ? 960 : deal ? 860 : 760,
        className: "text-[13px] text-muted-foreground",
      },
      ({ activity, waitingReply }) => {
        const at = Math.max(
          activity?.lastReceivedAt ?? 0,
          activity?.lastSentAt ?? 0,
        );
        return (
          <>
            {waitingReply && (
              <div className="truncate text-success-strong">
                {t("Waiting for a reply")}
              </div>
            )}
            {at > 0 && (
              <div className="truncate">{ago(new Date(at).toISOString())}</div>
            )}
          </>
        );
      },
    ),
  ];
}
