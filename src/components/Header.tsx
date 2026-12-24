import { Link } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import HideIfNotPermitted from "@/components/HideIfNotPermitted";
import { useTranslation } from "@/hooks/useTranslation";
import SectionHeader from "./SectionHeader";

export default function Header() {
  const { translate: t } = useTranslation();

  return (
    <SectionHeader
      title={t("Messages")}
      action={
        <HideIfNotPermitted surface="header.newConversation">
          <Link to="/conversations/bulk-send" title={t("New conversation")}>
            <div className="btn-gradient header-action">
              <Plus className="w-[17px] h-[17px]" />
              <span className="@max-[360px]:sr-only">
                {t("New conversation")}
              </span>
            </div>
          </Link>
        </HideIfNotPermitted>
      }
    />
  );
}
