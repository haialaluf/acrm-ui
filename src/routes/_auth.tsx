import PageLoader from "@/components/PageLoader";
import { createFileRoute, Navigate, Outlet } from "@tanstack/react-router";
import useBoundStore from "@/stores/useBoundStore";
import Menu from "@/components/Menu";
import MobileMenu from "@/components/MobileMenu";
import MessagesChat from "@/components/people/MessagesChat";
import { useCallback, useEffect } from "react";
import ActionCard from "@/components/ActionCard";
import { useTranslation } from "@/hooks/useTranslation";
import { Bot, Building2, MessageSquarePlus, Unplug } from "lucide-react";
import HideIfNotPermitted from "@/components/HideIfNotPermitted";
import { GATED_SECTIONS, useAccess } from "@/hooks/useAccess";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { useMenuWidth } from "@/hooks/useMenuWidth";
import { usePreloadSections } from "@/hooks/usePreloadSections";
import { useResizable } from "@/hooks/useResizable";
import { useShownLocation } from "@/hooks/useShownLocation";
import { isRtl, type Language } from "@/stores/uiSlice";
import { useCurrentAgents } from "@/queries/useAgents";
import PlanLimitBanner from "@/components/PlanLimitBanner";
import CallPanel from "@/components/calls/CallPanel";
import RecordingBar from "@/components/therapy/RecordingBar";
import OnboardingHint from "@/components/OnboardingHint";
import { NEW_ORGANIZATION_PATH, useOnboarding } from "@/hooks/useOnboarding";

export const Route = createFileRoute("/_auth")({
  component: AppLayout,
});

const MIN_PANEL_WIDTH = 300;
/** Leaves the chat room to breathe while a card is open beside it. */
const PANEL_WIDTH_WITH_CARD = 340;

