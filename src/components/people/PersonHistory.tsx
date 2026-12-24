import { useContext, useState, type ReactNode } from "react";
import dayjs from "dayjs";
import {
  ArrowRight,
  Calendar,
  FileText,
  Phone,
  Send,
  UserPlus,
} from "lucide-react";
import CallRecording from "@/components/calls/CallRecording";
import ConfirmModal from "@/components/ConfirmModal";
import { canChangeNote, NoteItem } from "@/components/contacts/ContactNotesTab";
import {
  IconBtn,
  OutcomeIcon,
  useFormatWhen,
} from "@/components/leads/LeadBits";
import { TickContext } from "@/contexts/useTick";
import { useTranslation } from "@/hooks/useTranslation";
import { useCurrentAgent, useCurrentAgents } from "@/queries/useAgents";
import { useContactCalls } from "@/queries/useCalls";
import { useContactAppointments } from "@/queries/useContactAppointments";
import {
  useAddContactNote,
  useContactNotes,
  useDeleteContactNote,
  type ContactNote,
} from "@/queries/useContactNotes";
import { useSourceLabel } from "@/queries/useContactSources";
import { useLeadHistory } from "@/queries/useLeadHistory";
import type { LeadFlow } from "@/supabase/client";
import { CALL_STATUS_LABELS, formatCallDuration } from "@/utils/calls";
import type { Person } from "@/utils/people";

type Entry = { key: string; at: string; content: ReactNode };

const PAGE = 15;

/** Laid out like a note, so the two read as one list. */
function Event({
  icon,
  meta,
  title,
  children,
}: {
  icon: ReactNode;
  meta: (string | null | undefined)[];
  title: string;
  children?: ReactNode;
}) {
  return (
    <div className="flex gap-[10px]">
      <span className="mt-[2px] shrink-0 text-muted-foreground">{icon}</span>
      <div className="grow min-w-0">
        <div className="truncate text-[12px] text-muted-foreground">
          {meta.filter(Boolean).join(" · ")}
        </div>
        <div className="text-[15px] leading-relaxed mt-[3px] break-words">
          {title}
        </div>
        {children}
      </div>
    </div>
  );
}

/**
 * Everything that happened with a person, newest first: notes, what was
 * reported about them, forms they filled in, meetings and calls.
 */
