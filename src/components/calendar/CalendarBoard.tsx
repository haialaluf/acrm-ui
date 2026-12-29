import { useMemo, useState } from "react";
import { Calendar, dayjsLocalizer, type View, Views } from "react-big-calendar";
import { ConfigProvider, Dropdown, Segmented } from "antd";
import { useNavigate } from "@tanstack/react-router";
import dayjs from "dayjs";
import "dayjs/locale/es";
import "dayjs/locale/en";
import "dayjs/locale/pt";
import "dayjs/locale/fr";
import "dayjs/locale/he";
import {
  ChevronLeft,
  ChevronRight,
  Link2,
  MoreVertical,
  Pencil,
  Plus,
  Smartphone,
  Trash2,
} from "lucide-react";
import "react-big-calendar/lib/css/react-big-calendar.css";
import "./calendarBoard.css";

import { useTranslation } from "@/hooks/useTranslation";
import { isRtl } from "@/stores/uiSlice";
import { useCurrentAgent } from "@/queries/useAgents";
import { type CalendarRow, useDeleteCalendar } from "@/queries/useCalendars";
import {
  type AppointmentRow,
  useAppointments,
  useBusyTimes,
  useCreateAppointment,
  useDeleteAppointment,
  useUpdateAppointment,
} from "@/queries/useAppointments";
import {
  toMin,
  WEEKDAYS,
  workingDayIndexSet,
  workingHoursBounds,
} from "@/utils/calendar";
import { isAdminRole } from "@/utils/roles";
import ConfirmModal from "@/components/ConfirmModal";
import { Btn, IconBtn } from "@/components/leads/LeadBits";
import SectionHeader from "@/components/SectionHeader";
import SidePanel from "@/components/SidePanel";
import Tabs, { Tab } from "@/components/Tabs";
import MeetingModal, { MeetingForm, type MeetingDraft } from "./MeetingModal";
import ShareBookingLinkModal from "./ShareBookingLinkModal";
import SyncToPhoneModal from "./SyncToPhoneModal";

/** With the timezone plugin, which other pages load, the library shows the grid
 *  hours off. The board is always in the viewer's own time. */
const localDayjs = new Proxy(dayjs, {
  get: (target, key) =>
    key === "tz" ? undefined : (Reflect.get(target, key) as unknown),
});

type CalEvent = {
  id: string;
  title: string;
  start: Date;
  end: Date;
  /** Someone else's contact: only the time is known. */
  isBusy?: boolean;
};

const BOARD_COMPONENTS = {
  month: {
    event: ({ title }: { title: React.ReactNode }) => (
      <span dir="auto" className="block w-fit max-w-full truncate">
        {title}
      </span>
    ),
  },
};

const BOARD_VIEWS: View[] = [Views.MONTH, Views.WEEK, Views.DAY];

// The board only exposes month/week/day, all of which are valid dayjs units;
// map the RBC view to the unit prev/next navigation steps by.
function navUnit(view: View): "month" | "week" | "day" {
  if (view === Views.MONTH) return "month";
  if (view === Views.DAY) return "day";
  return "week";
}

/** The calendars page: the chosen calendar across the whole width, the others
 *  one tab away, and an open appointment beside it. */
