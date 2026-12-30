import { useContext } from "react";
import {
  type QueryClient,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import {
  supabase,
  type BulkLeadChange,
  type BulkLeadResult,
  type Json,
  type LeadChange,
  type LeadFieldValue,
  type LeadFlow,
  type LeadNext,
  type LeadPipeline,
} from "@/supabase/client";
import useBoundStore from "@/stores/useBoundStore";
import { TickContext } from "@/contexts/useTick";
import { countDueToday, WAITING_AFTER_DAYS } from "@/utils/leads";
import { isAdminRole } from "@/utils/roles";
import { useCurrentAgent } from "./useAgents";
import { CONFIG_STALE_TIME } from "./cacheConfig";
import { inChunks } from "@/utils/groups";
import { fetchAllPages, pastKey, type PageRequest } from "./fetchAllPages";
import { queryKeys } from "./queryKeys";
import { readList, type ListOptions, type ListSource } from "./readList";
import { throwFunctionError } from "./throwFunctionError";

const LEAD_COLUMNS =
  "leadgen_id, contact_id, created_time, form_name, campaign_id, ad_id, pipeline";

async function fetchLeadPage(orgId: string, page: PageRequest) {
  const { data } = await supabase
    .from("leads")
    .select(LEAD_COLUMNS)
    .eq("organization_id", orgId)
    .is("merged_into", null)
    .not("pipeline", "is", null)
    .or(pastKey("leadgen_id", page))
    .order("leadgen_id", { ascending: page.ascending })
    .limit(page.limit)
    .throwOnError();
  return data;
}

type LeadRow = Awaited<ReturnType<typeof fetchLeadPage>>[number];

async function fetchChangedLeadPage(
  orgId: string,
  since: string,
  page: PageRequest,
) {
  const { data } = await supabase
    .from("leads")
    .select(`${LEAD_COLUMNS}, merged_into`)
    .eq("organization_id", orgId)
    .gt("updated_at", since)
    .or(pastKey("leadgen_id", page))
    .order("leadgen_id", { ascending: page.ascending })
    .limit(page.limit)
    .throwOnError();
  return data;
}

const leadKey = (lead: { leadgen_id: string }) => lead.leadgen_id;

const leadSource = (orgId: string): ListSource<LeadRow> => ({
  keyOf: leadKey,
  fetchPage: (page) => fetchLeadPage(orgId, page),

  fetchLastChange: async () => {
    const { data } = await supabase
      .from("leads")
      .select("updated_at")
      .eq("organization_id", orgId)
      .order("updated_at", { ascending: false })
      .limit(1)
      .throwOnError();
    return data[0]?.updated_at ?? null;
  },

  fetchChanges: async (since) => {
    const changed = await fetchAllPages(leadKey, (page) =>
      fetchChangedLeadPage(orgId, since, page),
    );
    const rows: LeadRow[] = [];
    const gone: string[] = [];
    for (const { merged_into, ...lead } of changed) {
      if (merged_into || !lead.pipeline) gone.push(lead.leadgen_id);
      else rows.push(lead);
    }
    return { rows, gone };
  },

  isComplete: async (leads) => {
    const { count } = await supabase
      .from("leads")
      .select("leadgen_id", { count: "exact", head: true })
      .eq("organization_id", orgId)
      .is("merged_into", null)
      .not("pipeline", "is", null)
      .throwOnError();
    return count === leads.length;
  },

  compare: (a, b) => Date.parse(b.created_time) - Date.parse(a.created_time),
});

/** Small enough for one request to finish well within the time limit. */
const BULK_SIZE = 200;

async function fetchLeadsById(orgId: string, leadIds: string[]) {
  const leads = [];
  for (const ids of inChunks(leadIds, BULK_SIZE)) {
    const { data } = await supabase
      .from("leads")
      .select(LEAD_COLUMNS)
      .eq("organization_id", orgId)
      .in("leadgen_id", ids)
      .throwOnError();
    leads.push(...data);
  }
  return leads as PipelineLead[];
}

async function fetchLead(orgId: string, leadId: string) {
  const { data } = await supabase
    .from("leads")
    .select(LEAD_COLUMNS)
    .eq("organization_id", orgId)
    .eq("leadgen_id", leadId)
    .single()
    .throwOnError();
  return data as PipelineLead;
}

export type PipelineLead = LeadRow & {
  pipeline: LeadPipeline;
};

type DueLead = Pick<
  PipelineLead,
  "leadgen_id" | "contact_id" | "created_time" | "pipeline"
>;

/**
 * Every lead of the org (merged submissions excluded). The queue, list, board
 * and stage counts are all views of this one list. No staleTime: several reps
 * work the same queue, so a refocus refetches, but only what changed.
 */
export const useLeads = (options?: ListOptions) =>
  useLeadList({ refetchOnMount: true, ...options });

/** The same list as it is already loaded, for parts that open and close often:
 *  opening one does not fetch every lead again. */
export const useLoadedLeads = () => useLeadList({ refetchOnMount: false });

function useLeadList({
  refetchOnMount,
  load = true,
}: ListOptions & { refetchOnMount: boolean }) {
  const userId = useBoundStore((state) => state.ui.user?.id);
  const orgId = useBoundStore((state) => state.ui.activeOrgId);
  const { data: me } = useCurrentAgent();
  // Contacts handed to or taken from a member change which leads they see
  // without changing the leads, so members read all of theirs.
  const canReadChanges = isAdminRole(me?.extra?.role);
  const queryKey = queryKeys.leads.pipeline(orgId);

  return useQuery({
    queryKey,
    queryFn: async ({ client, signal }) =>
      (await readList(
        `${userId}:leads:${orgId}`,
        leadSource(orgId!),
        canReadChanges
          ? client.getQueryData<PipelineLead[]>(queryKey)
          : undefined,
        signal,
      )) as PipelineLead[],
    enabled: ({ state }) =>
      !!userId && !!orgId && (load || state.data !== undefined),
    refetchOnMount,
  });
}

/** How many people "To do today" would show, without the list it is on. The
 *  dates only narrow the read, with room for any timezone. */
export function useDueTodayCount(enabled: boolean) {
  const orgId = useBoundStore((state) => state.ui.activeOrgId);
  const now = useContext(TickContext);
  const { data: flow } = useLeadFlow();
  const today = now.startOf("day");
  const from = today.subtract(WAITING_AFTER_DAYS + 2, "day");
  const [since, until] = [from, today.add(2, "day")].map((day) =>
    day.format("YYYY-MM-DD"),
  );

  const { data: leads } = useQuery({
    queryKey: queryKeys.leads.dueToday(orgId, since),
    queryFn: () =>
      fetchAllPages(leadKey, async (page) => {
        const { data } = await supabase
          .from("leads")
          .select("leadgen_id, contact_id, created_time, pipeline")
          .eq("organization_id", orgId!)
          .is("merged_into", null)
          .not("contact_id", "is", null)
          .in("pipeline->>phase", ["new", "open"])
          .or(
            [
              `and(pipeline->next->>at.gte.${since},pipeline->next->>at.lt.${until})`,
              `and(pipeline->next->>at.is.null,created_time.gte.${since})`,
              `and(pipeline->next->>at.is.null,pipeline->>stage_since.gte.${since})`,
            ].join(),
          )
          .or(pastKey("leadgen_id", page))
          .order("leadgen_id", { ascending: page.ascending })
          .limit(page.limit)
          .throwOnError();
        return data as DueLead[];
      }),
    enabled: enabled && !!orgId && !!flow,
  });

  return countDueToday(leads ?? [], flow ?? null, now);
}

/** Submissions folded into a lead (a contact who filled the form again). */
export function useMergedSubmissions(leadId: string | undefined) {
  const orgId = useBoundStore((state) => state.ui.activeOrgId);

  return useQuery({
    queryKey: queryKeys.leads.submissions(orgId, leadId),
    queryFn: async () => {
      const { data } = await supabase
        .from("leads")
        .select("leadgen_id, created_time, platform, form_name, campaign_id")
        .eq("organization_id", orgId!)
        .eq("merged_into", leadId!)
        .order("created_time")
        .throwOnError();
      return data;
    },
    enabled: !!orgId && !!leadId,
  });
}

export function useHasLeads(enabled: boolean) {
  const orgId = useBoundStore((state) => state.ui.activeOrgId);

  return useQuery({
    queryKey: queryKeys.leads.exists(orgId),
    queryFn: async () => {
      const { data } = await supabase
        .from("leads")
        .select("leadgen_id")
        .eq("organization_id", orgId!)
        .is("merged_into", null)
        .not("pipeline", "is", null)
        .limit(1)
        .throwOnError();
      return data.length > 0;
    },
    enabled: !!orgId && enabled,
    staleTime: CONFIG_STALE_TIME,
  });
}

export function useLeadFlow() {
  const userId = useBoundStore((state) => state.ui.user?.id);
  const orgId = useBoundStore((state) => state.ui.activeOrgId);

  return useQuery({
    queryKey: queryKeys.leads.flow(orgId),
    queryFn: async () => {
      const { data } = await supabase
        .rpc("get_lead_flow", { p_organization_id: orgId! })
        .throwOnError();
      return (data as LeadFlow | null) ?? null;
    },
    enabled: !!userId && !!orgId,
    staleTime: CONFIG_STALE_TIME,
  });
}

/** Rewrites the cached list instead of invalidating it: it is a full read of
 *  every lead in the org. A read already under way predates the write, so it is
 *  dropped rather than allowed to put the old row back. */
export async function updateCachedLeads(
  queryClient: QueryClient,
  orgId: string | null | undefined,
  update: (leads: PipelineLead[]) => PipelineLead[],
) {
  const key = queryKeys.leads.pipeline(orgId);
  if (!queryClient.getQueryData(key)) {
    return queryClient.invalidateQueries({ queryKey: key });
  }
  await queryClient.cancelQueries({ queryKey: key });
  queryClient.setQueryData<PipelineLead[]>(key, (leads) =>
    leads ? update(leads) : leads,
  );
}

function useLeadMutationHelpers() {
  const queryClient = useQueryClient();
  const orgId = useBoundStore((state) => state.ui.activeOrgId);

  /** Null takes the lead off the list. */
  function settleAll(pipelines: Map<string, LeadPipeline | null>) {
    void updateCachedLeads(queryClient, orgId, (leads) =>
      leads.flatMap((lead) => {
        const pipeline = pipelines.get(lead.leadgen_id);
        if (pipeline === undefined) return lead;
        return pipeline ? { ...lead, pipeline } : [];
      }),
    );
    void queryClient.invalidateQueries({
      predicate: ({ queryKey }) =>
        queryKey[0] === orgId &&
        queryKey[1] === "contacts" &&
        queryKey[3] === "lead",
    });
  }

  async function showOpened(leadId: string, contactId: string) {
    const lead = await fetchLead(orgId!, leadId).catch(() => null);
    if (lead) {
      await updateCachedLeads(queryClient, orgId, (leads) => [
        lead,
        ...leads.filter((l) => l.leadgen_id !== leadId),
      ]);
    } else {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.leads.pipeline(orgId),
      });
    }
    void queryClient.invalidateQueries({
      queryKey: queryKeys.contacts.lead(orgId, contactId),
    });
  }

  return {
    orgId,
    queryClient,
    settleAll,
    showOpened,
    settle: (leadId: string, pipeline: LeadPipeline) =>
      settleAll(new Map([[leadId, pipeline]])),
  };
}

