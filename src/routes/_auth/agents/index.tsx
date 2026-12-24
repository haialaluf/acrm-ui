import { useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Bot, Plus } from "lucide-react";
import Avatar from "@/components/Avatar";
import type { ContactColumn } from "@/components/contacts/ContactList";
import ListPage, { RowIcon } from "@/components/ListPage";
import Empty from "@/components/people/Empty";
import StatusBadge, { type StatusTone } from "@/components/StatusBadge";
import Tabs, { Tab } from "@/components/Tabs";
import { useIsMobile } from "@/hooks/useIsMobile";
import { useTranslation } from "@/hooks/useTranslation";
import { useCurrentAgent, useCurrentAgents } from "@/queries/useAgents";
import { isAdminRole } from "@/utils/roles";

export const Route = createFileRoute("/_auth/agents/")({
  validateSearch: (raw: Record<string, unknown>): { tab?: "active" } => ({
    tab: raw.tab === "active" ? raw.tab : undefined,
  }),
  component: ListAgents,
});

const MODES: Record<string, { label: string; tone: StatusTone }> = {
  active: { label: "Active", tone: "success" },
  draft: { label: "Draft", tone: "warning" },
  inactive: { label: "Inactive", tone: "neutral" },
};

const KIND_LABELS: Record<string, string> = {
  customer_facing: "Customer facing",
  back_office: "Back office",
  personal_assistant: "Personal assistant",
};

function ListAgents() {
  const { translate: t } = useTranslation();
  const navigate = useNavigate();
  const isMobile = useIsMobile();
  const { tab } = Route.useSearch();
  const [search, setSearch] = useState("");
  const { data: everyone, isLoading, error } = useCurrentAgents();
  const { data: currentAgent } = useCurrentAgent();
  const isAdmin = isAdminRole(currentAgent?.extra?.role);

  const words = search.trim().toLowerCase();
  const agents = (everyone ?? [])
    .filter((a) => a.ai)
    .filter((a) => a.name.toLowerCase().includes(words));
  const active = agents.filter((a) => a.extra?.mode === "active");
  const shown = tab === "active" ? active : agents;
  const byId = new Map(shown.map((a) => [a.id, a]));

  const setTab = (next?: "active") =>
    void navigate({ to: "/agents", search: { tab: next }, replace: true });

  const kindOf = (kind: string | null) =>
    t(KIND_LABELS[kind ?? "customer_facing"] ?? "Customer facing");
  const status: ContactColumn = {
    id: "status",
    label: t("Status"),
    className: isMobile ? "shrink-0" : "w-[130px] shrink-0",
    render: (key) => {
      const mode = MODES[byId.get(key)?.extra?.mode ?? ""];
      return mode && <StatusBadge label={t(mode.label)} tone={mode.tone} />;
    },
  };

  const newButton = (
    <button
      type="button"
      className="btn-gradient header-action disabled:opacity-50 disabled:cursor-not-allowed"
      title={isAdmin ? t("New agent") : t("Requires administrator permissions")}
      disabled={!isAdmin}
      onClick={() => void navigate({ to: "/agents/new" })}
    >
      <Plus className="w-[17px] h-[17px]" />
      <span className="@max-[360px]:sr-only">{t("New agent")}</span>
    </button>
  );

  return (
    <ListPage
      title={t("Agents")}
      search={search}
      onSearch={setSearch}
      searchLabel={t("Search agents")}
      action={newButton}
      tabs={
        <Tabs label={t("Status")}>
          <Tab active={!tab} count={agents.length} onClick={() => setTab()}>
            {t("All")}
          </Tab>
          <Tab
            active={tab === "active"}
            count={active.length}
            onClick={() => setTab("active")}
          >
            {t("Active")}
          </Tab>
        </Tabs>
      }
      isLoading={isLoading}
      error={error}
      rows={shown.map((agent) => ({
        kind: "item",
        key: agent.id,
        name: agent.name,
        subtitle: kindOf(agent.kind),
        aside: agent.picture ? (
          <Avatar
            src={agent.picture}
            size={isMobile ? 40 : 34}
            className="shrink-0 bg-muted text-muted-foreground"
          />
        ) : (
          <RowIcon icon={Bot} />
        ),
      }))}
      columns={[status]}
      nameLabel={t("Agent")}
      scrollResetKey={`${tab} ${search}`}
      onOpen={(id) =>
        void navigate({ to: "/agents/$agentId", params: { agentId: id } })
      }
      empty={
        <Empty
          icon={<Bot className="w-[24px] h-[24px]" />}
          title={t("No agents here yet")}
        >
          {newButton}
        </Empty>
      }
    />
  );
}