export default function CalendarBoard({
  calendar,
  calendars,
}: {
  calendar: CalendarRow;
  calendars: CalendarRow[];
}) {
  const calendarId = calendar.id;
  const navigate = useNavigate();
  const { translate: t, currentLanguage } = useTranslation();
  const rtl = isRtl(currentLanguage);

  const { data: me } = useCurrentAgent();
  const isMember = !!me && !isAdminRole(me.extra?.role);
  const { data: appointments } = useAppointments(calendarId);
  const createAppointment = useCreateAppointment();
  const updateAppointment = useUpdateAppointment();
  const deleteAppointment = useDeleteAppointment();
  const deleteCalendar = useDeleteCalendar();

  // Week view is fine on desktop but shows 7 columns in a ~375px phone panel,
  // so open on the roomier Day view when the board first loads on mobile.
  const [view, setView] = useState<View>(() =>
    window.matchMedia("(min-width: 768px)").matches ? Views.WEEK : Views.DAY,
  );
  const [date, setDate] = useState(() => new Date());
  const [modal, setModal] = useState<{
    mode: "new" | "edit";
    draft: MeetingDraft;
  } | null>(null);
  const [sharing, setSharing] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  const { data: busyTimes } = useBusyTimes(
    calendarId,
    {
      // The month view also shows the days around the month.
      from: dayjs(date).startOf("month").subtract(1, "week").toISOString(),
      to: dayjs(date).endOf("month").add(1, "week").toISOString(),
    },
    isMember,
  );

  // dayjs is the shared instance the localizer formats through; align it with
  // the active UI language so weekday/month labels are localized.
  const localizer = useMemo(() => {
    dayjs.locale(currentLanguage);
    return dayjsLocalizer(localDayjs);
  }, [currentLanguage]);

  const messages = useMemo(
    () => ({
      today: t("Today"),
      previous: t("Previous"),
      next: t("Next"),
      month: t("Month"),
      week: t("Week"),
      day: t("Day"),
      agenda: t("Agenda"),
      date: t("Date"),
      time: t("Time"),
      event: t("Quote"),
      noEventsInRange: t("No appointments in this range"),
      showMore: (n: number) => `+ ${n} ${t("more")}`,
    }),
    [t],
  );

  const events = useMemo<CalEvent[]>(() => {
    const own = (appointments ?? []).map((a: AppointmentRow) => ({
      id: a.id,
      title: a.title || t("(Untitled)"),
      start: new Date(a.starts_at),
      end: new Date(a.ends_at),
    }));
    const ownIds = new Set(own.map(({ id }) => id));
    const busy = (isMember ? (busyTimes ?? []) : [])
      .filter(({ id }) => !ownIds.has(id))
      .map(({ id, starts_at, ends_at }) => ({
        id,
        title: t("Busy"),
        start: new Date(starts_at),
        end: new Date(ends_at),
        isBusy: true,
      }));
    return [...own, ...busy];
  }, [appointments, busyTimes, isMember, t]);

  const bounds = useMemo(
    () => workingHoursBounds(calendar.working_hours ?? {}),
    [calendar],
  );

  // The library squeezes what falls outside the shown hours into its edge.
  const shownHours = useMemo(() => {
    const hours = events
      .filter(({ start }) => dayjs(start).isSame(date, navUnit(view)))
      .flatMap(({ start, end }) => [
        start.getHours(),
        dayjs(end).isSame(start, "day")
          ? end.getHours() + (end.getMinutes() ? 1 : 0)
          : 24,
      ]);
    const { min, max } = bounds;
    const first = Math.min(min.getHours(), ...hours);
    const last = Math.max(
      max.getHours() + (max.getMinutes() ? 1 : 0),
      ...hours,
    );

    return {
      min: first < min.getHours() ? dayjs(min).hour(first).toDate() : min,
      max:
        last > 23
          ? dayjs(max).endOf("day").toDate()
          : last > max.getHours() + (max.getMinutes() ? 1 : 0)
            ? dayjs(max).hour(last).minute(0).toDate()
            : max,
    };
  }, [events, bounds, date, view]);

  const workSet = useMemo(
    () => workingDayIndexSet(calendar.working_hours ?? {}),
    [calendar],
  );

  // Grey out the gap between two working-hour windows on an otherwise-open
  // day (e.g. a lunch break) - dayPropGetter only handles fully-closed days.
  function slotPropGetter(slot: Date) {
    const windows = calendar.working_hours?.[WEEKDAYS[slot.getDay()].key];
    if (!windows?.length) return {};
    const minutes = slot.getHours() * 60 + slot.getMinutes();
    const inside = windows.some(
      (w) => minutes >= toMin(w.from) && minutes < toMin(w.to),
    );
    return inside ? {} : { className: "board-closed" };
  }

  function openNew(start: Date, end: Date) {
    setModal({
      mode: "new",
      draft: { title: "", start, end },
    });
  }

  function newMeeting() {
    const start = dayjs(date)
      .hour(bounds.min.getHours())
      .minute(bounds.min.getMinutes())
      .second(0)
      .toDate();
    openNew(start, dayjs(start).add(45, "minute").toDate());
  }

  function saveMeeting(m: MeetingDraft) {
    if (m.id) {
      updateAppointment.mutate(
        {
          id: m.id,
          title: m.title,
          starts_at: m.start.toISOString(),
          ends_at: m.end.toISOString(),
        },
        { onSuccess: () => setModal(null) },
      );
    } else {
      createAppointment.mutate(
        {
          calendar_id: calendarId,
          title: m.title,
          starts_at: m.start.toISOString(),
          ends_at: m.end.toISOString(),
        },
        { onSuccess: () => setModal(null) },
      );
    }
  }

  function deleteMeeting() {
    if (!modal?.draft.id) return;
    deleteAppointment.mutate(
      { id: modal.draft.id, calendar_id: calendarId },
      { onSuccess: () => setModal(null) },
    );
  }

  const label = dayjs(date)
    .locale(currentLanguage)
    .format(view === Views.DAY ? "dddd, D MMMM YYYY" : "MMMM YYYY");

  const meeting = {
    saving: createAppointment.isPending || updateAppointment.isPending,
    deleting: deleteAppointment.isPending,
    onSave: saveMeeting,
    onDelete: deleteMeeting,
    onClose: () => setModal(null),
  };

  return (
    <div className="h-full flex relative">
      <div className="@container grow min-w-0 flex flex-col">
        <SectionHeader
          title={t("Calendars")}
          hideBackButton
          action={
            <div className="flex items-center gap-[8px]">
              <Btn
                className="@max-[620px]:hidden"
                onClick={() => setSharing(true)}
              >
                <Link2 className="w-[16px] h-[16px]" />
                {t("Share link")}
              </Btn>
              <Dropdown
                trigger={["click"]}
                menu={{
                  items: [
                    {
                      key: "share",
                      label: t("Share link"),
                      icon: <Link2 className="w-[15px] h-[15px]" />,
                      onClick: () => setSharing(true),
                    },
                    // Phones are connected to the whole calendar.
                    !isMember && {
                      key: "sync",
                      label: t("Sync with iPhone or Google Calendar"),
                      icon: <Smartphone className="w-[15px] h-[15px]" />,
                      onClick: () => setSyncing(true),
                    },
                    { type: "divider" as const },
                    {
                      key: "edit",
                      label: t("Edit calendar"),
                      icon: <Pencil className="w-[15px] h-[15px]" />,
                      onClick: () =>
                        void navigate({
                          to: "/calendars/edit/$calendarId",
                          params: { calendarId },
                        }),
                    },
                    {
                      key: "add",
                      label: t("Add calendar"),
                      icon: <Plus className="w-[15px] h-[15px]" />,
                      onClick: () => void navigate({ to: "/calendars/new" }),
                    },
                    !isMember && {
                      key: "delete",
                      label: t("Delete calendar"),
                      icon: <Trash2 className="w-[15px] h-[15px]" />,
                      danger: true,
                      onClick: () => setIsDeleting(true),
                    },
                  ].filter((item) => !!item),
                }}
              >
                <button
                  type="button"
                  className="w-[36px] h-[36px] rounded-[10px] flex items-center justify-center border border-border text-tonal-foreground solid:border-primary solid:bg-background hover:bg-accent"
                  title={t("Options")}
                >
                  <MoreVertical className="w-[17px] h-[17px]" />
                </button>
              </Dropdown>
              <button
                type="button"
                className="btn-gradient header-action"
                title={t("New appointment")}
                onClick={newMeeting}
              >
                <Plus className="w-[17px] h-[17px]" />
                <span className="@max-[420px]:sr-only">
                  {t("New appointment")}
                </span>
              </button>
            </div>
          }
        />

        <Tabs
          label={t("Calendars")}
          end={
            <div className="flex flex-wrap items-center gap-x-[10px] gap-y-[6px] px-[12px] py-[6px] max-md:w-full">
              <span className="text-[15px] font-semibold capitalize max-md:grow">
                {label}
              </span>
              <div className="flex items-center">
                <IconBtn
                  title={t("Previous")}
                  aria-label={t("Previous")}
                  onClick={() =>
                    setDate((d) => dayjs(d).subtract(1, navUnit(view)).toDate())
                  }
                >
                  <ChevronLeft className="w-[18px] h-[18px]" />
                </IconBtn>
                <Btn className="!h-[32px]" onClick={() => setDate(new Date())}>
                  {t("Today")}
                </Btn>
                <IconBtn
                  title={t("Next")}
                  aria-label={t("Next")}
                  onClick={() =>
                    setDate((d) => dayjs(d).add(1, navUnit(view)).toDate())
                  }
                >
                  <ChevronRight className="w-[18px] h-[18px]" />
                </IconBtn>
              </div>
              <ConfigProvider
                theme={{
                  components: {
                    Segmented: {
                      itemSelectedBg: "var(--card)",
                      itemSelectedColor: "var(--foreground)",
                      itemColor: "var(--muted-foreground)",
                      trackBg: "var(--muted)",
                      borderRadiusSM: 9999,
                      borderRadius: 9999,
                    },
                  },
                }}
              >
                <Segmented<View>
                  shape="round"
                  value={view}
                  onChange={setView}
                  options={[
                    { label: t("Month"), value: Views.MONTH },
                    { label: t("Week"), value: Views.WEEK },
                    { label: t("Day"), value: Views.DAY },
                  ]}
                />
              </ConfigProvider>
            </div>
          }
        >
          {calendars.map(({ id, name }) => (
            <Tab
              key={id}
              active={id === calendarId}
              onClick={() => {
                setModal(null);
                void navigate({
                  to: "/calendars/$calendarId",
                  params: { calendarId: id },
                  replace: true,
                });
              }}
            >
              {name}
            </Tab>
          ))}
        </Tabs>

        <div className="grow min-h-0 px-[20px] py-[16px]">
          <Calendar<CalEvent>
            rtl={rtl}
            culture={currentLanguage}
            localizer={localizer}
            events={events}
            view={view}
            date={date}
            onView={setView}
            onNavigate={setDate}
            views={BOARD_VIEWS}
            components={BOARD_COMPONENTS}
            messages={messages}
            selectable
            popup
            min={shownHours.min}
            max={shownHours.max}
            step={30}
            timeslots={2}
            onSelectSlot={({ start, end }) =>
              openNew(start as Date, end as Date)
            }
            onSelectEvent={(ev) =>
              !ev.isBusy &&
              setModal({
                mode: "edit",
                draft: {
                  id: ev.id,
                  title: ev.title === t("(Untitled)") ? "" : ev.title,
                  start: ev.start,
                  end: ev.end,
                },
              })
            }
            dayPropGetter={(d) =>
              workSet.has(d.getDay()) ? {} : { className: "board-closed" }
            }
            eventPropGetter={({ end, isBusy }) => ({
              className: [
                end < new Date() && "board-past",
                isBusy && "board-busy",
              ]
                .filter(Boolean)
                .join(" "),
            })}
            slotPropGetter={slotPropGetter}
            style={{ height: "100%" }}
          />
        </div>
      </div>

      {modal?.mode === "edit" && (
        <SidePanel label={t("Edit appointment")} onClose={meeting.onClose}>
          <div className="grow overflow-y-auto px-[20px] pb-[24px]">
            <h2 className="text-[18px] font-semibold mb-[8px]">
              {t("Edit appointment")}
            </h2>
            <MeetingForm
              key={modal.draft.id}
              mode="edit"
              draft={modal.draft}
              {...meeting}
            />
          </div>
        </SidePanel>
      )}
      <MeetingModal
        open={modal?.mode === "new"}
        mode="new"
        draft={modal?.draft ?? null}
        {...meeting}
      />

      <ShareBookingLinkModal
        open={sharing}
        calendarId={calendarId}
        onClose={() => setSharing(false)}
      />

      <SyncToPhoneModal
        open={syncing}
        calendarId={calendarId}
        onClose={() => setSyncing(false)}
      />

      <ConfirmModal
        open={isDeleting}
        onCancel={() => setIsDeleting(false)}
        title={t("Delete calendar")}
        confirmLabel={t("Delete")}
        loading={deleteCalendar.isPending}
        onConfirm={() =>
          deleteCalendar.mutate(calendarId, {
            onSuccess: () => void navigate({ to: "/calendars", replace: true }),
          })
        }
        body={
          <>
            <p className="text-[15px] text-foreground">
              {t("Delete this calendar?")}
            </p>
            <p className="text-[14px] font-medium text-foreground mt-1">
              {calendar.name}
            </p>
            <p className="text-[13px] text-muted-foreground mt-2">
              {t("This action cannot be undone.")}
            </p>
          </>
        }
      />
    </div>
  );
}
