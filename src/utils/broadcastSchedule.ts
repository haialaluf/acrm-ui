import dayjs, { type Dayjs } from "dayjs";

/** Mirrors send_broadcast's limit: header media is deleted 30 days after the
 *  last send, so a later send would go out without it. */
export const MAX_BROADCAST_SCHEDULE_DAYS = 30;

export function isOutsideBroadcastWindow(d: Dayjs | null | undefined) {
  if (!d) return false;
  return (
    d.isBefore(dayjs().startOf("day")) ||
    d.isAfter(dayjs().add(MAX_BROADCAST_SCHEDULE_DAYS, "day").endOf("day"))
  );
}
