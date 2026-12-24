import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { type Database, supabase } from "@/supabase/client";
import useBoundStore from "@/stores/useBoundStore";
import type { SessionReport } from "@/components/therapy/therapyStore";
import {
  DEFAULT_TEMPLATES,
  type ReportTemplate,
  type TemplateSection,
} from "@/components/therapy/templates";
import { queryKeys } from "./queryKeys";
import { throwFunctionError } from "./throwFunctionError";

export type SessionReportRow =
  Database["public"]["Tables"]["session_reports"]["Row"];

type ReportContent = Pick<SessionReport, "sections" | "transcript">;

function toReport(
  row: SessionReportRow,
  content: ReportContent,
): SessionReport {
  return {
    id: row.id,
    contactId: row.contact_id,
    appointmentId: row.appointment_id,
    templateId: row.template_id ?? "",
    templateName: row.template_name,
    createdAt: row.created_at,
    durationSeconds: row.duration_seconds ?? 0,
    status: row.status === "approved" ? "approved" : "draft",
    sections: content.sections ?? [],
    transcript: content.transcript ?? [],
  };
}

async function fetchReport(id: string): Promise<SessionReport> {
  const { data, error } = await supabase.functions.invoke<
    SessionReportRow & {
      content: ReportContent;
      has_audio?: boolean;
      marks?: number[];
    }
  >(`patient-data/reports/${id}`, { method: "GET" });
  if (error) await throwFunctionError(error);
  return {
    ...toReport(data!, data!.content),
    hasAudio: !!data!.has_audio,
    marks: data!.marks ?? [],
  };
}

/** Labels only (no content), for lists and practice-wide questions. */
export function useSessionReportRows(contactId?: string, enabled = true) {
  const orgId = useBoundStore((state) => state.ui.activeOrgId);
  return useQuery({
    queryKey: contactId
      ? queryKeys.sessionReports.contact(orgId, contactId)
      : queryKeys.sessionReports.org(orgId),
    queryFn: async () => {
      let query = supabase
        .from("session_reports")
        .select()
        .eq("organization_id", orgId!)
        .order("created_at", { ascending: false });
      if (contactId) query = query.eq("contact_id", contactId);
      const { data } = await query.throwOnError();
      return data ?? [];
    },
    enabled: enabled && !!orgId,
  });
}

export type ReportLabel = Pick<
  SessionReportRow,
  "id" | "contact_id" | "appointment_id" | "status" | "created_at"
>;

const PAGE_SIZE = 1000;

/** Which patients of the practice have reports, newest first. */
export function useReportLabels(enabled: boolean) {
  const orgId = useBoundStore((state) => state.ui.activeOrgId);
  return useQuery({
    queryKey: queryKeys.sessionReports.labels(orgId),
    queryFn: async () => {
      const labels: ReportLabel[] = [];
      for (let from = 0; ; from += PAGE_SIZE) {
        const { data } = await supabase
          .from("session_reports")
          .select("id, contact_id, appointment_id, status, created_at")
          .eq("organization_id", orgId!)
          .order("created_at", { ascending: false })
          .order("id")
          .range(from, from + PAGE_SIZE - 1)
          .throwOnError();
        labels.push(...data);
        if (data.length < PAGE_SIZE) return labels;
      }
    },
    enabled: enabled && !!orgId,
  });
}

export function useSessionReport(reportId: string) {
  const orgId = useBoundStore((state) => state.ui.activeOrgId);
  return useQuery({
    queryKey: queryKeys.sessionReports.detail(orgId, reportId),
    queryFn: () => fetchReport(reportId),
    enabled: !!orgId && !!reportId,
    staleTime: Infinity,
  });
}

/** Full content of every report on one patient, for Ask AI. */
export function useContactReportContents(contactId: string) {
  const orgId = useBoundStore((state) => state.ui.activeOrgId);
  const { data: rows } = useSessionReportRows(contactId);
  return useQuery({
    queryKey: [
      ...queryKeys.sessionReports.contents(orgId, contactId),
      rows?.map((r) => `${r.id}:${r.updated_at}`),
    ],
    queryFn: () => Promise.all((rows ?? []).map((r) => fetchReport(r.id))),
    enabled: !!orgId && !!rows,
  });
}

