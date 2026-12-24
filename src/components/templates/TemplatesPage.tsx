import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { LayoutTemplate, Mail, Plus } from "lucide-react";
import type { ContactColumn, ItemRow } from "@/components/contacts/ContactList";
import { emailTemplateStatus } from "@/components/emailTemplate/status";
import { useFormatAgo } from "@/components/leads/LeadBits";
import ListPage, { RowIcon } from "@/components/ListPage";
import Empty from "@/components/people/Empty";
import StatusBadge, { type StatusTone } from "@/components/StatusBadge";
import Tabs, { Tab } from "@/components/Tabs";
import { useOutboundChannels } from "@/hooks/useAccess";
import { useIntegrations } from "@/hooks/useIntegrations";
import { useIsMobile } from "@/hooks/useIsMobile";
import { useTranslation } from "@/hooks/useTranslation";
import { useEmailTemplates } from "@/queries/useEmailTemplates";
import { useTemplates } from "@/queries/useTemplates";
import { placeIn } from "@/utils/panelPlace";
import { CATEGORY_LABELS, languageLabel, templateStatus } from "./status";
import { EmailTemplatePanel, WhatsAppTemplatePanel } from "./TemplatePanels";
import type { TemplateChannel } from "./TemplatesList";

type Row = {
  id: string;
  name: string;
  subtitle: string;
  status: { label: string; tone: StatusTone };
  category: string;
  /** What only this channel's templates have. */
  extra: string;
};

const CHANNEL_NAMES: Record<TemplateChannel, string> = {
  whatsapp: "WhatsApp",
  email: "Email",
};

export default function TemplatesPage({
  channel: picked,
  templateId,
  onChannel,
  onOpen,
}: {
  channel?: TemplateChannel;
  templateId?: string;
  onChannel: (channel: TemplateChannel) => void;
  onOpen: (channel: TemplateChannel, templateId: string | null) => void;
}) {
  const { translate: t, currentLanguage } = useTranslation();
  const navigate = useNavigate();
  const isMobile = useIsMobile();
  const ago = useFormatAgo();
  const [search, setSearch] = useState("");

  // Inside the page's gate `channels` is settled and never empty. A channel
  // that was since disconnected falls back to one that is there.
  const { channels } = useOutboundChannels();
  const channel = picked && channels.includes(picked) ? picked : channels[0];
  const isEmail = channel === "email";

  const { rows: connected, isLoading: isLoadingAddress } = useIntegrations();
  const whatsapp = useTemplates(connected.whatsapp?.address);
  const email = useEmailTemplates();
  const current = isEmail ? email : whatsapp;

  const rows: Row[] = isEmail
    ? (email.data ?? []).map((tpl) => ({
        id: tpl.id,
        name: tpl.name,
        subtitle: tpl.subject || t("No subject"),
        status: emailTemplateStatus(tpl.status),
        category: tpl.category ? t(tpl.category) : "",
        extra: ago(tpl.updated_at),
      }))
    : (whatsapp.data ?? []).map((tpl) => ({
        id: tpl.id,
        name: tpl.name,
        subtitle: tpl.components.find((c) => c.type === "BODY")?.text ?? "",
        status: templateStatus(tpl.status),
        category: t(CATEGORY_LABELS[tpl.category] ?? tpl.category),
        extra: languageLabel(tpl.language, currentLanguage),
      }));
  const words = search.trim().toLowerCase();
  const shown = rows.filter((r) =>
    `${r.name} ${r.subtitle}`.toLowerCase().includes(words),
  );
  const byId = new Map(shown.map((r) => [r.id, r]));

  const muted = "text-[14px] text-muted-foreground truncate";
  const text = (
    id: "category" | "extra",
    label: string,
    className: string,
  ): ContactColumn => ({
    id,
    label,
    className: `shrink-0 ${className} ${muted}`,
    render: (key) => byId.get(key)?.[id],
  });
  const status: ContactColumn = {
    id: "status",
    label: t("Status"),
    className: isMobile ? "shrink-0" : "w-[130px] shrink-0",
    render: (key) => {
      const at = byId.get(key)?.status;
      return at && <StatusBadge label={t(at.label)} tone={at.tone} />;
    },
  };
  const columns = isMobile
    ? [status]
    : [
        status,
        text("category", t("Category"), "w-[120px] @max-[620px]:hidden"),
        text(
          "extra",
          isEmail ? t("Last updated") : t("Language"),
          "w-[130px] @max-[760px]:hidden",
        ),
      ];

  const newTemplate = (
    <button
      type="button"
      className="btn-gradient header-action"
      title={t("New template")}
      onClick={() =>
        void navigate({
          to: isEmail ? "/templates/email/new" : "/templates/new",
        })
      }
    >
      <Plus className="w-[17px] h-[17px]" />
      <span className="@max-[360px]:sr-only">{t("New template")}</span>
    </button>
  );

  const panel = {
    place: placeIn([...byId.keys()], templateId),
    onGo: (id: string) => onOpen(channel, id),
    onClose: () => onOpen(channel, null),
  };
  const openWhatsApp =
    !isEmail && whatsapp.data?.find((tpl) => tpl.id === templateId);
  const openEmail = isEmail && email.data?.find((tpl) => tpl.id === templateId);

  return (
    <ListPage
      title={t("Templates")}
      search={search}
      onSearch={setSearch}
      searchLabel={t("Search templates")}
      action={newTemplate}
      tabs={
        <Tabs label={t("Channel")}>
          {channels.map((id) => (
            <Tab
              key={id}
              active={id === channel}
              count={(id === "email" ? email : whatsapp).data?.length}
              onClick={() => onChannel(id)}
            >
              {t(CHANNEL_NAMES[id])}
            </Tab>
          ))}
        </Tabs>
      }
      isLoading={current.isLoading || (!isEmail && isLoadingAddress)}
      error={current.error}
      rows={shown.map(
        ({ id, name, subtitle }): ItemRow => ({
          kind: "item",
          key: id,
          name,
          subtitle: <span dir="auto">{subtitle}</span>,
          aside: <RowIcon icon={isEmail ? Mail : LayoutTemplate} />,
        }),
      )}
      columns={columns}
      nameLabel={t("Template")}
      scrollResetKey={`${channel} ${search}`}
      activeKey={templateId}
      onOpen={(id) => onOpen(channel, id)}
      empty={
        <Empty
          icon={<LayoutTemplate className="w-[24px] h-[24px]" />}
          title={t("No templates yet")}
        >
          {newTemplate}
        </Empty>
      }
      panel={
        openWhatsApp ? (
          <WhatsAppTemplatePanel
            key={templateId}
            template={openWhatsApp}
            {...panel}
          />
        ) : openEmail ? (
          <EmailTemplatePanel
            key={templateId}
            template={openEmail}
            {...panel}
          />
        ) : null
      }
    />
  );
}
