import { useRef, useState } from "react";
import { supabase } from "@/supabase/client";
import Avatar from "./Avatar";
import useBoundStore from "@/stores/useBoundStore";
import useRecordingStore from "@/stores/useRecordingStore";
import { isRtl, LANGUAGE_LABELS, SUPPORTED_LANGUAGES } from "@/stores/uiSlice";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { useTranslation } from "@/hooks/useTranslation";
import {
  ChevronRight,
  ChevronsUpDown,
  Languages,
  LogOut,
  Plus,
} from "lucide-react";
import { useNavigate } from "@tanstack/react-router";
import { resetAuthorizedCache } from "@/utils/IdbUtils";
import { useCurrentAgent } from "@/queries/useAgents";
import { Dropdown } from "antd";
import {
  useCurrentOrganization,
  useOrganizations,
} from "@/queries/useOrganizations";

/** Between the menu and both the button and the edge of the screen. */
const MENU_GAPS = 16;

/** How far the languages open over the menu on a phone, which has no room for
 *  them beside it. */
const LANGUAGES_OVERLAP = 72;

/** Who is signed in and to which organization: switching organization,
 *  language and logging out. */
export default function AccountMenu({
  isCompact = false,
  onNavigate,
}: {
  isCompact?: boolean;
  onNavigate?: () => void;
}) {
  const user = useBoundStore((state) => state.ui.user);
  const setActiveOrg = useBoundStore((state) => state.ui.setActiveOrg);
  const activeOrgId = useBoundStore((state) => state.ui.activeOrgId);
  const { data: agent } = useCurrentAgent();
  const { data: org } = useCurrentOrganization();
  const { data: organizations } = useOrganizations();
  const {
    translate: t,
    currentLanguage,
    setCurrentLanguage,
  } = useTranslation();
  const navigate = useNavigate();
  const isDesktop = useMediaQuery("(min-width: 768px)");
  const buttonRef = useRef<HTMLButtonElement>(null);
  const [maxHeight, setMaxHeight] = useState<number>();
  const userName: string =
    agent?.name || user?.user_metadata?.name || user?.email || "?";

  const fitToScreen = () => {
    const button = buttonRef.current?.getBoundingClientRect();
    if (!button) return;
    const roomierSide = Math.max(
      button.top,
      window.innerHeight - button.bottom,
    );
    setMaxHeight(roomierSide - MENU_GAPS);
  };

  return (
    <Dropdown
      onOpenChange={(isOpen) => isOpen && fitToScreen()}
      menu={{
        style: { maxHeight, overflowY: "auto", overscrollBehavior: "contain" },
        expandIcon: <ChevronRight className="w-[16px] h-[16px]" />,
        items: [
          {
            key: "user_email",
            type: "group", // using group name as title style
            label: user?.email || "",
          },
          { type: "divider" },
          {
            key: "orgs",
            type: "group",
            label: t("Organizations"),
            children: [
              ...(organizations?.map((org) => ({
                key: org.id,
                label: org.name,
                onClick: () => {
                  onNavigate?.();
                  setActiveOrg(org.id);
                  navigate({ to: "/" });
                },
              })) || []),
              {
                key: "new_org",
                label: t("New organization"),
                icon: <Plus className="w-[16px] h-[16px]" />,
                onClick: () => {
                  onNavigate?.();
                  navigate({ to: "/settings/organization/new" });
                },
              },
            ],
          },
          { type: "divider" },
          {
            key: "lang",
            label: t("Language"),
            icon: <Languages className="w-[16px] h-[16px]" />,
            popupOffset: isDesktop
              ? undefined
              : [
                  isRtl(currentLanguage)
                    ? LANGUAGES_OVERLAP
                    : -LANGUAGES_OVERLAP,
                  0,
                ],
            children: SUPPORTED_LANGUAGES.map((lang) => ({
              key: lang,
              label: LANGUAGE_LABELS[lang],
              className:
                lang === currentLanguage
                  ? "ant-dropdown-menu-item-selected"
                  : "",
              onClick: () => setCurrentLanguage(lang),
            })),
          },
          { type: "divider" },
          {
            key: "logout",
            label: t("Logout"),
            icon: (
              <LogOut
                className={
                  "w-[16px] h-[16px]" +
                  (currentLanguage === "he" ? " -scale-x-100" : "")
                }
              />
            ),
            onClick: () => {
              useRecordingStore.getState().release();
              // The default "global" scope also deletes MCP connector
              // (OAuth) sessions, forcing a reconnect in Claude/ChatGPT.
              supabase.auth.signOut({ scope: "local" });
              resetAuthorizedCache();
            },
          },
        ],
        selectable: true,
        selectedKeys: [...(activeOrgId ? [activeOrgId] : [])],
      }}
      trigger={["click"]}
    >
      <button
        ref={buttonRef}
        type="button"
        title={t("Account and organization")}
        className={`h-full min-h-[59px] w-full shrink-0 flex items-center gap-[8px] text-start hover:bg-muted ${
          isCompact ? "justify-center" : "ps-[14px] pe-[20px]"
        }`}
      >
        <Avatar
          src={agent?.picture || user?.user_metadata?.picture}
          fallback={userName.charAt(0)}
          size={32}
          className="bg-primary text-primary-foreground text-[14px] shrink-0"
        />
        {!isCompact && (
          <>
            <span className="grow min-w-0">
              <span
                dir="auto"
                className="block truncate text-[15px] leading-[20px] font-semibold text-foreground"
              >
                {org?.name || "DelaCRM"}
              </span>
              <span
                dir="auto"
                className="block truncate text-[12px] leading-[16px] text-muted-foreground"
              >
                {userName}
              </span>
            </span>
            <ChevronsUpDown className="w-[16px] h-[16px] shrink-0 text-muted-foreground" />
          </>
        )}
      </button>
    </Dropdown>
  );
}
