import { useLocation } from "@tanstack/react-router";
import { Building2, FileText, Key, Unplug, Users, Webhook } from "lucide-react";
import type { MenuItem } from "@/hooks/useMenuSections";
import { useTranslation } from "@/hooks/useTranslation";
import { useWorkspace } from "@/hooks/useWorkspace";

export function useSettingsSections(): MenuItem[] {
  const { translate: t } = useTranslation();
  const { isTherapy } = useWorkspace();
  const { pathname } = useLocation();

  const item = (
    to: string,
    label: string,
    icon: MenuItem["icon"],
    paths = [to],
  ): MenuItem => ({
    to,
    label,
    icon,
    isActive: paths.some((path) => pathname.startsWith(path)),
  });

  return [
    item("/settings/organization", t("Organization"), Building2),
    ...(isTherapy
      ? [item("/settings/report-templates", t("Report templates"), FileText)]
      : []),
    item("/settings/members", t("Members"), Users),
    item("/integrations", t("Integrations"), Unplug, [
      "/integrations",
      "/settings/connect-",
    ]),
    item("/settings/webhooks", t("Webhooks"), Webhook),
    item("/settings/api-keys", t("API Keys"), Key),
  ];
}