function AppLayout() {
  const { translate: t, currentLanguage } = useTranslation();
  const activeOrgId = useBoundStore((state) => state.ui.activeOrgId);
  const { data: agents } = useCurrentAgents();
  const hasAiAgents = agents?.some((a) => a.ai);
  const { allows, isResolved } = useAccess();
  const storedThreadKey = useBoundStore((state) => state.ui.activeThreadKey);
  const setActiveThread = useBoundStore((state) => state.ui.setActiveThread);
  const setMessagesThread = useBoundStore(
    (state) => state.ui.setMessagesThread,
  );
  const location = useShownLocation();
  const pathname = location.pathname;
  const isEditorRoute = /^\/(automations\/[^/]+|dashboard\/edit)$/.test(
    pathname,
  );
  const isPeopleRoute = /^\/contacts(\/(?!(new|import|setup)$)|$)/.test(
    pathname,
  );
  const isDesktop = useMediaQuery("(min-width: 768px)");
  // Messages is the one page with a list beside it. Any other has the whole
  // width, and lays out for itself what it opens.
  const isMessagesRoute = pathname === "/conversations";
  // Besides Messages and Contacts: an agent's test chat, and the chat whose
  // sender is being added as a contact.
  const showsChat =
    isMessagesRoute ||
    isPeopleRoute ||
    /^\/agents\/(?!new$)[^/]+$/.test(pathname) ||
    (pathname === "/contacts/new" && isDesktop);
  const activeThreadKey = showsChat ? storedThreadKey : null;
  // On a phone an open card or chat takes the whole screen.
  const isPersonRoute =
    isPeopleRoute && (pathname !== "/contacts" || !!activeThreadKey);
  const isListPanelOpen =
    /^\/broadcasts\/[^/]+$/.test(pathname) ||
    (pathname === "/templates" &&
      !!(location.search as { template?: string }).template);
  /** Clicking a name in Messages opens the person's card beside the chat. */
  const cardContactId =
    (isMessagesRoute &&
      !!activeThreadKey &&
      (location.search as { contact?: string }).contact) ||
    null;
  const isWide = useMediaQuery("(min-width: 1440px)");
  const hidesListForCard = !!cardContactId && isDesktop && !isWide;
  /**
   * Redirect out of a section this organization cannot use yet.
   *
   * The rules live in the SURFACES table so the nav rail reads the same rows
   * instead of a hand-copied set; this file only decides what to do when a row
   * is unmet. Enforced around the one `<Outlet />` rather than route by route,
   * so a new route cannot forget to guard itself.
   *
   * The no-organization case is never gated here: there is nothing to connect
   * yet, and `redirectForOnboarding` sends it to its own onboarding pages.
   */
  const gatedSection = GATED_SECTIONS.find((prefix) =>
    pathname.startsWith(prefix),
  );
  const blockedForNoIntegrations =
    !!activeOrgId && isResolved && !!gatedSection && !allows(gatedSection);
  // Hold rather than render: showing the section and pulling it away a frame
  // later is exactly the flash the gates elsewhere exist to prevent. Only the
  // gated sections wait; everything else renders immediately.
  const holdingForIntegrations = !!activeOrgId && !isResolved && !!gatedSection;

  const onboarding = useOnboarding();
  const redirectForOnboarding =
    onboarding.isResolved && !onboarding.isAllowedPath(pathname);
  usePreloadSections(onboarding.showsEverything);

  const { isCompact, width: menuWidth } = useMenuWidth();
  const getMaxPanelWidth = useCallback(
    () => Math.floor((window.innerWidth - menuWidth) / 2),
    [menuWidth],
  );

  const {
    width: panelWidth,
    panelRef,
    handleMouseDown,
  } = useResizable({
    minWidth: MIN_PANEL_WIDTH,
    getMaxWidth: getMaxPanelWidth,
    isRtl: isRtl(currentLanguage as Language),
  });

  // Sync fragment identifier with activeThreadKey
  // i.e. /conversations#318232498042593~5551000
  useEffect(() => {
    const thread = location.hash || null;
    setActiveThread(showsChat ? thread : null);
    if (isMessagesRoute) setMessagesThread(thread);
  }, [
    location.hash,
    showsChat,
    isMessagesRoute,
    activeOrgId,
    setActiveThread,
    setMessagesThread,
  ]);

  const isMessagesChatOpen = isMessagesRoute && !!activeThreadKey;

  function getColumns() {
    if (!isDesktop) return "minmax(0, 1fr)";
    if (!isMessagesRoute) return `${menuWidth}px minmax(0, 1fr)`;
    if (cardContactId) {
      // Hidden by width, so the list keeps its place.
      const listWidth = hidesListForCard
        ? 0
        : Math.min(panelWidth ?? Infinity, PANEL_WIDTH_WITH_CARD);
      return `${menuWidth}px ${listWidth}px 1fr`;
    }
    if (panelWidth !== null) return `${menuWidth}px ${panelWidth}px 1fr`;
    return `${menuWidth}px minmax(${MIN_PANEL_WIDTH}px, 1fr) 2fr`;
  }

  return (
    <div className="flex h-[100dvh] w-screen flex-col overflow-hidden">
      <PlanLimitBanner />
      <CallPanel />
      <RecordingBar />
      <div className="app-grid" style={{ gridTemplateColumns: getColumns() }}>
        {isDesktop && <Menu isCompact={isCompact} />}
        {/* Left Panel - Router Outlet */}
        <div
          ref={panelRef}
          className={
            "flex-col overflow-hidden border-border bg-background text-foreground relative " +
            // No divider when this column is the last one on screen.
            (isMessagesRoute ? "md:border-e " : "") +
            (hidesListForCard ? "invisible " : "") +
            (isMessagesChatOpen ? "hidden md:flex" : "flex")
          }
        >
          {redirectForOnboarding ? (
            <Navigate
              to={onboarding.homePath}
              hash={(prevHash) => prevHash!}
              replace
            />
          ) : blockedForNoIntegrations ? (
            <Navigate
              to="/integrations"
              hash={(prevHash) => prevHash!}
              replace
            />
          ) : holdingForIntegrations ? (
            <PageLoader />
          ) : (
            <Outlet />
          )}
          {isMessagesRoute && !cardContactId && (
            <div
              className="resize-handle z-[60]"
              onMouseDown={handleMouseDown}
            />
          )}
        </div>

        {/* Center Panel */}
        <div
          className={
            "flex-col min-w-0 relative overflow-hidden " +
            (!isMessagesRoute
              ? "hidden"
              : activeThreadKey
                ? "flex bg-chat"
                : "hidden md:flex bg-muted")
          }
        >
          {isMessagesChatOpen ? (
            <MessagesChat contactId={cardContactId} />
          ) : (
            <div className="flex gap-[32px] items-center justify-center h-full">
              {!activeOrgId && (
                <OnboardingHint
                  icon={<Building2 className="w-[24px] h-[24px]" />}
                  title={t("Create your organization")}
                  description={t(
                    "Give it a name and an address, and you can start connecting channels and inviting your team.",
                  )}
                  to={NEW_ORGANIZATION_PATH}
                />
              )}
              {activeOrgId && (
                <>
                  {/* An agent with no channel to answer on has nothing to do, so
                    connecting comes first. */}
                  {!onboarding.step && !hasAiAgents && (
                    <ActionCard
                      icon={<Bot className="w-[24px] h-[24px]" />}
                      title={t("Create agent")}
                      to="/agents/new"
                    />
                  )}
                  {!onboarding.step && hasAiAgents && (
                    <HideIfNotPermitted surface="home.startConversation">
                      <ActionCard
                        icon={
                          <MessageSquarePlus className="w-[24px] h-[24px]" />
                        }
                        title={t("Start conversation")}
                        to="/conversations/bulk-send"
                      />
                    </HideIfNotPermitted>
                  )}
                  {/* Names no particular integration - a card that said
                    "Configure WhatsApp" would be advertising a channel to
                    someone who may want any of the other five. */}
                  {onboarding.step === "integration" && (
                    <OnboardingHint
                      icon={<Unplug className="w-[24px] h-[24px]" />}
                      title={t("Connect your first integration")}
                      description={t(
                        "Connect a channel or a lead source to start receiving messages and leads.",
                      )}
                      to="/integrations"
                    />
                  )}
                </>
              )}
            </div>
          )}
        </div>
      </div>
      {/* On a phone these screens have their own way back. */}
      {!isDesktop &&
        !activeThreadKey &&
        !isEditorRoute &&
        !isPersonRoute &&
        !isListPanelOpen && <MobileMenu />}
    </div>
  );
}