export type ApplyOutcomeInput = {
  leadId: string;
  contactId: string | null;
  outcomeId?: string;
  toStage?: string;
  fields: Record<string, LeadFieldValue | null>;
  next: LeadNext | null;
  note?: string;
  sendTemplate: boolean;
};

export type ApplyOutcomeResult = LeadChange & {
  note_id: string | null;
  template:
    | { sent: true; template: string; to: string; message_id: string }
    | { sent: false; reason: string }
    | null;
};

/** Goes through the `leads` edge function so the outcome's WhatsApp template
 *  is sent by the same code the operator MCP uses. */
export function useApplyLeadOutcome() {
  const { orgId, queryClient, settle } = useLeadMutationHelpers();

  return useMutation({
    mutationFn: async (input: ApplyOutcomeInput) => {
      const { data, error } = await supabase.functions.invoke(
        "leads/apply-outcome",
        {
          body: {
            organization_id: orgId,
            lead_id: input.leadId,
            outcome_id: input.outcomeId,
            to_stage: input.toStage,
            fields: input.fields,
            next: input.next,
            note: input.note,
            send_template: input.sendTemplate,
          },
        },
      );
      if (error) await throwFunctionError(error);
      return data as ApplyOutcomeResult;
    },
    onSuccess: (result, input) => {
      settle(input.leadId, result.pipeline);
      if (input.contactId) {
        void queryClient.invalidateQueries({
          queryKey: queryKeys.contacts.notes(orgId, input.contactId),
        });
      }
    },
  });
}

