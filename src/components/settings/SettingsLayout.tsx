import { Outlet, useNavigate } from "@tanstack/react-router";
import MenuLink from "@/components/MenuLink";
import SectionHeader from "@/components/SectionHeader";
import Tabs, { Tab } from "@/components/Tabs";
import { useIsMobile } from "@/hooks/useIsMobile";
import { useOnboarding } from "@/hooks/useOnboarding";
import { useSettingsSections } from "@/hooks/useSettingsSections";
import { useTranslation } from "@/hooks/useTranslation";

/** Settings: its own menu, always in view, and the page chosen in it. */
export default function SettingsLayout() {
  const { translate: t } = useTranslation();
  const navigate = useNavigate();
  const isMobile = useIsMobile();
  const { step } = useOnboarding();
  const sections = useSettingsSections();
  // Until there is an organization there is nothing else here to set.
  const hasMenu = step !== "organization";

  return (
    <div className="h-full flex max-md:flex-col">
      {hasMenu && isMobile && (
        <Tabs label={t("Settings")}>
          {sections.map(({ to, label, isActive }) => (
            <Tab
              key={to}
              active={isActive}
              onClick={() => void navigate({ to })}
            >
              {label}
            </Tab>
          ))}
        </Tabs>
      )}
      {hasMenu && !isMobile && (
        <div className="shrink-0 w-[220px] flex flex-col border-e border-border">
          <SectionHeader title={t("Settings")} hideBackButton />
          <nav
            aria-label={t("Settings")}
            className="grow min-h-0 overflow-y-auto flex flex-col gap-[2px] p-[10px]"
          >
            {sections.map((section) => (
              <MenuLink key={section.to} item={section} layout="row" />
            ))}
          </nav>
        </div>
      )}
      {/* On a phone the page's header goes above the menu, where every other
          page has it. */}
      <div className="grow min-w-0 min-h-0 flex flex-col max-md:contents max-md:[&>.header]:order-first">
        <Outlet />
      </div>
    </div>
  );
}
