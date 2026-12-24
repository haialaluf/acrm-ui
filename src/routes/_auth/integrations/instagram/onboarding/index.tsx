import IconTile from "@/components/IconTile";
import SectionBody from "@/components/SectionBody";
import SectionHeader from "@/components/SectionHeader";
import SectionItem from "@/components/SectionItem";
import Empty from "@/components/people/Empty";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useTranslation } from "@/hooks/useTranslation";
import { useOnboardingTokens } from "@/queries/useOnboardingTokens";
import { useCurrentAgent } from "@/queries/useAgents";
import { Link, Plus } from "lucide-react";
import type { JSX } from "react";
import { isOwnerRole } from "@/utils/roles";
import HeaderButton from "@/components/HeaderButton";

export const Route = createFileRoute(
  "/_auth/integrations/instagram/onboarding/",
)({
  component: OnboardingIndex,
});

function OnboardingIndex() {
  const { translate: t } = useTranslation();
  const navigate = useNavigate();
  const { data: tokens } = useOnboardingTokens("instagram");
  const { data: currentAgent } = useCurrentAgent();
  const isOwner = isOwnerRole(currentAgent?.extra?.role);

  function getStatus(token: {
    status: string;
    expires_at: string;
  }): string | JSX.Element {
    if (token.status === "used") return t("Used");
    if (token.status === "expired" || new Date(token.expires_at) < new Date()) {
      return t("Expired");
    }
    return <span className="text-primary">{t("Active")}</span>;
  }

  return (
    <>
      <SectionHeader
        action={
          <HeaderButton
            icon={Plus}
            label={t("Generate link")}
            onClick={() =>
              navigate({
                to: "/integrations/instagram/onboarding/new",
                hash: (prevHash) => prevHash!,
              })
            }
            disabled={!isOwner}
            disabledReason={t("Requires owner permissions")}
          />
        }
        title={t("Onboarding links")}
      />

      <SectionBody>
        {tokens?.length === 0 && (
          <Empty
            icon={<Link className="w-[22px] h-[22px]" />}
            title={t("No links yet")}
          />
        )}
        {tokens?.map((token) => (
          <SectionItem
            key={token.id}
            aside={
              <IconTile isPlain>
                <Link className="w-[20px] h-[20px]" />
              </IconTile>
            }
            title={token.name}
            description={
              <span>
                {getStatus(token)}
                {" · "}
                {t("Expires")} {new Date(token.expires_at).toLocaleDateString()}
              </span>
            }
            onClick={() =>
              navigate({
                to: "/integrations/instagram/onboarding/$tokenId",
                params: { tokenId: token.id },
                hash: (prevHash) => prevHash!,
              })
            }
          />
        ))}
      </SectionBody>
    </>
  );
}
