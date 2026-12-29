import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import FilterPill from "@/components/FilterPill";
import Ltr from "@/components/Ltr";
import PeriodPicker from "@/components/PeriodPicker";
import RefreshControl from "@/components/RefreshControl";
import Spinner from "@/components/Spinner";
import type { usePageRefresh } from "@/hooks/usePageRefresh";
import { useTranslation } from "@/hooks/useTranslation";
import StatsPanel from "../StatsPanel";

/** What the monitoring pages have in common: which number or domain, over how
 *  long, and how fresh it all is. */
export default function HealthPage({
  address,
  addresses,
  onAddressChange,
  days,
  onDaysChange,
  refresh,
  lastCheckedAt,
  details,
  isLoading,
  children,
}: {
  address: string | null;
  addresses: string[];
  onAddressChange: (address: string) => void;
  days: number;
  onDaysChange: (days: number) => void;
  refresh: ReturnType<typeof usePageRefresh>;
  lastCheckedAt?: string | null;
  /** More about the address, on the same line. */
  details?: ReactNode;
  isLoading: boolean;
  children: ReactNode;
}) {
  const { translate: t, currentLanguage } = useTranslation();

  return (
    <StatsPanel>
      <header className="flex items-center justify-between gap-x-[16px] gap-y-[10px] flex-wrap">
        <div className="min-w-0 flex items-center gap-[8px] text-[13px] text-muted-foreground flex-wrap">
          <Ltr>{address}</Ltr>
          {lastCheckedAt && (
            <>
              <span>·</span>
              <span>
                {t("Last checked")}{" "}
                {new Date(lastCheckedAt).toLocaleString(currentLanguage, {
                  day: "numeric",
                  month: "short",
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </span>
            </>
          )}
          {details}
        </div>
        <div className="flex items-center gap-x-[14px] gap-y-[6px] flex-wrap">
          <RefreshControl {...refresh} />
          <PeriodPicker days={days} onChange={onDaysChange} />
        </div>
      </header>

      {addresses.length > 1 && (
        <div className="flex gap-[6px] flex-wrap">
          {addresses.map((one) => (
            <FilterPill
              key={one}
              label={one}
              active={address === one}
              onClick={() => onAddressChange(one)}
            />
          ))}
        </div>
      )}

      {isLoading ? <HealthLoading /> : children}
    </StatsPanel>
  );
}

export function HealthLoading() {
  return (
    <div className="flex justify-center p-[32px] appear-late">
      <Spinner size={24} className="text-muted-foreground" />
    </div>
  );
}

/** Stands in for the hero when the poller has no data yet. */
export function NotYetChecked({
  icon: Icon,
  title,
  body,
}: {
  icon: LucideIcon;
  title: string;
  body: string;
}) {
  return (
    <section className="bg-popover border border-border rounded-[16px] p-[20px] flex items-start gap-[12px]">
      <span className="rounded-full bg-muted p-[8px] shrink-0">
        <Icon className="w-[18px] h-[18px] text-muted-foreground" />
      </span>
      <div className="min-w-0">
        <div className="text-[14px] font-semibold">{title}</div>
        <div className="text-[13px] text-muted-foreground mt-[2px] leading-relaxed">
          {body}
        </div>
      </div>
    </section>
  );
}

export function NothingConnected({
  icon: Icon,
  title,
  body,
}: {
  icon: LucideIcon;
  title: string;
  body: string;
}) {
  return (
    <div className="flex flex-col items-center text-center gap-[10px] p-[32px] max-w-[420px] mx-auto">
      <span className="rounded-full bg-muted p-[12px]">
        <Icon className="w-[24px] h-[24px] text-muted-foreground" />
      </span>
      <div className="text-[15px] font-medium">{title}</div>
      <div className="text-[13px] text-muted-foreground leading-relaxed">
        {body}
      </div>
    </div>
  );
}
