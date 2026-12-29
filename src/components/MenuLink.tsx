import { useState } from "react";
import { Link } from "@tanstack/react-router";
import type { MenuItem } from "@/hooks/useMenuSections";
import { useTranslation } from "@/hooks/useTranslation";
import { useWorkspace } from "@/hooks/useWorkspace";
import { useDueTodayCount } from "@/queries/useLeads";
import { usePeople } from "@/queries/usePeople";
import { fill } from "@/utils/fill";

/** `row`: icon and name on one line. `stacked`: the name under the icon. */
export type MenuLinkLayout = "row" | "stacked";

const LAYOUT: Record<MenuLinkLayout, string> = {
  row: "flex-row gap-[14px] min-h-[40px] px-[10px] text-[15px]",
  stacked:
    "flex-col justify-center gap-[2px] min-h-[52px] py-[5px] text-[12px] text-center",
};

export const menuLinkClass = (layout: MenuLinkLayout, isActive = false) =>
  `relative w-full flex items-center rounded-[10px] ${LAYOUT[layout]} ${
    isActive ? "tonal font-semibold" : "text-sidebar-foreground hover:bg-muted"
  }`;

/** Its number is what "To do today" shows on the page. Counting a clinic's
 *  also takes sessions and reports, so a clinic always loads its people. */
function TodayCount({
  layout,
  isOpening,
}: {
  layout: MenuLinkLayout;
  /** The page is open or about to be, so its people load. */
  isOpening: boolean;
}) {
  const { translate: t } = useTranslation();
  const { isTherapy } = useWorkspace();
  const { people, isPending } = usePeople({
    load: isTherapy || isOpening,
    needsActivity: false,
  });
  const dueToday = useDueTodayCount(isPending && !isTherapy && !isOpening);
  const count = isPending
    ? dueToday
    : people.filter((p) => p.needsToday).length;
  if (!count) return null;

  return (
    <span
      dir="ltr"
      title={fill(t, "{n} to do today", { n: count })}
      className={
        "rounded-full bg-primary text-primary-foreground font-semibold text-center " +
        (layout === "row"
          ? "min-w-[22px] px-[6px] text-[13px] leading-[20px]"
          : "absolute top-[2px] start-1/2 ms-[6px] min-w-[18px] px-[4px] text-[12px] leading-[17px]")
      }
    >
      {count > 99 ? "99+" : count}
    </span>
  );
}

export default function MenuLink({
  item,
  layout,
  onClick,
}: {
  item: MenuItem;
  layout: MenuLinkLayout;
  onClick?: () => void;
}) {
  const { to, hash, label, icon: Icon, isActive } = item;
  const [isNearby, setIsNearby] = useState(false);

  return (
    <Link
      to={to}
      hash={hash}
      activeOptions={{ exact: true }}
      aria-current={isActive ? "page" : undefined}
      onClick={onClick}
      onPointerEnter={() => setIsNearby(true)}
      onFocus={() => setIsNearby(true)}
      className="block min-w-0 rounded-[10px]"
    >
      <div className={menuLinkClass(layout, isActive)}>
        <Icon className="w-[20px] h-[20px] stroke-[2] shrink-0" />
        <span
          className={`truncate ${layout === "row" ? "grow text-start" : "max-w-full"}`}
        >
          {label}
        </span>
        {to === "/contacts" && (
          <TodayCount layout={layout} isOpening={isActive || isNearby} />
        )}
      </div>
    </Link>
  );
}