export async function saveSessionReport(
  report: Omit<SessionReport, "id" | "createdAt"> & {
    id?: string;
    recordingId?: string;
  },
): Promise<SessionReport> {
  const { data, error } = await supabase.functions.invoke<SessionReportRow>(
    "patient-data/reports",
    {
      method: "POST",
      body: {
        id: report.id,
        contactId: report.contactId,
        appointmentId: report.appointmentId,
        templateId: report.templateId || null,
        templateName: report.templateName,
        durationSeconds: report.durationSeconds,
        status: report.status,
        recordingId: report.recordingId,
        content: {
          sections: report.sections,
          transcript: report.transcript,
        },
      },
    },
  );
  if (error) await throwFunctionError(error);
  return {
    ...toReport(data!, report),
    hasAudio: report.status === "draft" && !!report.hasAudio,
    marks: report.marks,
  };
}

export function useSaveSessionReport() {
  const queryClient = useQueryClient();
  const orgId = useBoundStore((state) => state.ui.activeOrgId);

  return useMutation({
    mutationFn: saveSessionReport,
    onSuccess: (saved) => {
      queryClient.setQueryData(
        queryKeys.sessionReports.detail(orgId, saved.id),
        saved,
      );
      void queryClient.invalidateQueries({
        queryKey: queryKeys.sessionReports.org(orgId),
        predicate: (q) => q.queryKey[2] !== "detail",
      });
    },
  });
}

export function useDeleteSessionReport() {
  const queryClient = useQueryClient();
  const orgId = useBoundStore((state) => state.ui.activeOrgId);

  return useMutation({
    mutationFn: async (reportId: string) => {
      const { error } = await supabase.functions.invoke(
        `patient-data/reports/${reportId}`,
        { method: "DELETE" },
      );
      if (error) await throwFunctionError(error);
    },
    // Not awaited: refetching the open report, now gone, retried its 404 for
    // seconds before the page could leave.
    onSuccess: (_data, reportId) => {
      queryClient.removeQueries({
        queryKey: queryKeys.sessionReports.detail(orgId, reportId),
      });
      void queryClient.invalidateQueries({
        queryKey: queryKeys.sessionReports.org(orgId),
      });
    },
  });
}

//===================================
// Report templates
//===================================

type TemplateRow = Database["public"]["Tables"]["report_templates"]["Row"];

function toTemplate(row: TemplateRow): ReportTemplate {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    sections: (row.sections as unknown as TemplateSection[]) ?? [],
  };
}

/** A practice starts with the built-in templates the first time it looks. */
export function useReportTemplates(enabled = true) {
  const orgId = useBoundStore((state) => state.ui.activeOrgId);
  return useQuery({
    queryKey: queryKeys.reportTemplates.all(orgId),
    queryFn: async () => {
      const { data } = await supabase
        .from("report_templates")
        .select()
        .eq("organization_id", orgId!)
        .order("created_at", { ascending: true })
        .throwOnError();
      if (data && data.length > 0) return data.map(toTemplate);

      const { data: seeded } = await supabase
        .from("report_templates")
        .insert(
          DEFAULT_TEMPLATES.map((tpl) => ({
            organization_id: orgId!,
            name: tpl.name,
            description: tpl.description,
            sections: tpl.sections as unknown as TemplateRow["sections"],
          })),
        )
        .select()
        .throwOnError();
      return (seeded ?? []).map(toTemplate);
    },
    enabled: enabled && !!orgId,
  });
}

export function useSaveReportTemplate() {
  const queryClient = useQueryClient();
  const orgId = useBoundStore((state) => state.ui.activeOrgId);

  return useMutation({
    mutationFn: async (
      template: Partial<ReportTemplate> & { name: string },
    ) => {
      const { data } = await supabase
        .from("report_templates")
        .upsert({
          ...(template.id ? { id: template.id } : {}),
          organization_id: orgId!,
          name: template.name,
          description: template.description ?? "",
          sections: (template.sections ??
            []) as unknown as TemplateRow["sections"],
        })
        .select()
        .single()
        .throwOnError();
      return toTemplate(data);
    },
    onSuccess: (saved) =>
      queryClient.setQueryData<ReportTemplate[]>(
        queryKeys.reportTemplates.all(orgId),
        (old) =>
          old?.some((t) => t.id === saved.id)
            ? old.map((t) => (t.id === saved.id ? saved : t))
            : [...(old ?? []), saved],
      ),
  });
}

export function useDeleteReportTemplate() {
  const queryClient = useQueryClient();
  const orgId = useBoundStore((state) => state.ui.activeOrgId);

  return useMutation({
    mutationFn: async (id: string) => {
      await supabase
        .from("report_templates")
        .delete()
        .eq("id", id)
        .throwOnError();
    },
    onSuccess: () =>
      queryClient.invalidateQueries({
        queryKey: queryKeys.reportTemplates.all(orgId),
      }),
  });
}
