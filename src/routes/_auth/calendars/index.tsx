import PageLoader from "@/components/PageLoader";
import { createFileRoute, Navigate, useNavigate } from "@tanstack/react-router";
import { CalendarDays } from "lucide-react";
import { Btn } from "@/components/leads/LeadBits";
import Empty from "@/components/people/Empty";
import SectionHeader from "@/components/SectionHeader";
import { useTranslation } from "@/hooks/useTranslation";
import { useCalendars } from "@/queries/useCalendars";
import useBoundStore from "@/stores/useBoundStore";

export const Route = createFileRoute("/_auth/calendars/")({
  component: OpenCalendar,
});

/** Straight to a calendar: the one looked at last, or the first. */
function OpenCalendar() {
  const { translate: t } = useTranslation();
  const navigate = useNavigate();
  const { data: calendars, error } = useCalendars();
  const lastId = useBoundStore((state) => state.ui.calendarId);
  const calendar = calendars?.find((c) => c.id === lastId) ?? calendars?.[0];

  return (
    <>
      <SectionHeader title={t("Calendars")} />
      {calendar && (
        <Navigate
          to="/calendars/$calendarId"
          params={{ calendarId: calendar.id }}
          replace
        />
      )}
      {calendars && !calendar ? (
        <Empty
          icon={<CalendarDays className="w-[24px] h-[24px]" />}
          title={t("No calendars yet")}
          body={t(
            "Add one with your working hours, and appointments can be booked in it.",
          )}
        >
          <Btn
            kind="primary"
            onClick={() => void navigate({ to: "/calendars/new" })}
          >
            {t("Add calendar")}
          </Btn>
        </Empty>
      ) : error ? (
        <Empty title={t("The list could not be loaded")} body={error.message} />
      ) : (
        <PageLoader />
      )}
    </>
  );
}
