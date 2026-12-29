import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAccess } from "@/hooks/useAccess";
import {
  supabase,
  type Dashboard,
  type DashboardBlock,
  type Database,
  type Json,
} from "@/supabase/client";
import useBoundStore from "@/stores/useBoundStore";
import { periodOf, type Period } from "@/utils/dashboardPeriod";
import { inChunks } from "@/utils/groups";
import { CONFIG_STALE_TIME, REPORT_STALE_TIME } from "./cacheConfig";
import { queryKeys } from "./queryKeys";
import { useCurrentOrganization } from "./useOrganizations";

export type DashboardRow = Omit<
  Database["public"]["Functions"]["dashboard_leads"]["Returns"][number],
  "key" | "label" | "amount" | "total" | "previous_amount" | "previous_total"
> & {
  /** `null` when it was not recorded. */
  key: string | null;
  label: string | null;
  amount: number | null;
  /** A share or an average is `amount` out of this. */
  total: number | null;
  previous_amount: number | null;
  previous_total: number | null;
};

export type DashboardPart = { rows: DashboardRow[]; period: Period };

type PartQuery = Pick<
  DashboardBlock,
  "measure" | "by" | "field" | "include_imported"
>;

type Source = "dashboard_leads" | "dashboard_messages";

const MESSAGE_MEASURES = ["sent", "received", "read_rate"];
const MAX_QUERIES = 40;

type Waiting = {
  query: PartQuery;
  resolve: (part: DashboardPart) => void;
  reject: (error: unknown) => void;
};
const batches = new Map<string, Waiting[]>();

async function run(
  source: Source,
  orgId: string,
  days: number,
  timezone: string,
  waiting: Waiting[],
) {
  try {
    const period = periodOf(days, timezone);
    const { data } = await supabase
      .rpc(source, {
        p_organization_id: orgId,
        p_from: period.from,
        p_to: period.to,
        p_queries: waiting.map(({ query }, i) => ({
          ...query,
          id: String(i),
        })) as Json,
        p_timezone: timezone,
      })
      .throwOnError();
    const rows = data as DashboardRow[];
    waiting.forEach(({ resolve }, i) =>
      resolve({
        rows: rows.filter((row) => row.query_id === String(i)),
        period,
      }),
    );
  } catch (error) {
    waiting.forEach(({ reject }) => reject(error));
  }
}

/** Every block asks for itself. What is asked at the same moment goes out as
 *  one request, so the leads are read once however many blocks there are. */
function loadPart(
  orgId: string,
  days: number,
  timezone: string,
  query: PartQuery,
) {
  const source: Source = MESSAGE_MEASURES.includes(query.measure)
    ? "dashboard_messages"
    : "dashboard_leads";
  const key = [source, orgId, days, timezone].join();

  return new Promise<DashboardPart>((resolve, reject) => {
    const one = { query, resolve, reject };
    const batch = batches.get(key);
    if (batch) {
      batch.push(one);
      return;
    }
    const waiting = [one];
    batches.set(key, waiting);
    setTimeout(() => {
      batches.delete(key);
      for (const part of inChunks(waiting, MAX_QUERIES)) {
        void run(source, orgId, days, timezone, part);
      }
    });
  });
}

/** Whether there were already numbers in all of the period before this one.
 *  Otherwise the comparison would show growth that did not happen. */
export function useIsComparable(days: number, since = "") {
  const { data: org } = useCurrentOrganization();
  if (!org) return false;
  const started = Math.max(Date.parse(org.created_at), Date.parse(since) || 0);
  return started <= Date.now() - 2 * days * 24 * 60 * 60 * 1000;
}

/** The business's own timezone, else the viewer's. The server decides the same
 *  way. */
export function useDashboardTimezone() {
  const { data: org } = useCurrentOrganization();
  return (
    org?.extra?.business_profile?.timezone ||
    Intl.DateTimeFormat().resolvedOptions().timeZone
  );
}

export function useDashboardPart(
  { measure, by, field, include_imported }: PartQuery,
  days: number,
  isEnabled: boolean,
) {
  const orgId = useBoundStore((state) => state.ui.activeOrgId);
  const timezone = useDashboardTimezone();
  const query = {
    measure,
    by,
    field,
    include_imported: include_imported || undefined,
  };

  return useQuery({
    queryKey: queryKeys.dashboard.part(orgId, days, timezone, query),
    queryFn: () => loadPart(orgId!, days, timezone, query),
    enabled: !!orgId && isEnabled,
    staleTime: REPORT_STALE_TIME,
  });
}

const QUESTION_SAMPLE = 200;
/** A question with more answers than this is free text: a name, an address. */
const MAX_ANSWERS = 15;

/** The form questions worth breaking a number down by, from recent leads. */
export function useFormQuestions() {
  const orgId = useBoundStore((state) => state.ui.activeOrgId);
  const { allows } = useAccess();

  return useQuery({
    queryKey: queryKeys.dashboard.questions(orgId),
    queryFn: async () => {
      const { data } = await supabase
        .from("leads")
        .select("answers:pipeline->answers")
        .eq("organization_id", orgId!)
        .is("merged_into", null)
        .not("pipeline", "is", null)
        .order("created_time", { ascending: false })
        .limit(QUESTION_SAMPLE)
        .throwOnError();

      const answers = new Map<string, Set<string>>();
      for (const row of data) {
        const given = (row.answers ?? {}) as Record<string, string>;
        for (const [question, answer] of Object.entries(given)) {
          const seen = answers.get(question) ?? new Set();
          answers.set(question, seen.add(answer));
        }
      }
      return [...answers]
        .filter(([, seen]) => seen.size <= MAX_ANSWERS)
        .map(([question]) => question);
    },
    enabled: !!orgId && allows("/dashboard"),
    staleTime: CONFIG_STALE_TIME,
  });
}

export function useSaveDashboard() {
  const queryClient = useQueryClient();
  const orgId = useBoundStore((state) => state.ui.activeOrgId);

  return useMutation({
    mutationFn: async (blocks: DashboardBlock[]) => {
      const { data } = await supabase
        .rpc("save_dashboard", {
          p_organization_id: orgId!,
          p_blocks: blocks as unknown as Json,
        })
        .throwOnError();
      return data as unknown as Dashboard;
    },
    onSuccess: (dashboard) => {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.organizations.all(),
        exact: true,
      });
      queryClient.setQueryData(
        queryKeys.organizations.detail(orgId),
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (old: any) =>
          old && {
            ...old,
            data: {
              ...old.data,
              extra: { ...old.data.extra, dashboards: [dashboard] },
            },
          },
      );
    },
  });
}
