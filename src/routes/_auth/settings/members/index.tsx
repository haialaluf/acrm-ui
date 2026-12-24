import SectionBody from "@/components/SectionBody";
import SectionHeader from "@/components/SectionHeader";
import { useTranslation } from "@/hooks/useTranslation";
import { useCurrentAgents, useCurrentAgent } from "@/queries/useAgents";
import SectionItem from "@/components/SectionItem";
import Avatar from "@/components/Avatar";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { isOwnerRole } from "@/utils/roles";
import HeaderButton from "@/components/HeaderButton";

export const Route = createFileRoute("/_auth/settings/members/")({
  component: ListMembers,
});

function ListMembers() {
  const { translate: t } = useTranslation();
  const navigate = useNavigate();
  const { data: agents } = useCurrentAgents();
  const { data: currentAgent } = useCurrentAgent();
  const isOwner = isOwnerRole(currentAgent?.extra?.role);

  const roles: Record<string, string> = {
    super_admin: t("Super admin"),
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
            label={t("Add member")}
            onClick={() =>
              navigate({
                to: "/settings/members/new",
                hash: (prevHash: string | undefined) => prevHash!,
              })
            }
            disabled={!isOwner}
            disabledReason={t("Requires owner permissions")}
          />
        }
        title={t("Members")}
      />

      <SectionBody>
        {agents
          ?.filter((agent) => !agent.ai)
          .map((agent) => {
            const role = roles[agent.extra?.role || "member"];
            const pending = agent.extra?.invitation?.status === "pending";
            const isMe = agent.id === currentAgent?.id;

            return (
              <SectionItem
                key={agent.id}
                title={agent.name + (isMe ? ` (${t("you")})` : "")}
                description={role + (pending ? ` (${t("pending")})` : "")}
                aside={
                  <Avatar
                    src={agent.picture}
                    fallback={agent.name?.substring(0, 2).toUpperCase()}
                    size={40}
                    className="bg-muted text-muted-foreground"
                  />
                }
                onClick={() =>
                  navigate({
                    to: `/settings/members/${agent.id}`,
                    hash: (prevHash: string | undefined) => prevHash!,
                  })
                }
              />
            );
          })}
      </SectionBody>
    </>
  );
}
