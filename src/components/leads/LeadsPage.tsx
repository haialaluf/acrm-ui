import PageLoader from "@/components/PageLoader";
import { useContext, useState } from "react";
import { Navigate } from "@tanstack/react-router";
import { Workflow } from "lucide-react";
import { TickContext } from "@/contexts/useTick";
import { useTranslation } from "@/hooks/useTranslation";
import { useCurrentAgent } from "@/queries/useAgents";
import { useContacts } from "@/queries/useContacts";
import { useLeadFlow, useLeads, type PipelineLead } from "@/queries/useLeads";
import { isAdminRole } from "@/utils/roles";
import { queueGroups } from "@/utils/leads";
import LeadBoard from "./LeadBoard";
import LeadList, { type LeadsView } from "./LeadList";
import LeadPanel from "./LeadPanel";
import type { OutcomeIntent, OutcomeSubmit } from "./OutcomeForm";
import { useLeadActions } from "./useLeadActions";

const flatQueue = (
  leads: PipelineLead[],
  now: Parameters<typeof queueGroups>[1],
) => queueGroups(leads, now).flatMap((g) => g.leads.map((l) => l.leadgen_id));

export default function LeadsPage({
  view,
  leadId,
  onNavigate,
}: {
  view: LeadsView;
  leadId: string | null;
  onNavigate: (search: { view?: LeadsView; lead?: string | null }) => void;
}) {
  const { translate: t } = useTranslation();
  const now = useContext(TickContext);
  const { data: me } = useCurrentAgent();
  const canSetup = isAdminRole(me?.extra?.role);
  const { data: flow, isPending: flowPending } = useLeadFlow();
  const { data: pipelineLeads = [], isPending: leadsPending } = useLeads();
  const { data: contacts } = useContacts();
  const contactById = new Map(contacts?.map((c) => [c.id, c]));
  const leads = pipelineLeads.map((lead) => ({
    ...lead,
    contact: contactById.get(lead.contact_id ?? ""),
  }));
  const [drawer, setDrawer] = useState<{
    id: string;
    intent?: OutcomeIntent;
  } | null>(null);

  const actions = useLeadActions(flow, (leadId) => {
    if (view !== "board") onNavigate({ lead: leadId });
  });

  if (flowPending || leadsPending) {
    return <PageLoader />;
  }

  if (!flow) {
    if (canSetup) return <Navigate to="/leads/setup" replace />;
    return (
      <div className="h-full flex flex-col items-center justify-center gap-[10px] text-center px-[30px]">
        <Workflow className="w-[28px] h-[28px] text-muted-foreground" />
        <div className="text-[16px]">{t("Leads are not set up yet")}</div>
        <div className="text-[13px] text-muted-foreground max-w-[360px]">
          {t(
            "An admin of your organization needs to define the lead flow first.",
          )}
        </div>
      </div>
    );
  }

  const selectedId = view === "board" ? (drawer?.id ?? null) : leadId;
  const selected = leads.find((l) => l.leadgen_id === selectedId);

  async function submit(lead: PipelineLead, s: OutcomeSubmit) {
    const orderBefore = flatQueue(leads, now);
    const nextId =
      view === "queue"
        ? orderBefore
            .slice(orderBefore.indexOf(lead.leadgen_id) + 1)
            .find((id) => id !== lead.leadgen_id)
        : undefined;
    const saved = await actions.submit(
      lead,
      s,
      nextId && t("On to the next lead"),
    );
    if (!saved) return false;
    if (nextId) onNavigate({ lead: nextId });
    setDrawer(null);
    return true;
  }

  const panelProps = {
    flow,
    lead: selected,
    saving: actions.saving,
    error: actions.error,
    onSubmit: submit,
    onSnooze: actions.snooze,
  };

  return (
    <div className="h-full relative">
      {view === "board" ? (
        <>
          <LeadBoard
            flow={flow}
            leads={leads}
            onView={(v) => onNavigate({ view: v, lead: null })}
            onOpen={(id) => {
              actions.clearError();
              setDrawer({ id });
            }}
            onDropMove={(id, stageId) => {
              const lead = leads.find((l) => l.leadgen_id === id);
              if (lead && lead.pipeline.stage !== stageId) {
                actions.clearError();
                setDrawer({ id, intent: { toStage: stageId } });
              }
            }}
            canSetup={canSetup}
          />
          {selected && (
            <>
              <div
                className="absolute inset-0 bg-black/20"
                onClick={() => setDrawer(null)}
              />
              <div className="absolute inset-y-0 end-0 w-[min(720px,100%)] shadow-2xl">
                <LeadPanel
                  {...panelProps}
                  queueMode={false}
                  initialIntent={drawer?.intent}
                  onClose={() => setDrawer(null)}
                />
              </div>
            </>
          )}
        </>
      ) : (
        <div className="h-full flex">
          <div
            className={`h-full shrink-0 w-full md:w-[400px] md:border-e border-border ${
              selected ? "hidden md:block" : "block"
            }`}
          >
            <LeadList
              flow={flow}
              leads={leads}
              view={view}
              onView={(v) => onNavigate({ view: v })}
              selectedId={selectedId}
              onOpen={(id) => {
                actions.clearError();
                onNavigate({ lead: id });
              }}
              canSetup={canSetup}
            />
          </div>
          <div
            className={`grow min-w-0 h-full ${selected ? "block" : "hidden md:block"}`}
          >
            <LeadPanel
              {...panelProps}
              queueMode={view === "queue"}
              onBack={selected ? () => onNavigate({ lead: null }) : undefined}
            />
          </div>
        </div>
      )}

      {actions.toast}
    </div>
  );
}
