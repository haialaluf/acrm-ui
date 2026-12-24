import IconTile from "@/components/IconTile";
import { instagramHandle } from "@/utils/FormatUtils";
import SectionBody from "@/components/SectionBody";
import SectionHeader from "@/components/SectionHeader";
import SectionItem from "@/components/SectionItem";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useOrganizationsAddresses } from "@/queries/useOrganizationsAddresses";
import { useTranslation } from "@/hooks/useTranslation";
import { InstagramOutlined } from "@ant-design/icons";
import { Link, Plus } from "lucide-react";
import type { JSX } from "react";
import type { InstagramOrganizationAddressExtra } from "@/supabase/client";
import HeaderButton from "@/components/HeaderButton";

export const Route = createFileRoute("/_auth/integrations/instagram/")({
  component: InstagramIndex,
});

function InstagramIndex() {
  const { translate: t } = useTranslation();
  const navigate = useNavigate();
  const { data: integrations } = useOrganizationsAddresses();

  const instagramIntegrations = integrations?.filter(
    (integration) => integration.service === "instagram",
  );

  const statusLabels: Record<string, string | JSX.Element> = {
    connected: <span className="text-primary">{t("Connected")}</span>,
    disconnected: t("Disconnected"),
  };

  return (
    <>
      <SectionHeader
        action={
          <HeaderButton
            icon={Plus}
            label={t("Connect account")}
            onClick={() =>
              navigate({
                to: "/integrations/instagram/new",
                hash: (prevHash) => prevHash!,
              })
            }
          />
        }
        title="Instagram"
      />

      <SectionBody className="gap-4">
        <div className="flex flex-col">
          <SectionItem
            title={t("Third-party invitations")}
            aside={
              <IconTile isPlain>
                <Link className="w-[20px] h-[20px]" />
              </IconTile>
            }
            onClick={() =>
              navigate({
                to: "/integrations/instagram/onboarding",
                hash: (prevHash) => prevHash!,
              })
            }
          />
          {instagramIntegrations?.map((integration) => {
            const extra =
              integration.extra as InstagramOrganizationAddressExtra | null;
            const title = extra?.username
              ? instagramHandle(extra.username)
              : extra?.name || integration.address;
            return (
              <SectionItem
                key={integration.address}
                aside={
                  <IconTile isPlain>
                    <InstagramOutlined
                      style={{ fontSize: "20px", color: "#E1306C" }}
                    />
                  </IconTile>
                }
                title={title}
                description={
                  statusLabels[integration.status] || integration.status
                }
                onClick={() =>
                  navigate({
                    to: "/integrations/instagram/$orgAddressId",
                    params: { orgAddressId: integration.address },
                    hash: (prevHash) => prevHash!,
                  })
                }
              />
            );
          })}
        </div>
      </SectionBody>
    </>
  );
}
