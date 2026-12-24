import dayjs from "dayjs";
import { useContactAppointments } from "@/queries/useContactAppointments";
import {
  useReportTemplates,
  useSaveSessionReport,
  useSessionReportRows,
} from "@/queries/useSessionReports";
import {
  DEFAULT_TEMPLATES,
  emptySections,
  type ReportTemplate,
} from "./templates";

const [FIRST, LATER] = DEFAULT_TEMPLATES;

const SAME_SESSION_HOURS = 12;

/** The template that fits the patient's next report, and writing one by hand. */
export function useManualReport(contactId: string, enabled = true) {
  const { data: templates = [] } = useReportTemplates(enabled);
  const { data: reports } = useSessionReportRows(contactId, enabled);
  const { data: appointments } = useContactAppointments(contactId);
  const save = useSaveSessionReport();

  const hasHadSession =
    !!reports?.length ||
    !!appointments?.some(
      (a) =>
        a.status !== "cancelled" &&
        dayjs().diff(a.ends_at, "hour") > SAME_SESSION_HOURS,
    );
  const usual = (hasHadSession ? LATER : FIRST).name;
  const defaultTemplate =
    templates.find((template) => template.name === usual) ?? templates[0];

  /** The booked session happening about now. */
  const currentAppointment =
    (appointments ?? [])
      .filter((a) => a.status !== "cancelled")
      .map((a) => ({
        a,
        gap: Math.abs(dayjs(a.starts_at).diff(dayjs(), "minute")),
      }))
      .filter(({ gap }) => gap < SAME_SESSION_HOURS * 60)
      .sort((x, y) => x.gap - y.gap)[0]?.a ?? null;

  function write(
    appointmentId: string | null,
    template: ReportTemplate | undefined = defaultTemplate,
  ) {
    if (!template) return Promise.reject(new Error("No report template"));
    return save.mutateAsync({
      contactId,
      appointmentId,
      templateId: template.id,
      templateName: template.name,
      durationSeconds: 0,
      status: "draft",
      sections: emptySections(template),
      transcript: [],
    });
  }

  return {
    templates,
    defaultTemplate,
    currentAppointment,
    write,
    isWriting: save.isPending,
    hasFailed: save.isError,
  };
}