export default function PersonHistory({
  person,
  flow,
  isTherapy,
  draft,
  onDraft,
}: {
  person: Person;
  flow: LeadFlow | null;
  isTherapy: boolean;
  draft: string;
  onDraft: (draft: string) => void;
}) {
  const { translate: t } = useTranslation();
  const now = useContext(TickContext);
  const formatWhen = useFormatWhen();
  const sourceLabel = useSourceLabel();
  const { contact } = person;
  const { data: me } = useCurrentAgent();
  const { data: agents } = useCurrentAgents();
  const notes = useContactNotes(contact.id);
  const leads = useLeadHistory(contact.id);
  const appointments = useContactAppointments(contact.id);
  const { data: calls } = useContactCalls(contact.id);
  const addNote = useAddContactNote(contact.id);
  const deleteNote = useDeleteContactNote(contact.id);
  const [deleting, setDeleting] = useState<ContactNote | null>(null);
  const [shown, setShown] = useState(PAGE);
  const myAgentId = me?.id ?? null;
  const iconSize = "w-[16px] h-[16px]";

  function when(at: string) {
    const days = dayjs(at).startOf("day").diff(now.startOf("day"), "day");
    return Math.abs(days) < 2
      ? formatWhen(at)
      : dayjs(at).format("D.M.YY HH:mm");
  }

  function add() {
    const body = draft.trim();
    if (!body || addNote.isPending) return;
    addNote.mutate(
      { organizationId: contact.organization_id, agentId: myAgentId, body },
      { onSuccess: () => onDraft("") },
    );
  }

  const entries: Entry[] = [
    ...(notes.data ?? []).map((note) => ({
      key: note.id,
      at: note.created_at,
      content: (
        <NoteItem
          contactId={contact.id}
          note={note}
          editable={canChangeNote(note, myAgentId)}
          onDelete={() => setDeleting(note)}
          when={when(note.created_at)}
        />
      ),
    })),
    ...(leads.data ?? []).flatMap((lead) => [
      {
        key: lead.leadgen_id,
        at: lead.created_time,
        content: (
          <Event
            icon={
              lead.form_name ? (
                <FileText className={iconSize} />
              ) : (
                <UserPlus className={iconSize} />
              )
            }
            meta={[when(lead.created_time), lead.form_name]}
            title={
              lead.form_name
                ? t("Filled in a form")
                : sourceLabel(contact.source)
            }
          />
        ),
      },
      ...lead.events.map((event) => {
        const moved =
          event.from_stage !== event.to_stage
            ? `${t("Moved to")} ${event.to_stage_name}`
            : null;
        const outcome = flow?.outcomes.find((o) => o.id === event.outcome_id);
        return {
          key: event.id,
          at: event.created_at,
          content: (
            <Event
              icon={
                event.outcome_label ? (
                  <OutcomeIcon
                    name={outcome?.icon ?? "check"}
                    className={iconSize}
                  />
                ) : (
                  <ArrowRight className={iconSize} />
                )
              }
              meta={[
                event.agent?.name ??
                  t(event.author_type === "agent" ? "AI agent" : "Team member"),
                when(event.created_at),
              ]}
              title={
                [event.outcome_label, moved].filter(Boolean).join(" · ") ||
                t("Next step")
              }
            />
          ),
        };
      }),
    ]),
    ...(leads.data?.length === 0
      ? [
          {
            key: "created",
            at: contact.created_at,
            content: (
              <Event
                icon={<UserPlus className={iconSize} />}
                meta={[when(contact.created_at), sourceLabel(contact.source)]}
                title={t("Contact created")}
              />
            ),
          },
        ]
      : []),
    ...(appointments.data ?? []).map((appointment) => ({
      key: appointment.id,
      at: appointment.starts_at,
      content: (
        <Event
          icon={<Calendar className={iconSize} />}
          meta={[
            when(appointment.starts_at),
            appointment.status === "cancelled" ? t("Cancelled") : null,
          ]}
          title={appointment.title || (isTherapy ? t("Session") : t("Meeting"))}
        />
      ),
    })),
    ...(calls ?? []).map((call) => ({
      key: call.id,
      at: call.created_at,
      content: (
        <Event
          icon={<Phone className={iconSize} />}
          meta={[
            agents?.find((agent) => agent.id === call.agent_id)?.name,
            when(call.created_at),
            call.duration_seconds != null
              ? formatCallDuration(call.duration_seconds)
              : null,
          ]}
          title={t(CALL_STATUS_LABELS[call.status] ?? "Call")}
        >
          {call.recording_sid && (
            <CallRecording
              callId={call.id}
              seconds={call.duration_seconds ?? 0}
            />
          )}
        </Event>
      ),
    })),
  ].sort((a, b) => Date.parse(b.at) - Date.parse(a.at));

  const hasFailed = [notes, leads, appointments].some((q) => q.isError);

  return (
    <div className="flex flex-col gap-[18px]">
      <div>
        <div className="flex items-end gap-[8px] rounded-[21px] ps-[14px] pe-[4px] py-[4px] border border-border">
          <textarea
            value={draft}
            rows={1}
            onChange={(e) => onDraft(e.target.value)}
            onKeyDown={(e) => {
              if (
                e.key === "Enter" &&
                !e.shiftKey &&
                !e.nativeEvent.isComposing
              ) {
                e.preventDefault();
                add();
              }
            }}
            placeholder={t("Add a note…")}
            aria-label={t("Add a note…")}
            className="grow min-w-0 bg-transparent outline-none text-[15px] py-[5px] max-h-[160px]"
          />
          <IconBtn
            onClick={add}
            title={t("Add note")}
            disabled={!draft.trim() || addNote.isPending}
            className={`w-[32px] h-[32px] ${
              draft.trim()
                ? "bg-primary text-primary-foreground hover:bg-primary/90"
                : ""
            }`}
          >
            <Send className="w-[15px] h-[15px] send-icon" />
          </IconBtn>
        </div>
        <div className="mt-[6px] ps-[14px] text-[12px] text-muted-foreground">
          {isTherapy
            ? t(
                "Private to your clinic. Only Patient AI reads them; your AI agents never do.",
              )
            : t("Your AI agents read everything here")}
        </div>
        {addNote.error && (
          <div className="mt-[6px] text-[13px] text-destructive">
            {t("Could not save the note. Please try again.")}
          </div>
        )}
      </div>

      {hasFailed && (
        <div className="text-[13px] text-destructive">
          {t("Part of the history could not be loaded.")}
        </div>
      )}

      {entries.slice(0, shown).map((entry) => (
        <div key={entry.key}>{entry.content}</div>
      ))}

      {entries.length > shown && (
        <button
          type="button"
          className="text-primary text-[14px] w-fit"
          onClick={() => setShown(shown + PAGE)}
        >
          {t("Show more")}
        </button>
      )}

      {deleting && (
        <ConfirmModal
          open
          title={t("Delete note?")}
          body={<span>{deleting.body}</span>}
          confirmLabel={t("Delete")}
          loading={deleteNote.isPending}
          onConfirm={() =>
            deleteNote.mutate(deleting.id, {
              onSuccess: () => setDeleting(null),
            })
          }
          onCancel={() => setDeleting(null)}
        />
      )}
    </div>
  );
}
