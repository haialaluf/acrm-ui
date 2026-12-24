import IconTile from "@/components/IconTile";
import { WEBHOOK_OPERATIONS, WEBHOOK_TABLES } from "@/utils/webhookOptions";
import SectionBody from "@/components/SectionBody";
import SectionHeader from "@/components/SectionHeader";
import { useTranslation } from "@/hooks/useTranslation";
import { useWebhooks } from "@/queries/useWebhooks";
import { useCurrentAgent } from "@/queries/useAgents";
import SectionItem from "@/components/SectionItem";
import Empty from "@/components/people/Empty";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Plus, Webhook } from "lucide-react";
import { isAdminRole } from "@/utils/roles";
import HeaderButton from "@/components/HeaderButton";

export const Route = createFileRoute("/_auth/settings/webhooks/")({
  component: ListWebhooks,
});

function ListWebhooks() {
  const { translate: t } = useTranslation();
  const navigate = useNavigate();
  const { data: webhooks } = useWebhooks();
  const { data: currentAgent } = useCurrentAgent();
  const isAdmin = isAdminRole(currentAgent?.extra?.role);

  return (
    <>
      <SectionHeader
        hideBackButton
        action={
          <HeaderButton
            icon={Plus}
            label={t("Add webhook")}
            onClick={() =>
              navigate({
                to: "/settings/webhooks/new",
                hash: (prevHash: string | undefined) => prevHash!,
              })
            }
            disabled={!isAdmin}
            disabledReason={t("Requires administrator permissions")}
          />
        }
        title={t("Webhooks")}
      />

      <SectionBody>
        {webhooks?.length === 0 && (
          <Empty
            icon={<Webhook className="w-[22px] h-[22px]" />}
            title={t("No webhooks yet")}
          />
        )}
        {webhooks?.map((webhook) => (
          <SectionItem
            key={webhook.id}
            title={webhook.url}
            description={[
              t(WEBHOOK_TABLES[webhook.table_name] ?? webhook.table_name),
              webhook.operations
                .map((name) => t(WEBHOOK_OPERATIONS[name] ?? name))
                .join(", "),
            ].join(" · ")}
            aside={
              <IconTile>
                <Webhook className="w-[20px] h-[20px]" />
              </IconTile>
            }
            onClick={() =>
              navigate({
                to: `/settings/webhooks/${webhook.id}`,
                hash: (prevHash: string | undefined) => prevHash!,
              })
            }
          />
        ))}
      </SectionBody>
    </>
  );
}
