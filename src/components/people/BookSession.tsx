import { useMemo, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import dayjs from "dayjs";
import { Calendar } from "lucide-react";
import MeetingModal, {
  type MeetingDraft,
} from "@/components/calendar/MeetingModal";
import { Btn, useFormatWhen } from "@/components/leads/LeadBits";
import { useTranslation } from "@/hooks/useTranslation";
import {
  useCreateAppointment,
  useDeleteAppointment,
  useUpdateAppointment,
  type AppointmentRow,
} from "@/queries/useAppointments";
import { useCalendars } from "@/queries/useCalendars";
import type { ContactWithAddressesRow } from "@/supabase/client";

const SESSION_MINUTES = 50;

/** Books the patient's next session, or moves the one that is booked. */
export default function BookSession({
  contact,
  appointment,
  isPrimary = false,
  onDone,
}: {
  contact: ContactWithAddressesRow;
  /** The booked session to move. */
  appointment?: AppointmentRow;
  isPrimary?: boolean;
  onDone: (message: string) => void;
}) {
  const { translate: t } = useTranslation();
  const formatWhen = useFormatWhen();
  const navigate = useNavigate();
  const { data: calendars } = useCalendars();
  const create = useCreateAppointment();
  const update = useUpdateAppointment();
  const remove = useDeleteAppointment();
  const [isOpen, setIsOpen] = useState(false);
  const [chosenId, setChosenId] = useState("");
  const calendarId = chosenId || calendars?.[0]?.id;

  const draft = useMemo<MeetingDraft>(() => {
    if (appointment) {
      return {
        id: appointment.id,
        title: appointment.title ?? "",
        start: new Date(appointment.starts_at),
        end: new Date(appointment.ends_at),
      };
    }
    const start = dayjs().add(1, "day").startOf("day").hour(10);
    return {
      title: contact.name ?? "",
      start: start.toDate(),
      end: start.add(SESSION_MINUTES, "minute").toDate(),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a fresh default each time it opens
  }, [appointment, contact.name, isOpen]);

  function open() {
    // There is nothing to book in until a calendar is made.
    if (calendars?.length === 0) return void navigate({ to: "/calendars" });
    setIsOpen(true);
  }

  function save({ title, start, end }: MeetingDraft) {
    const times = {
      title,
      starts_at: start.toISOString(),
      ends_at: end.toISOString(),
    };
    const onSuccess = () => {
      setIsOpen(false);
      onDone(
        `${appointment ? t("The session was moved") : t("A session was booked")} · ${formatWhen(times.starts_at)}`,
      );
    };
    if (appointment) {
      update.mutate({ id: appointment.id, ...times }, { onSuccess });
    } else {
      create.mutate(
        { ...times, calendar_id: calendarId!, contact_id: contact.id },
        { onSuccess },
      );
    }
  }

  const error = create.error ?? update.error ?? remove.error;

  return (
    <>
      <Btn
        kind={isPrimary ? "primary" : "outline"}
        disabled={!calendars}
        onClick={open}
      >
        <Calendar className="w-[15px] h-[15px]" />
        {appointment ? t("Reschedule") : t("Book a session")}
      </Btn>
      <MeetingModal
        open={isOpen}
        mode={appointment ? "edit" : "new"}
        draft={draft}
        calendars={appointment ? undefined : calendars}
        calendarId={calendarId}
        onCalendar={setChosenId}
        error={
          error ? t("Could not save the session. Please try again.") : null
        }
        saving={create.isPending || update.isPending}
        deleting={remove.isPending}
        onSave={save}
        onDelete={() =>
          appointment &&
          remove.mutate(
            {
              id: appointment.id,
              calendar_id: appointment.calendar_id,
              contact_id: contact.id,
            },
            {
              onSuccess: () => {
                setIsOpen(false);
                onDone(t("The session was cancelled"));
              },
            },
          )
        }
        onClose={() => setIsOpen(false)}
      />
    </>
  );
}
