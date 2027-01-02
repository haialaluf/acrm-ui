import dayjs from "dayjs";
import relativeTime from "dayjs/plugin/relativeTime";
import { Calendar, MessageSquare, Phone, Send, UserPlus } from "lucide-react";
import CallRecording from "@/components/calls/CallRecording";
import { useTranslation } from "@/hooks/useTranslation";
import { useCurrentAgents } from "@/queries/useAgents";
import { fetchCallRecording, useContactCalls } from "@/queries/useCalls";
import { useContactActivity } from "@/queries/useContactActivity";
import { useContactAppointments } from "@/queries/useContactAppointments";
import { useContactLead } from "@/queries/useContactLead";
import type { ContactWithAddressesRow } from "@/supabase/client";
import { CALL_STATUS_LABELS, formatCallDuration } from "@/utils/calls";

dayjs.extend(relativeTime);

/** A boxed number, matching StatTile's proportions but taking any string.
 *  Durations ("8 minutes") are split so the amount stays big and the unit sits
 *  under it on its own line - otherwise the unit wraps mid-tile and the three
 *  tiles stop lining up, especially at mobile widths. */
function Tile({
  label,
  value,
  strong,
}: {
  label: string;
  value: string;
  strong?: boolean;
}) {
  const [, amount, unit] = /^(\d+)\s+(.+)$/.exec(value) ?? [];
  const multiWord = !amount && value.includes(" ");
  const color = strong ? { color: "var(--success-strong)" } : undefined;
  return (
    <div
      className="rounded-[12px] px-[8px] py-[12px] min-h-[78px] flex flex-col items-center justify-center text-center"
      style={{
        background: "var(--background)",
        border: "1px solid var(--border)",
      }}
    >
      <div
        className={
          (multiWord ? "text-[13px]" : "text-[22px]") +
          " font-semibold leading-[1.15] break-words"
        }
        style={color}
      >
        {amount ?? value}
      </div>
      {unit && (
        <div
          className="text-[12px] font-medium leading-[1.15] break-words"
          style={color}
        >
          {unit}
        </div>
      )}
      <div className="text-[11px] text-muted-foreground mt-[4px] leading-[1.2]">
        {label}
      </div>
    </div>
  );
}

function Event({
  icon,
  title,
  detail,
  when,
  children,
}: {
  icon: React.ReactNode;
  title: string;
  detail?: string;
  when: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="flex gap-[12px] items-start">
      <div className="mt-[2px] shrink-0 text-muted-foreground">{icon}</div>
      <div className="grow min-w-0">
        <div className="text-[14px] leading-snug">{title}</div>
        {detail && (
          <div className="text-[12px] text-muted-foreground mt-[3px]">
            {detail}
          </div>
        )}
        {children}
      </div>
      <div className="text-[12px] text-muted-foreground shrink-0">{when}</div>
    </div>
  );
}

/**
 * What has happened with this contact, from the three sources that already
 * know: last-message timestamps per direction, their appointments, and the
 * lead row (or the contact's own creation) that started the record.
 *
 * Deliberately not a full message timeline - the conversation itself is one
 * click away and reproducing it here would duplicate the chat.
 */
export default function ContactActivityTab({
  contact,
}: {
  contact: ContactWithAddressesRow;
}) {
  const { translate: t } = useTranslation();
  const { data: activity } = useContactActivity(
    (contact.addresses ?? []).map((a) => a.address),
  );
  const { data: appointments } = useContactAppointments(contact.id);
  const { data: lead } = useContactLead(contact.id);

  const { data: calls } = useContactCalls(contact.id);
  const { data: agents } = useCurrentAgents();

  const meetings = appointments ?? [];

  const ago = (ms: number | null | undefined) =>
    ms ? dayjs(ms).fromNow(true) : "-";

  return (
    <div className="flex flex-col gap-[24px] px-[20px] pt-[20px]">
      <div className="grid grid-cols-3 gap-[8px]">
        <Tile
          label={t("Last reply")}
          value={ago(activity?.lastReceivedAt)}
          strong={!!activity?.lastReceivedAt}
        />
        <Tile label={t("Last sent")} value={ago(activity?.lastSentAt)} />
        <Tile label={t("Meetings")} value={String(meetings.length)} />
      </div>

      <div className="flex flex-col gap-[14px]">
        {meetings.map((appointment) => (
          <Event
            key={appointment.id}
            icon={<Calendar className="w-[18px] h-[18px]" />}
            title={appointment.title || t("Meeting")}
            detail={dayjs(appointment.starts_at).format("D MMM, HH:mm")}
            when={dayjs(appointment.starts_at).fromNow(true)}
          />
        ))}

        {calls?.map((call) => (
          <Event
            key={call.id}
            icon={<Phone className="w-[18px] h-[18px]" />}
            title={t(CALL_STATUS_LABELS[call.status] ?? "Call")}
            detail={[
              dayjs(call.created_at).format("D MMM, HH:mm"),
              call.duration_seconds != null &&
                formatCallDuration(call.duration_seconds),
              agents?.find((agent) => agent.id === call.agent_id)?.name,
            ]
              .filter(Boolean)
              .join(" · ")}
            when={dayjs(call.created_at).fromNow(true)}
          >
            {call.recording_sid ? (
              <CallRecording
                load={() => fetchCallRecording(call.id)}
                seconds={call.duration_seconds ?? 0}
              />
            ) : null}
          </Event>
        ))}

        {activity?.lastReceivedAt && (
          <Event
            icon={<MessageSquare className="w-[18px] h-[18px]" />}
            title={t("They replied")}
            when={dayjs(activity.lastReceivedAt).fromNow(true)}
          />
        )}

        {activity?.lastSentAt && (
          <Event
            icon={<Send className="w-[18px] h-[18px]" />}
            title={t("You sent a message")}
            when={dayjs(activity.lastSentAt).fromNow(true)}
          />
        )}

        <Event
          icon={<UserPlus className="w-[18px] h-[18px]" />}
          title={lead ? t("Lead created") : t("Contact created")}
          detail={contact.source}
          when={dayjs(lead?.created_at ?? contact.created_at).fromNow(true)}
        />
      </div>
    </div>
  );
}