export function useSnoozeLead() {
  const { orgId, settle } = useLeadMutationHelpers();

  return useMutation({
    mutationFn: async ({
      leadId,
      next,
    }: {
      leadId: string;
      next: LeadNext;
    }) => {
      const { data } = await supabase
        .rpc("snooze_lead", {
          p_organization_id: orgId!,
          p_leadgen_id: leadId,
          p_next: next as Json,
        })
        .throwOnError();
      return data as unknown as LeadChange;
    },
    onSuccess: (change, { leadId }) => settle(leadId, change.pipeline),
  });
}

export function useUpdateLeadFields() {
  const { orgId, settle } = useLeadMutationHelpers();

  return useMutation({
    mutationFn: async ({
      leadId,
      fields,
    }: {
      leadId: string;
      fields: Record<string, LeadFieldValue | null>;
    }) => {
      const { data } = await supabase
        .rpc("update_lead_fields", {
          p_organization_id: orgId!,
          p_leadgen_id: leadId,
          p_fields: fields as Json,
        })
        .throwOnError();
      return data as unknown as LeadChange;
    },
    onSuccess: (change, { leadId }) => settle(leadId, change.pipeline),
  });
}

/** Removes the leads a change opened and puts back the others. */
const restoreLeads = async (orgId: string, changes: BulkLeadChange[]) =>
  void (await supabase
    .rpc("restore_leads", {
      p_organization_id: orgId,
      p_changes: changes as unknown as Json,
    })
    .throwOnError());

