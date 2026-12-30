import { useState } from "react";
import { Ellipsis } from "lucide-react";
import BottomSheet from "@/components/BottomSheet";
import { useMenuSections } from "@/hooks/useMenuSections";
import { useTranslation } from "@/hooks/useTranslation";
import AccountMenu from "./AccountMenu";
import MenuLink, { menuLinkClass } from "./MenuLink";

const BAR_ITEMS = 4;

/** The phone's menu: the first sections in a bar, the rest behind "More". */
export default function MobileMenu() {
  const { translate: t } = useTranslation();
  const { overview, daily, growth, general } = useMenuSections();
  const [isOpen, setIsOpen] = useState(false);
  const items = [...overview, ...daily, ...growth, ...general];
  const inBar = items.slice(0, BAR_ITEMS);
  const inSheet = items.slice(BAR_ITEMS);
  const close = () => setIsOpen(false);

  return (
    <nav
      aria-label={t("Main menu")}
      className="main-menu shrink-0 grid grid-flow-col auto-cols-fr gap-[2px] px-[6px] pt-[4px] pb-[calc(4px+env(safe-area-inset-bottom))] bg-sidebar border-t border-sidebar-border"
    >
      {inBar.map((item) => (
        <MenuLink key={item.to} item={item} layout="stacked" />
      ))}
      <button
        type="button"
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        className={menuLinkClass(
          "stacked",
          inSheet.some((item) => item.isActive),
        )}
        onClick={() => setIsOpen(true)}
      >
        <Ellipsis className="w-[20px] h-[20px] shrink-0" />
        {t("More")}
      </button>
      {isOpen && (
        <BottomSheet
          title={t("More")}
          header={<AccountMenu onNavigate={close} />}
          onClose={close}
        >
          <div className="flex flex-col gap-[2px] p-[10px]">
            {inSheet.map((item) => (
              <MenuLink
                key={item.to}
                item={item}
                layout="row"
                onClick={close}
              />
            ))}
          </div>
        </BottomSheet>
      )}
    </nav>
  );
}
