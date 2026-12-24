import IconTile from "@/components/IconTile";
import SectionBody from "@/components/SectionBody";
import SectionHeader from "@/components/SectionHeader";
import SectionItem from "@/components/SectionItem";
import Empty from "@/components/people/Empty";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useOrganizationsAddresses } from "@/queries/useOrganizationsAddresses";
import { useTranslation } from "@/hooks/useTranslation";
import { Mail, Plus } from "lucide-react";
import type { JSX } from "react";
import type { EmailOrganizationAddressExtra } from "@/supabase/client";
import HeaderButton from "@/components/HeaderButton";

export const Route = createFileRoute("/_auth/integrations/email/")({
  component: EmailIndex,
});

function EmailIndex() {
  const { translate: t } = useTranslation();
  const navigate = useNavigate();
  const { data: integrations } = useOrganizationsAddresses();

  const emailIntegrations = integrations?.filter(
    (integration) => integration.service === "email",
  );

  const statusLabels: Record<string, string | JSX.Element> = {
    connected: <span className="text-primary">{t("Verified")}</span>,
    pending: <span className="text-warning">{t("Pending verification")}</span>,
    failed: (
      <span className="text-destructive">{t("Verification failed")}</span>
    ),
    disconnected: t("Disconnected"),
  };

  return (
    <>
      <SectionHeader
        action={
          <HeaderButton
            icon={Plus}
            label={t("Connect domain")}
            onClick={() =>
              navigate({
                to: "/integrations/email/new",
                hash: (prevHash) => prevHash!,
              })
            }
          />
        }
        title={t("Email")}
      />

      <SectionBody className="gap-4">
        <div className="flex flex-col">
          {emailIntegrations?.length === 0 && (
            <Empty
              icon={<Mail className="w-[22px] h-[22px]" />}
              title={t("No domain is connected yet")}
            />
          )}
          {emailIntegrations?.map((integration) => (
            <SectionItem
              key={integration.address}
              aside={
                <IconTile isPlain>
                  <Mail className="w-[20px] h-[20px]" />
                </IconTile>
              }
              title={integration.address}
              description={
                <>
                  {statusLabels[integration.status] || integration.status}
                  {(() => {
                    const extra =
                      integration.extra as EmailOrganizationAddressExtra | null;
                    return extra?.inbound_mx_ready_at ||
                      extra?.inbound_forward_seen_at
                      ? ` · ${t("Receiving")}`
                      : "";
                  })()}
                </>
              }
              onClick={() =>
                navigate({
                  to: "/integrations/email/$orgAddressId",
                  params: { orgAddressId: integration.address },
                  hash: (prevHash) => prevHash!,
                })
              }
            />
          ))}
        </div>
      </SectionBody>
    </>
  );
}