/** Undo: puts back `previous`, unless someone changed the lead since. */
export function useRestoreLead() {
  const { orgId, queryClient, settleAll } = useLeadMutationHelpers();

  return useMutation({
    mutationFn: async ({
      leadId,
      contactId,
      change,
      noteId,
      isOpened,
    }: {
      leadId: string;
      contactId: string | null;
      change: LeadChange;
      noteId?: string | null;
      /** The change opened the lead, so undoing it removes the lead. */
      isOpened?: boolean;
    }) => {
      if (isOpened) {
        await restoreLeads(orgId!, [
          {
            ...change,
            leadgen_id: leadId,
            contact_id: contactId!,
            opened: true,
          },
        ]);
      } else {
        await supabase
          .rpc("restore_lead", {
            p_organization_id: orgId!,
            p_leadgen_id: leadId,
            p_pipeline: change.previous as Json,
            p_expected: change.pipeline as Json,
            p_event_id: change.event_id ?? undefined,
          })
          .throwOnError();
      }
      if (noteId) {
        await supabase
          .from("contact_notes")
          .delete()
          .eq("id", noteId)
          .throwOnError();
      }
    },
    onSuccess: (_data, { leadId, contactId, change, isOpened }) => {
      settleAll(new Map([[leadId, isOpened ? null : change.previous]]));
      if (contactId) {
        void queryClient.invalidateQueries({
          queryKey: queryKeys.contacts.notes(orgId, contactId),
        });
      }
    },
    // Refused when someone changed the person since: show what they changed.
    onError: () => {
      settleAll(new Map());
      void queryClient.invalidateQueries({
        queryKey: queryKeys.leads.pipeline(orgId),
      });
    },
  });
}

export type BulkUpdateInput = {
  contactIds: string[];
  toStage?: string;
  fields?: Record<string, LeadFieldValue | null>;
  next?: LeadNext | null;
};

/** Moves many people at once. When it stops part way, what was saved is still
 *  returned, with `failed` counting the rest. */
export function useBulkUpdateLeads() {
  const { orgId, queryClient, settleAll } = useLeadMutationHelpers();

  return useMutation({
    mutationFn: async (input: BulkUpdateInput) => {
      const result = {
        changes: [],
        skipped: [],
        failed: 0,
      } as BulkLeadResult & {
        failed: number;
      };
      let done = 0;
      for (const ids of inChunks(input.contactIds, BULK_SIZE)) {
        try {
          const { data } = await supabase
            .rpc("bulk_update_leads", {
              p_organization_id: orgId!,
              p_contact_ids: ids,
              p_to_stage: input.toStage,
              p_fields: input.fields as Json,
              p_next: (input.next ?? undefined) as Json,
            })
            .throwOnError();
          const { changes, skipped } = data as unknown as BulkLeadResult;
          result.changes.push(...changes);
          result.skipped.push(...skipped);
        } catch (e) {
          if (!done) throw e;
          result.failed = input.contactIds.length - done;
          break;
        }
        done += ids.length;
      }

      const opened = result.changes.flatMap((c) =>
        c.opened ? c.leadgen_id : [],
      );
      if (opened.length) {
        const leads = await fetchLeadsById(orgId!, opened).catch(() => null);
        const isNew = new Set(opened);
        if (leads) {
          await updateCachedLeads(queryClient, orgId, (cached) => [
            ...leads,
            ...cached.filter((l) => !isNew.has(l.leadgen_id)),
          ]);
        } else {
          void queryClient.invalidateQueries({
            queryKey: queryKeys.leads.pipeline(orgId),
          });
        }
      }
      return result;
    },
    onSuccess: ({ changes }) =>
      settleAll(new Map(changes.map((c) => [c.leadgen_id, c.pipeline]))),
  });
}

