import IconTile from "@/components/IconTile";
import SectionBody from "@/components/SectionBody";
import SectionHeader from "@/components/SectionHeader";
import SectionItem from "@/components/SectionItem";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Bot, Mail, Webhook } from "lucide-react";
import { useTranslation } from "@/hooks/useTranslation";
import { useIntegrations, type Integration } from "@/hooks/useIntegrations";
import StatusBadge from "@/components/StatusBadge";
import { useOnboarding } from "@/hooks/useOnboarding";
import NoIntegrationNotice from "@/components/NoIntegrationNotice";
import {
  FacebookFilled,
  InstagramOutlined,
  WhatsAppOutlined,
} from "@ant-design/icons";

export const Route = createFileRoute("/_auth/integrations/")({
  component: IntegrationsIndex,
});

/**
 * Groups the list by what a row actually *is*, because the rows are not the
 * same kind of thing and the difference decides what the app unlocks:
 *
 *  - Channels carry messages, so they are what Broadcasts, Templates and
 *    Statistics need before they are worth opening.
 *  - Lead sources only create contacts. They fill Contacts and can fire an
 *    automation, but there is nothing to send on.
 *  - AI assistants connect the other way round: Claude or ChatGPT operates
 *    this account. They bring in neither messages nor contacts.
 *
 * Facebook is both - Messenger plus Lead Ads on one Page connection - and is
 * listed as a channel.
 */
function GroupLabel({ children }: { children: React.ReactNode }) {
  return (
    <div className="px-[10px] pb-[4px] pt-[16px] text-[13px] font-semibold text-muted-foreground">
      {children}
    </div>
  );
}

function IntegrationsIndex() {
  const { translate: t } = useTranslation();
  const { connected } = useIntegrations();
  const withStatus = (name: string, integration: Integration) => (
    <span className="flex items-center gap-[8px]">
      {name}
      {connected[integration] && (
        <StatusBadge label={t("Connected")} tone="success" />
      )}
    </span>
  );
  const navigate = useNavigate();
  const { step: onboardingStep, hasInvitations } = useOnboarding();

  return (
    <>
      <SectionHeader title={t("Integrations")} hideBackButton />
      <SectionBody className="gap-4">
        {onboardingStep === "integration" && (
          <div className="mx-[10px]">
            <NoIntegrationNotice invitationLink={hasInvitations} />
          </div>
        )}
        <div className="flex flex-col">
          <GroupLabel>{t("Channels")}</GroupLabel>
          <SectionItem
            aside={
              <IconTile isPlain>
                <WhatsAppOutlined
                  style={{ fontSize: "20px", color: "#25D366" }}
                />
              </IconTile>
            }
            title={withStatus("WhatsApp", "whatsapp")}
            onClick={() =>
              navigate({
                to: "/integrations/whatsapp",
                hash: (prevHash) => prevHash!,
              })
            }
          />
          <SectionItem
            aside={
              <IconTile isPlain>
                <InstagramOutlined
                  style={{ fontSize: "20px", color: "#E1306C" }}
                />
              </IconTile>
            }
            title={withStatus("Instagram", "instagram")}
            onClick={() =>
              navigate({
                to: "/integrations/instagram",
                hash: (prevHash) => prevHash!,
              })
            }
          />
          <SectionItem
            aside={
              <IconTile isPlain>
                <FacebookFilled
                  style={{ fontSize: "20px", color: "#1877F2" }}
                />
              </IconTile>
            }
            title={withStatus("Facebook", "facebook")}
            description={t("Messenger conversations and Lead Ads")}
            wrapDescription
            onClick={() =>
              navigate({
                to: "/integrations/facebook",
                hash: (prevHash) => prevHash!,
              })
            }
          />
          <SectionItem
            aside={
              <IconTile isPlain>
                <Mail className="w-[20px] h-[20px]" />
              </IconTile>
            }
            title={withStatus(t("Email"), "email")}
            description={t("Send from your own domain")}
            wrapDescription
            onClick={() =>
              navigate({
                to: "/integrations/email",
                hash: (prevHash) => prevHash!,
              })
            }
          />
          <GroupLabel>{t("Lead sources")}</GroupLabel>
          <SectionItem
            aside={
              <IconTile isPlain>
                <Webhook className="w-[20px] h-[20px]" />
              </IconTile>
            }
            title={withStatus(t("API Leads"), "api")}
            description={t("Post contacts to your own endpoint URL")}
            wrapDescription
            onClick={() =>
              navigate({
                to: "/integrations/api",
                hash: (prevHash) => prevHash!,
              })
            }
          />
          <GroupLabel>{t("AI assistants")}</GroupLabel>
          <SectionItem
            title={t("Connect Claude")}
            aside={
              <IconTile isPlain>
                <Bot className="w-[20px] h-[20px]" />
              </IconTile>
            }
            onClick={() =>
              navigate({
                to: "/settings/connect-claude",
                hash: (prevHash) => prevHash!,
              })
            }
          />
          <SectionItem
            title={t("Connect ChatGPT")}
            aside={
              <IconTile isPlain>
                <Bot className="w-[20px] h-[20px]" />
              </IconTile>
            }
            onClick={() =>
              navigate({
                to: "/settings/connect-chatgpt",
                hash: (prevHash) => prevHash!,
              })
            }
          />
        </div>
      </SectionBody>
    </>
  );
}
