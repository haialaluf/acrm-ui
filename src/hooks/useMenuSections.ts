import type { ComponentType } from "react";
import { useLocation } from "@tanstack/react-router";
import {
  BarChart3,
  Bot,
  CalendarDays,
  LayoutDashboard,
  LayoutTemplate,
  Megaphone,
  MessageSquareText,
  NotebookTabs,
  Settings,
  Workflow,
} from "lucide-react";
import ClinicAiIcon from "@/components/therapy/ClinicAiIcon";
import { useAccess } from "@/hooks/useAccess";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { useOnboarding } from "@/hooks/useOnboarding";
import { useTranslation } from "@/hooks/useTranslation";
import { useWorkspace } from "@/hooks/useWorkspace";
import { useCalendars } from "@/queries/useCalendars";
import useBoundStore from "@/stores/useBoundStore";

export type MenuItem = {
  to: string;
  label: string;
  icon: ComponentType<{ className?: string }>;
  isActive: boolean;
  /** The chat to come back to. */
  hash?: string;
};

/** The broadcast wizard lives under Messages in the address only. */
const BROADCAST_WIZARD = "/conversations/bulk-send";

/**
 * The app's sections, as the side menu and the phone's bottom bar show them.
 *
 * While onboarding only the sections `useOnboarding` names are here. Otherwise
 * what each one requires is written once in the SURFACES table; the shell
 * redirects on those same rows, so an item never leads to a page that would
 * only bounce back.
 */
export function useMenuSections() {
  const { translate: t } = useTranslation();
  const { pathname } = useLocation();
  const onboarding = useOnboarding();
  const { data: calendars, isLoading: isCalendarsLoading } = useCalendars();
  const { allows } = useAccess();
  const { isTherapy, terms } = useWorkspace();
  const isDesktop = useMediaQuery("(min-width: 768px)");
  const messagesThreadKey = useBoundStore(
    (state) => state.ui.messagesThreadKey,
  );

  // Where the calendar goes depends on having one, so the menu waits to know
  // rather than move it.
  const showsEverything = onboarding.showsEverything && !isCalendarsLoading;
  const shows = (section: string) =>
    onboarding.shows(section) && !isCalendarsLoading;

  const item = (
    isShown: boolean,
    to: string,
    label: string,
    icon: MenuItem["icon"],
    rest?: Partial<MenuItem>,
  ): MenuItem[] =>
    isShown
      ? [{ to, label, icon, isActive: pathname.startsWith(to), ...rest }]
      : [];

  const hasNoCalendar = calendars?.length === 0;
  const calendarItem = item(
    showsEverything && allows("/calendars"),
    "/calendars",
    t("Calendars"),
    CalendarDays,
  );

  return {
    overview: item(
      showsEverything && allows("/dashboard"),
      "/dashboard",
      t("Dashboard"),
      LayoutDashboard,
    ),
    daily: [
      ...item(
        shows("/conversations"),
        "/conversations",
        t("Messages"),
        MessageSquareText,
        {
          isActive:
            pathname.startsWith("/conversations") &&
            pathname !== BROADCAST_WIZARD,
          // On a phone a chat covers the list, which is what the menu is for.
          hash: (isDesktop && messagesThreadKey) || undefined,
        },
      ),
      ...item(
        showsEverything && allows("/contacts"),
        "/contacts",
        terms.people,
        NotebookTabs,
      ),
      ...(hasNoCalendar ? [] : calendarItem),
      ...item(
        showsEverything && isTherapy,
        "/ask",
        t("Clinic AI"),
        ClinicAiIcon,
      ),
    ],
    growth: [
      ...item(
        showsEverything && allows("/broadcasts"),
        "/broadcasts",
        t("Broadcasts"),
        Megaphone,
        {
          isActive:
            pathname.startsWith("/broadcasts") || pathname === BROADCAST_WIZARD,
        },
      ),
      ...item(
        showsEverything && allows("/templates"),
        "/templates",
        t("Templates"),
        LayoutTemplate,
      ),
      ...(hasNoCalendar ? calendarItem : []),
      ...item(
        showsEverything && allows("/automations"),
        "/automations",
        t("Automations"),
        Workflow,
      ),
      ...item(showsEverything, "/agents", t("Agents"), Bot),
    ],
    general: [
      ...item(showsEverything, "/stats", t("Statistics"), BarChart3),
      ...item(shows("/settings"), "/settings", t("Settings"), Settings, {
        isActive:
          pathname.startsWith("/settings") ||
          pathname.startsWith("/integrations"),
      }),
    ],
  };
}
