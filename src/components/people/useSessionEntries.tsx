import { useState } from "react";
import dayjs from "dayjs";
import { Calendar } from "lucide-react";
import { useManualReport } from "@/components/therapy/useManualReport";
import { useTranslation } from "@/hooks/useTranslation";
import {
  useUpdateAppointment,
  type AppointmentRow,
} from "@/queries/useAppointments";
import { useWaitingRecordings } from "@/queries/useSessionRecordings";
import {
  useSessionReportRows,
  type SessionReportRow,
} from "@/queries/useSessionReports";
import type { ContactWithAddressesRow } from "@/supabase/client";
import HistoryEvent, { type HistoryEntry } from "./HistoryEvent";
import { useOpenPatientScreen } from "./patientScreen";

const LINK = "text-primary hover:underline disabled:opacity-50";

/** A patient's sessions in their history: the report of each, or a way to
 *  write it, and whether it was paid. */
export function useSessionEntries({
  contact,
  appointments,
  when,
  enabled,
}: {
  contact: ContactWithAddressesRow;
  appointments: AppointmentRow[];
  when: (at: string) => string;
  /** Off for a company, whose meetings have no reports. */
  enabled: boolean;
}): HistoryEntry[] {
  const { translate: t } = useTranslation();
  const openScreen = useOpenPatientScreen();
  const { data: reports = [] } = useSessionReportRows(contact.id, enabled);
  const { data: recordings = [] } = useWaitingRecordings(contact.id, enabled);
  const updateAppointment = useUpdateAppointment();
  const manual = useManualReport(contact.id, enabled);
  const [failedId, setFailedId] = useState("");
  const icon = <Calendar className="w-[16px] h-[16px]" />;

  const openReport = (reportId: string) =>
    openScreen(contact.id, { kind: "report", reportId });

  async function write(appointmentId: string) {
    setFailedId("");
    try {
      openReport((await manual.write(appointmentId)).id);
    } catch {
      setFailedId(appointmentId);
    }
  }

  const reportLink = (report: SessionReportRow) => (
    <span key={report.id}>
      {" · "}
      <button
        type="button"
        className={LINK}
        onClick={() => openReport(report.id)}
      >
        {t("Session report")}
      </button>
      {report.status === "draft" && (
        <span className="text-[13px] text-muted-foreground">
          {" "}
          ({t("waiting for approval")})
        </span>
      )}
    </span>
  );

  function reportOf(appointment: AppointmentRow, isHeld: boolean) {
    const written = reports.filter((r) => r.appointment_id === appointment.id);
    if (written.length) return written.map(reportLink);

    const recording = recordings.find(
      (r) => r.appointment_id === appointment.id,
    );
    if (recording) {
      return recording.state === "writing" ? (
        <span className="text-muted-foreground">
          {" · "}
          {t("The report is being written…")}
        </span>
      ) : null;
    }
    return isHeld ? (
      <>
        {" · "}
        <button
          type="button"
          className={LINK}
          disabled={manual.isWriting || !manual.defaultTemplate}
          onClick={() => void write(appointment.id)}
        >
          {t("Write a report")}
        </button>
      </>
    ) : null;
  }

  const booked = appointments.map((appointment): HistoryEntry => {
    const { id, starts_at, status, title } = appointment;
    const isCancelled = status === "cancelled";
    // One recorded before its booked time has been held as well.
    const isHeld =
      !isCancelled &&
      (dayjs(starts_at).isBefore(dayjs()) ||
        reports.some((r) => r.appointment_id === id));
    const isPaid = !!appointment.extra?.paid;
    return {
      key: id,
      at: starts_at,
      content: (
        <HistoryEvent
          icon={icon}
          meta={[
            when(starts_at),
            // A session booked from the card is named after the patient.
            title !== contact.name ? title : null,
            isCancelled ? t("Cancelled") : null,
          ]}
          title={
            <>
              {t("Session")}
              {!isCancelled && reportOf(appointment, isHeld)}
            </>
          }
          end={
            isHeld && (
              <button
                type="button"
                title={isPaid ? t("Mark as unpaid") : t("Mark as paid")}
                className={`self-center shrink-0 h-[28px] px-[12px] rounded-full text-[13px] ${
                  isPaid
                    ? "bg-success/15 text-success-strong solid:bg-primary solid:text-primary-foreground"
                    : "bg-warning/20 text-warning-strong solid:bg-warning solid:text-black"
                }`}
                disabled={updateAppointment.isPending}
                onClick={() =>
                  updateAppointment.mutate({ id, extra: { paid: !isPaid } })
                }
              >
                {isPaid ? t("Paid") : t("Unpaid")}
              </button>
            )
          }
        >
          {failedId === id && (
            <div role="alert" className="text-[13px] text-destructive">
              {t("That didn't work. Please try again.")}
            </div>
          )}
        </HistoryEvent>
      ),
    };
  });

  const known = new Set(appointments.map((a) => a.id));
  const unbooked = reports
    .filter((r) => !r.appointment_id || !known.has(r.appointment_id))
    .map((report) => ({
      key: report.id,
      at: report.created_at,
      content: (
        <HistoryEvent
          icon={icon}
          meta={[when(report.created_at)]}
          title={
            <>
              {t("Session")}
              {reportLink(report)}
            </>
          }
        />
      ),
    }));

  return [...booked, ...unbooked];
}
