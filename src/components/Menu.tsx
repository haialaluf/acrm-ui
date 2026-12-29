import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { useMenuSections, type MenuItem } from "@/hooks/useMenuSections";
import { useTranslation } from "@/hooks/useTranslation";
import useBoundStore from "@/stores/useBoundStore";
import AccountMenu from "./AccountMenu";
import MenuLink, { menuLinkClass } from "./MenuLink";

export default function Menu({ isCompact }: { isCompact: boolean }) {
  const { translate: t } = useTranslation();
  const setMenuCollapsed = useBoundStore((state) => state.ui.setMenuCollapsed);
  const { overview, daily, growth, general } = useMenuSections();
  const layout = isCompact ? "stacked" : "row";
  const CollapseIcon = isCompact ? PanelLeftOpen : PanelLeftClose;

  const links = (items: MenuItem[]) =>
    items.map((item) => <MenuLink key={item.to} item={item} layout={layout} />);

  const group = (title: string, items: MenuItem[]) =>
    items.length > 0 && (
      <div
        className={`flex flex-col gap-[2px] ${isCompact ? "px-[4px] pt-[8px]" : "px-[10px] pt-[10px]"}`}
      >
        {!isCompact && (
          <div className="px-[10px] pt-[4px] pb-[2px] text-[13px] text-muted-foreground">
            {title}
          </div>
        )}
        {links(items)}
      </div>
    );

  return (
    <div className="main-menu min-w-0 min-h-0 z-10 flex flex-col bg-sidebar text-sidebar-foreground border-e border-sidebar-border">
      <div className="shrink-0 h-[60px] border-b border-border">
        <AccountMenu isCompact={isCompact} />
      </div>
      <nav
        aria-label={t("Main menu")}
        className="grow min-h-0 flex flex-col overflow-y-auto overflow-x-hidden scrollbar-hide"
      >
        {overview.length > 0 && (
          <div className={`pt-[10px] ${isCompact ? "px-[4px]" : "px-[10px]"}`}>
            {links(overview)}
          </div>
        )}
        {group(t("Daily work"), daily)}
        {group(t("Marketing and automation"), growth)}
        <div
          className={`mt-auto flex flex-col gap-[2px] pt-[10px] pb-[10px] ${isCompact ? "px-[4px]" : "px-[10px]"}`}
        >
          {links(general)}
          <button
            type="button"
            className={menuLinkClass(layout) + " text-muted-foreground"}
            onClick={() => setMenuCollapsed(!isCompact)}
          >
            <CollapseIcon className="w-[20px] h-[20px] shrink-0 rtl:-scale-x-100" />
            {isCompact ? t("Expand") : t("Collapse")}
          </button>
        </div>
      </nav>
    </div>
  );
}
