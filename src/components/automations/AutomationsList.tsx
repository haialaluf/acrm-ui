import { useMemo, useState, type ReactNode } from "react";
import { useNavigate } from "@tanstack/react-router";
import { MoreHorizontal, Plus, Workflow } from "lucide-react";
import { Dropdown } from "antd";
import type { ContactColumn } from "@/components/contacts/ContactList";
import ListPage, { RowIcon } from "@/components/ListPage";
import Empty from "@/components/people/Empty";
import Switch from "@/components/Switch";
import StatusBadge, { type StatusTone } from "@/components/StatusBadge";
import Tabs, { Tab } from "@/components/Tabs";
import { useIsMobile } from "@/hooks/useIsMobile";
import { useTranslation } from "@/hooks/useTranslation";
import { useCurrentAgents } from "@/queries/useAgents";
import { useCalendars } from "@/queries/useCalendars";
import { useEmailTemplates } from "@/queries/useEmailTemplates";
import {
  useApprovedTemplates,
  useAutomations,
  useAutomationStats,
  useCreateAutomation,
  useDeleteAutomation,
  useUpdateAutomation,
} from "@/queries/useAutomations";
import { countSteps } from "./tree";
import { type Lookups, triggerInfo } from "./summaries";
import RecipeGallery, { type Recipe } from "./RecipeGallery";

export type AutomationsTab = "live" | "paused" | "draft";

const TAB_LABELS: Record<AutomationsTab, string> = {
  live: "Live",
  paused: "Paused",
  draft: "Drafts",
};

const STATUSES: Record<string, { label: string; tone: StatusTone }> = {
  live: { label: "Live", tone: "success" },
  paused: { label: "Paused", tone: "warning" },
  draft: { label: "Draft", tone: "neutral" },
};

