import IconTile from "@/components/IconTile";
import SectionBody from "@/components/SectionBody";
import SectionHeader from "@/components/SectionHeader";
import { useTranslation } from "@/hooks/useTranslation";
import { useApiKeys } from "@/queries/useApiKeys";
import { useCurrentAgent } from "@/queries/useAgents";
import SectionItem from "@/components/SectionItem";
import Empty from "@/components/people/Empty";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Key, Plus } from "lucide-react";
import { isOwnerRole } from "@/utils/roles";
import HeaderButton from "@/components/HeaderButton";

export const Route = createFileRoute("/_auth/settings/api-keys/")({
  component: ListApiKeys,
});

function ListApiKeys() {
  const { translate: t } = useTranslation();
  const navigate = useNavigate();
  const { data: apiKeys } = useApiKeys();
  const { data: currentAgent } = useCurrentAgent();
  const isOwner = isOwnerRole(currentAgent?.extra?.role);

  const roles: Record<string, string> = {
    owner: t("Owner"),
    admin: t("Administrator"),
    member: t("Member"),
  };

  return (
    <>
      <SectionHeader
        hideBackButton
        action={
          <HeaderButton
            icon={Plus}
            label={t("Generate API Key")}
            onClick={() =>
              navigate({
                to: "/settings/api-keys/new",
                hash: (prevHash: string | undefined) => prevHash!,
              })
            }
            disabled={!isOwner}
            disabledReason={t("Requires owner permissions")}
          />
        }
        title={t("API Keys")}
      />

      <SectionBody>
        {apiKeys?.length === 0 && (
          <Empty
            icon={<Key className="w-[22px] h-[22px]" />}
            title={t("No API keys yet")}
          />
        )}
        {apiKeys?.map((apiKey) => (
          <SectionItem
            key={apiKey.id}
            title={apiKey.name}
            description={roles[apiKey.role || "member"]}
            aside={
              <IconTile>
                <Key className="w-[20px] h-[20px]" />
              </IconTile>
            }
            onClick={() =>
              navigate({
                to: `/settings/api-keys/${apiKey.id}`,
                hash: (prevHash: string | undefined) => prevHash!,
              })
            }
          />
        ))}
      </SectionBody>
    </>
  );
}
