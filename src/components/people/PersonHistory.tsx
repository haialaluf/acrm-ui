import { useContext, useState } from "react";
import dayjs from "dayjs";
import {
  ArrowRight,
  Calendar,
  FileText,
  Phone,
  Send,
  UserPlus,
} from "lucide-react";
import StarredHeadphones from "@/components/agentCalls/StarredHeadphones";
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
import { fetchCallRecording, useContactCalls } from "@/queries/useCalls";
import {
  fetchAgentCallRecording,
  useContactAgentCalls,
  useVoiceAgent,
} from "@/queries/useAgentCalls";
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
import { agentCallLook } from "@/utils/agentCalls";
import { CALL_STATUS_LABELS, formatCallDuration } from "@/utils/calls";
import type { Person } from "@/utils/people";
import HistoryEvent, { type HistoryEntry } from "./HistoryEvent";
import { useSessionEntries } from "./useSessionEntries";

const PAGE = 15;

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
  const voiceAgent = useVoiceAgent();
  const { data: agentCalls } = useContactAgentCalls(contact.id);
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

  const isForm = (lead: { form_name: string | null; page_id: string | null }) =>
    !!lead.form_name || !!lead.page_id;
  // A Meta form replaces the contact's source, so it does not describe the
  // leads that came in without one.
  const otherSource = leads.data?.some((lead) => lead.page_id)
    ? "manual"
    : contact.source;

  const sessions = useSessionEntries({
    contact,
    appointments: appointments.data ?? [],
    when,
    enabled: isTherapy,
  });

  const entries: HistoryEntry[] = [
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
          <HistoryEvent
            icon={
              isForm(lead) ? (
                <FileText className={iconSize} />
              ) : (
                <UserPlus className={iconSize} />
              )
            }
            meta={[when(lead.created_time), lead.form_name]}
            title={
              isForm(lead)
                ? t("Filled in a form")
                : sourceLabel(lead.source ?? otherSource)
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
            <HistoryEvent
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
              <HistoryEvent
                icon={<UserPlus className={iconSize} />}
                meta={[when(contact.created_at), sourceLabel(contact.source)]}
                title={t("Contact created")}
              />
            ),
          },
        ]
      : []),
    ...(isTherapy
      ? sessions
      : (appointments.data ?? []).map((appointment) => ({
          key: appointment.id,
          at: appointment.starts_at,
          content: (
            <HistoryEvent
              icon={<Calendar className={iconSize} />}
              meta={[
                when(appointment.starts_at),
                appointment.status === "cancelled" ? t("Cancelled") : null,
              ]}
              title={appointment.title || t("Meeting")}
            />
          ),
        }))),
    ...(calls ?? []).map((call) => ({
      key: call.id,
      at: call.created_at,
      content: (
        <HistoryEvent
          icon={<Phone className={iconSize} />}
          meta={[
            agents?.find((agent) => agent.id === call.agent_id)?.name,
            when(call.created_at),
            call.duration_seconds != null
              ? formatCallDuration(call.duration_seconds)
              : null,
          ]}
          title={
            <span
              className={
                call.status === "not_connected" ? "text-destructive" : undefined
              }
            >
              {t(CALL_STATUS_LABELS[call.status] ?? "Call")}
            </span>
          }
        >
          {call.recording_sid && (
            <CallRecording
              load={() => fetchCallRecording(call.id)}
              seconds={call.duration_seconds ?? 0}
            />
          )}
        </HistoryEvent>
      ),
    })),
    ...(agentCalls ?? []).map((call) => ({
      key: call.id,
      at: call.started_at!,
      content: (
        <HistoryEvent
          icon={<StarredHeadphones className="w-[20px] h-[16px]" />}
          meta={[
            voiceAgent?.name,
            when(call.started_at!),
            call.duration_seconds != null
              ? formatCallDuration(call.duration_seconds)
              : null,
          ]}
          title={
            <span
              className={
                call.result === "failed" ? "text-destructive" : undefined
              }
            >
              {t(agentCallLook(call).label)}
              {call.callback_at && `: ${when(call.callback_at)}`}
            </span>
          }
        >
          {call.has_recording && (
            <CallRecording
              load={() => fetchAgentCallRecording(call.id)}
              seconds={call.duration_seconds ?? 0}
            />
          )}
        </HistoryEvent>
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
            <Send className="w-[15px] h-[15px]" />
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