/** Undo for many people. A lead that the change opened is removed, so the
 *  person is again in no stage. */
export function useRestoreLeads() {
  const { orgId, queryClient, settleAll } = useLeadMutationHelpers();

  return useMutation({
    mutationFn: async (changes: BulkLeadChange[]) => {
      for (const part of inChunks(changes, BULK_SIZE)) {
        await restoreLeads(orgId!, part);
      }
    },
    onSuccess: (_data, changes) =>
      settleAll(
        new Map(
          changes.map((c) => [c.leadgen_id, c.opened ? null : c.previous]),
        ),
      ),
    onError: () =>
      queryClient.invalidateQueries({
        queryKey: queryKeys.leads.pipeline(orgId),
      }),
  });
}

export function useCreateLead() {
  const { orgId, showOpened } = useLeadMutationHelpers();

  return useMutation({
    mutationFn: async (contactId: string) => {
      const { data } = await supabase
        .rpc("create_lead", {
          p_organization_id: orgId!,
          p_contact_id: contactId,
        })
        .throwOnError();
      return data;
    },
    onSuccess: showOpened,
  });
}

/** How someone who was just added starts. Without `toStage`, in the first
 *  stage, waiting to be contacted. */
export type LeadStart = Pick<BulkUpdateInput, "toStage" | "fields" | "next">;

/** Returns null for someone who has a lead already: it stays where it is. */
export async function startLead(
  orgId: string,
  contactId: string,
  { toStage, fields, next }: LeadStart,
): Promise<string | null> {
  const { data: current } = await supabase
    .from("leads")
    .select("leadgen_id")
    .eq("organization_id", orgId)
    .eq("contact_id", contactId)
    .is("merged_into", null)
    .not("pipeline", "is", null)
    .limit(1)
    .throwOnError();
  if (current.length) return null;

  if (!toStage) {
    const { data } = await supabase
      .rpc("create_lead", {
        p_organization_id: orgId,
        p_contact_id: contactId,
      })
      .throwOnError();
    return data;
  }

  const { data } = await supabase
    .rpc("bulk_update_leads", {
      p_organization_id: orgId,
      p_contact_ids: [contactId],
      p_to_stage: toStage,
      p_fields: fields as Json,
      p_next: (next ?? undefined) as Json,
    })
    .throwOnError();
  return (data as unknown as BulkLeadResult).changes[0].leadgen_id;
}

export function useStartLead() {
  const { orgId, showOpened } = useLeadMutationHelpers();

  return useMutation({
    mutationFn: ({
      contactId,
      start,
    }: {
      contactId: string;
      start: LeadStart;
    }) => startLead(orgId!, contactId, start),
    onSuccess: async (leadId, { contactId }) => {
      if (leadId) await showOpened(leadId, contactId);
    },
  });
}

export function useSaveLeadFlow() {
  const { orgId, queryClient } = useLeadMutationHelpers();

  return useMutation({
    mutationFn: async ({
      flow,
      stageRemap,
    }: {
      flow: LeadFlow;
      stageRemap: Record<string, string>;
    }) => {
      const { data } = await supabase
        .rpc("save_lead_flow", {
          p_organization_id: orgId!,
          p_flow: flow as unknown as Json,
          p_stage_remap: stageRemap as Json,
        })
        .throwOnError();
      return data as unknown as LeadFlow;
    },
    onSuccess: (flow) => {
      queryClient.setQueryData(queryKeys.leads.flow(orgId), flow);
      void queryClient.invalidateQueries({
        queryKey: queryKeys.leads.all(orgId),
      });
    },
  });
}