/** Everything the business has built, and the way to building another. */
export default function AutomationsList({
  tab,
  onTab,
}: {
  tab?: AutomationsTab;
  onTab: (tab?: AutomationsTab) => void;
}) {
  const { translate: t } = useTranslation();
  const navigate = useNavigate();

  const { data: automations, isLoading, error } = useAutomations();
  const isMobile = useIsMobile();
  const { data: stats } = useAutomationStats();
  const { data: agents } = useCurrentAgents();
  const { data: templates } = useApprovedTemplates();
  const { data: emailTemplates } = useEmailTemplates();
  const { data: calendars } = useCalendars();

  const createAutomation = useCreateAutomation();
  const updateAutomation = useUpdateAutomation();
  const deleteAutomation = useDeleteAutomation();

  const [search, setSearch] = useState("");
  const [galleryOpen, setGalleryOpen] = useState(false);

  const lookups: Lookups = useMemo(
    () => ({
      agents: (agents ?? []).map((a) => ({ id: a.id, name: a.name, ai: a.ai })),
      templates: (templates ?? []).map((x) => ({ id: x.id, name: x.name })),
      emailTemplates: (emailTemplates ?? []).map((x) => ({
        id: x.id,
        name: x.name,
      })),
      calendars: (calendars ?? []).map((c) => ({ id: c.id, name: c.name })),
    }),
    [agents, templates, emailTemplates, calendars],
  );

  const words = search.trim().toLowerCase();
  const found = (automations ?? []).filter((automation) =>
    automation.name.toLowerCase().includes(words),
  );
  const shown = found.filter((a) => !tab || a.status === tab);
  const byId = new Map(shown.map((a) => [a.id, a]));

  const pickRecipe = async (recipe: Recipe) => {
    setGalleryOpen(false);

    const id = await createAutomation.mutateAsync({
      name: t(recipe.title),
      trigger: recipe.trigger,
      steps: recipe.steps,
    });

    void navigate({
      to: "/automations/$automationId",
      params: { automationId: id },
    });
  };

  const column = (
    id: string,
    label: string,
    className: string,
    cell: (automation: (typeof shown)[number]) => ReactNode,
  ): ContactColumn => ({
    id,
    label,
    className,
    render: (key) => {
      const automation = byId.get(key);
      return automation ? cell(automation) : null;
    },
  });
  const number = (
    id: string,
    label: string,
    fits: string,
    value: (automation: (typeof shown)[number]) => number,
  ) =>
    column(
      id,
      label,
      `w-[110px] shrink-0 ${fits} text-[14px] text-muted-foreground truncate`,
      (a) => value(a).toLocaleString(),
    );

  const status = column(
    "status",
    t("Status"),
    "w-[90px] shrink-0 @max-[480px]:hidden",
    ({ status: at }) => {
      const { label, tone } = STATUSES[at] ?? STATUSES.draft;
      return <StatusBadge label={t(label)} tone={tone} />;
    },
  );
  const controls = column("controls", "", "w-[80px] shrink-0", (automation) => (
    <div
      className="flex items-center justify-end gap-[6px]"
      onClick={(e) => e.stopPropagation()}
    >
      <Switch
        aria-label={`${t("Live")}: ${automation.name}`}
        checked={automation.status === "live"}
        // A draft has never been reviewed as a whole; turning it on is a
        // decision made in the editor, not from a list row.
        disabled={automation.status === "draft"}
        onCheckedChange={(checked) =>
          updateAutomation.mutate({
            id: automation.id,
            version: automation.version,
            definitionChanged: false,
            status: checked ? "live" : "paused",
          })
        }
      />
      <Dropdown
        trigger={["click"]}
        menu={{
          items: [
            {
              key: "delete",
              danger: true,
              label: t("Delete"),
              onClick: () => deleteAutomation.mutate(automation.id),
            },
          ],
        }}
      >
        <button
          type="button"
          aria-label={t("More options")}
          className="rounded-md p-1 text-muted-foreground hover:bg-muted pointer-coarse:p-2"
        >
          <MoreHorizontal className="h-4 w-4" />
        </button>
      </Dropdown>
    </div>
  ));
  const columns = isMobile
    ? [controls]
    : [
        status,
        number("steps", t("Steps"), "@max-[860px]:hidden", (a) =>
          countSteps(a.steps),
        ),
        number(
          "entered",
          t("Entered (30 days)"),
          "@max-[620px]:hidden",
          (a) => stats?.get(a.id)?.entered ?? 0,
        ),
        number(
          "completed",
          t("Completed (30 days)"),
          "@max-[740px]:hidden",
          (a) => stats?.get(a.id)?.completed ?? 0,
        ),
        controls,
      ];

  const newButton = (
    <button
      type="button"
      title={t("New automation")}
      className="btn-gradient header-action"
      onClick={() => setGalleryOpen(true)}
    >
      <Plus className="h-[17px] w-[17px]" />
      <span className="@max-[360px]:sr-only">{t("New automation")}</span>
    </button>
  );

  return (
    <>
      <ListPage
        title={t("Automations")}
        search={search}
        onSearch={setSearch}
        searchLabel={t("Search automations")}
        action={newButton}
        tabs={
          <Tabs label={t("Status")}>
            <Tab active={!tab} count={found.length} onClick={() => onTab()}>
              {t("All")}
            </Tab>
            {(Object.keys(TAB_LABELS) as AutomationsTab[]).map((key) => (
              <Tab
                key={key}
                active={tab === key}
                count={found.filter((a) => a.status === key).length}
                onClick={() => onTab(key)}
              >
                {t(TAB_LABELS[key])}
              </Tab>
            ))}
          </Tabs>
        }
        isLoading={isLoading}
        error={error}
        rows={shown.map(({ id, name, trigger, status: at }) => {
          const { title, icon } = triggerInfo(trigger, lookups, t);
          return {
            kind: "item",
            key: id,
            name,
            subtitle:
              isMobile && at === "draft" ? `${t("Draft")} · ${title}` : title,
            aside: <RowIcon icon={icon} />,
          };
        })}
        columns={columns}
        nameLabel={t("Automation")}
        scrollResetKey={`${tab} ${search}`}
        onOpen={(id) =>
          void navigate({
            to: "/automations/$automationId",
            params: { automationId: id },
          })
        }
        empty={
          <Empty
            icon={<Workflow className="w-[24px] h-[24px]" />}
            title={t("No automations here yet.")}
            body={t(
              "Flows that run on their own - when something happens, before a date, or on a schedule.",
            )}
          >
            {newButton}
          </Empty>
        }
      />
      {galleryOpen && (
        <RecipeGallery
          onPick={(recipe) => void pickRecipe(recipe)}
          onClose={() => setGalleryOpen(false)}
        />
      )}
    </>
  );
}
