import useBoundStore from "@/stores/useBoundStore";
import { filters, Filters } from "@/stores/uiSlice";
import { useTranslation } from "@/hooks/useTranslation";

export default function ChatFilter() {
  const appliedFilter = useBoundStore((state) => state.ui.filter);
  const setFilter = useBoundStore((state) => state.ui.setFilter);

  const { translate: t } = useTranslation();

  const filterNames: { [key in Filters]: string } = {
    todas: t("all"),
    pendientes: t("pending"),
    "24h": t("24h"),
    archivadas: t("archived"),
  };

  return (
    <div className="px-[20px] pb-[12px] pt-[12px] flex gap-[8px] w-full overflow-x-auto scrollbar-hide shrink-0">
      {(Object.keys(filters) as Filters[]).map((filter) => (
        <button
          key={filter}
          className={
            "text-[14px] text-nowrap first-letter:uppercase px-[12px] py-[6px] rounded-full" +
            (filter === appliedFilter
              ? " text-foreground bg-primary/10 hover:bg-primary/20 border border-primary solid:bg-primary solid:hover:bg-primary/90 solid:font-semibold solid:text-primary-foreground"
              : " text-foreground bg-background hover:bg-accent border border-border solid:border-input solid:font-medium")
          }
          onClick={() => {
            setFilter(filter);
          }}
        >
          {filterNames[filter]}
        </button>
      ))}
    </div>
  );
}
