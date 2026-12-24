import type { ReactNode } from "react";
import { useNavigate } from "@tanstack/react-router";
import { LoaderCircle, Megaphone, Pencil } from "lucide-react";
import EmailPreviewFrame from "@/components/emailTemplate/EmailPreviewFrame";
import { emailTemplateStatus } from "@/components/emailTemplate/status";
import HideIfNotPermitted from "@/components/HideIfNotPermitted";
import { Btn } from "@/components/leads/LeadBits";
import WhatsAppPreview from "@/components/messagePreview/WhatsAppPreview";
import SidePanel, { type PanelPlace } from "@/components/SidePanel";
import StatusBadge, { type StatusTone } from "@/components/StatusBadge";
import { templatePreviewData } from "@/components/templateFill/previewData";
import {
  headerMediaExample,
  varExamples,
} from "@/components/templateFill/types";
import { useSignedMediaUrl } from "@/hooks/useSignedMediaUrl";
import { useTranslation } from "@/hooks/useTranslation";
import { useEmailTemplate } from "@/queries/useEmailTemplates";
import type { EmailTemplateSummary, TemplateData } from "@/supabase/client";
import { CATEGORY_LABELS, languageLabel, templateStatus } from "./status";

type PanelProps = {
  place: PanelPlace;
  onGo: (id: string) => void;
  onClose: () => void;
};

/** A template beside the list: how it looks, and what can be done with it. */
function TemplatePanel({
  id,
  name,
  status,
  details,
  canSend,
  onEdit,
  children,
  ...panel
}: PanelProps & {
  id: string;
  name: string;
  status: { label: string; tone: StatusTone };
  details: string;
  canSend: boolean;
  onEdit: () => void;
  children: ReactNode;
}) {
  const { translate: t } = useTranslation();
  const navigate = useNavigate();

  return (
    <SidePanel label={name} {...panel}>
      <div className="grow overflow-y-auto px-[20px] pb-[24px] flex flex-col gap-[16px]">
        <div>
          <div className="flex items-start gap-[10px]">
            <h2 className="grow min-w-0 text-[18px] font-semibold break-words">
              {name}
            </h2>
            <span className="shrink-0 pt-[3px]">
              <StatusBadge label={t(status.label)} tone={status.tone} />
            </span>
          </div>
          <div className="mt-[4px] text-[14px] text-muted-foreground">
            {details}
          </div>
        </div>
        <div className="flex flex-wrap gap-[8px]">
          <Btn kind="primary" onClick={onEdit}>
            <Pencil className="w-[15px] h-[15px]" />
            {t("Edit")}
          </Btn>
          {canSend && (
            <HideIfNotPermitted surface="broadcasts.create">
              <Btn
                onClick={() =>
                  void navigate({
                    to: "/conversations/bulk-send",
                    search: { templateId: id },
                    state: { goesBack: true },
                  })
                }
              >
                <Megaphone className="w-[15px] h-[15px]" />
                {t("Send with this template")}
              </Btn>
            </HideIfNotPermitted>
          )}
        </div>
        {children}
      </div>
    </SidePanel>
  );
}

export function WhatsAppTemplatePanel({
  template,
  ...panel
}: PanelProps & { template: TemplateData }) {
  const { translate: t, currentLanguage } = useTranslation();
  const navigate = useNavigate();
  const { components, category, language } = template;
  const mediaUrl = useSignedMediaUrl(headerMediaExample(components));

  return (
    <TemplatePanel
      {...panel}
      id={template.id}
      name={template.name}
      status={templateStatus(template.status)}
      details={`${t(CATEGORY_LABELS[category])} · ${languageLabel(language, currentLanguage)}`}
      canSend={template.status === "APPROVED"}
      onEdit={() =>
        void navigate({
          to: "/templates/$templateId",
          params: { templateId: template.id },
        })
      }
    >
      <div className="rounded-[14px] overflow-hidden border border-border">
        <WhatsAppPreview
          variant="bubble"
          data={templatePreviewData({
            components,
            category,
            language,
            values: {
              head: varExamples(components, "head"),
              body: varExamples(components, "body"),
            },
            media: mediaUrl ? { url: mediaUrl } : undefined,
            copyCodeLabel: t("Copy code"),
          })}
        />
      </div>
    </TemplatePanel>
  );
}

export function EmailTemplatePanel({
  template,
  ...panel
}: PanelProps & { template: EmailTemplateSummary }) {
  const { translate: t } = useTranslation();
  const navigate = useNavigate();
  const { data: full, error } = useEmailTemplate(template.id);

  return (
    <TemplatePanel
      {...panel}
      id={template.id}
      name={template.name}
      status={emailTemplateStatus(template.status)}
      details={template.subject || t("No subject")}
      canSend={template.status === "live"}
      onEdit={() =>
        void navigate({
          to: "/templates/email/$emailTemplateId",
          params: { emailTemplateId: template.id },
        })
      }
    >
      {full ? (
        <EmailPreviewFrame
          html={full.html ?? ""}
          subject={full.subject}
          preheader={full.preheader}
          variables={full.variables}
          dir={full.extra?.dir ?? "ltr"}
          className="h-[52vh]"
        />
      ) : error ? (
        <p className="text-[14px] text-destructive-strong">{error.message}</p>
      ) : (
        <div className="self-center my-[40px] appear-late">
          <LoaderCircle className="w-6 h-6 animate-spin text-muted-foreground" />
        </div>
      )}
    </TemplatePanel>
  );
}
