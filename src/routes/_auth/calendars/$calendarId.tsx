import { useEffect } from "react";
import { createFileRoute, Navigate } from "@tanstack/react-router";
import CalendarBoard from "@/components/calendar/CalendarBoard";
import PageLoader from "@/components/PageLoader";
import SectionHeader from "@/components/SectionHeader";
import { useTranslation } from "@/hooks/useTranslation";
import { useCalendars } from "@/queries/useCalendars";
import useBoundStore from "@/stores/useBoundStore";

export const Route = createFileRoute("/_auth/calendars/$calendarId")({
  component: CalendarPage,
});

function CalendarPage() {
  const { translate: t } = useTranslation();
  const { calendarId } = Route.useParams();
  const { data: calendars } = useCalendars();
  const setCalendarId = useBoundStore((state) => state.ui.setCalendarId);
  const calendar = calendars?.find((c) => c.id === calendarId);
  const isFound = !!calendar;

  useEffect(() => {
    if (isFound) setCalendarId(calendarId);
  }, [isFound, calendarId, setCalendarId]);

  if (calendar)
    return <CalendarBoard calendar={calendar} calendars={calendars!} />;
  return (
    <>
      <SectionHeader title={t("Calendars")} hideBackButton />
      {/* Deleted, or another business's. */}
      {calendars ? <Navigate to="/calendars" replace /> : <PageLoader />}
    </>
  );
}
