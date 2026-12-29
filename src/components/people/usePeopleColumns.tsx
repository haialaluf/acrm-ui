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
  fieldText,
  type Person,
} from "@/utils/people";
import AssigneePicker from "./AssigneePicker";
import PersonNext from "./PersonNext";
import StagePicker from "./StagePicker";

/** The list's columns after the name, as many as fit beside an open card. A
 *  phone has room for the stage alone. */
export function usePeopleColumns({
  people,
  flow,
  isTherapy,
  isMobile,
  onPickStage,
}: {
  people: Person[];
  flow: LeadFlow | null;
  isTherapy: boolean;
  isMobile: boolean;
  onPickStage: (person: Person, stageId: string) => void;
}): ContactColumn[] {
  const { translate: t } = useTranslation();
  const ago = useFormatAgo();
  const sourceLabel = useSourceLabel();
  const { money } = useWorkspace();
  const { isAdmin } = useAssignees();
  const byId = new Map(people.map((p) => [p.id, p]));
  const field = columnField(flow);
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
  if (isMobile) return stage ? [stage] : [];

  return [
    ...(stage ? [stage] : []),
    ...(flow || isTherapy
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
        hideBelow: isTherapy ? 960 : 760,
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
