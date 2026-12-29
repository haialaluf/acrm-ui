import PageLoader from "@/components/PageLoader";
import type { ComponentProps, ReactNode } from "react";
import { type LucideIcon } from "lucide-react";
import ContactList, { type ItemRow } from "@/components/contacts/ContactList";
import { Btn } from "@/components/leads/LeadBits";
import Empty from "@/components/people/Empty";
import SearchBar from "@/components/SearchBar";
import SectionHeader from "@/components/SectionHeader";
import { useIsMobile } from "@/hooks/useIsMobile";
import { useTranslation } from "@/hooks/useTranslation";

/** The square before the name of anything that has no picture. */
export function RowIcon({ icon: Icon }: { icon: LucideIcon }) {
  return (
    <span className="shrink-0 w-[34px] h-[34px] max-md:w-[40px] max-md:h-[40px] rounded-[10px] flex items-center justify-center bg-accent text-primary solid:bg-primary solid:text-primary-foreground">
      <Icon className="w-[17px] h-[17px]" />
    </span>
  );
}

/** A section's page: its header, tabs, one list across the whole width, and
 *  what is open beside it. */
export default function ListPage({
  title,
  search,
  onSearch,
  searchLabel,
  action,
  tabs,
  isLoading,
  error,
  rows,
  empty,
  panel,
  ...list
}: {
  title: string;
  search: string;
  onSearch: (text: string) => void;
  searchLabel: string;
  action?: ReactNode;
  tabs: ReactNode;
  isLoading: boolean;
  error?: Error | null;
  rows: ItemRow[];
  /** Shown when there is nothing here at all, rather than nothing found. */
  empty: ReactNode;
  panel?: ReactNode;
} & Pick<
  ComponentProps<typeof ContactList>,
  | "tableId"
  | "columns"
  | "nameLabel"
  | "activeKey"
  | "onOpen"
  | "scrollResetKey"
>) {
  const { translate: t } = useTranslation();
  const isMobile = useIsMobile();

  const searchBar = (
    <SearchBar
      value={search}
      onChange={onSearch}
      placeholder={searchLabel}
      className={
        isMobile
          ? "shrink-0 flex px-[20px] pt-[12px] pb-[4px]"
          : "w-[120px] @min-[620px]:w-[180px] @min-[900px]:w-[300px]"
      }
    />
  );

  return (
    <div className="h-full flex relative">
      <div className="@container grow min-w-0 flex flex-col">
        <SectionHeader
          title={title}
          hideBackButton
          action={
            <div className="flex items-center gap-[8px]">
              {!isMobile && searchBar}
              {action}
            </div>
          }
        />
        {isMobile && searchBar}
        {tabs}
        {isLoading ? (
          <PageLoader />
        ) : error ? (
          <Empty
            title={t("The list could not be loaded")}
            body={error.message}
          />
        ) : (
          <ContactList
            {...list}
            placeKey={`${title} ${String(list.scrollResetKey)}`}
            rows={rows}
            dense={!isMobile}
            nameLabel={isMobile ? undefined : list.nameLabel}
            empty={
              search.trim() ? (
                <Empty title={t("No results")}>
                  <Btn onClick={() => onSearch("")}>{t("Clear search")}</Btn>
                </Empty>
              ) : (
                empty
              )
            }
          />
        )}
      </div>
      {panel}
    </div>
  );
}
