import { fetchAllPages, type PageRequest } from "./fetchAllPages";

/** How long a write can take to show up after the time it is stamped with. */
const OVERLAP_MS = 2 * 60 * 1000;
const FULL_READ_EVERY_MS = 60 * 60 * 1000;

export type ListSource<T> = {
  keyOf: (row: T) => string;
  fetchPage: (page: PageRequest) => Promise<T[]>;
  /** When anything in the list was last written, by the server's clock. */
  fetchLastChange: () => Promise<string | null>;
  /** Rows written after `since`, and the keys of those that left the list. */
  fetchChanges: (
    since: string,
    cached: T[],
  ) => Promise<{ rows: T[]; gone: string[] }>;
  /** Whether the server still has exactly this many rows: a deleted row leaves
   *  nothing behind to find it by. */
  isComplete: (rows: T[]) => Promise<boolean>;
  compare: (a: T, b: T) => number;
};

export type ListOptions = {
  /** False follows the list once something else has loaded it. */
  load?: boolean;
};

type LastRead = {
  changedAt: string | null;
  /** When `changedAt` was first seen, by this device's clock. */
  seenAt: number;
  readAt: number;
  fullReadAt: number;
};
const lastReads = new Map<string, LastRead>();

/**
 * Reads a whole list, or only what changed when `cached` holds an earlier read
 * of it. `id` names the list and who is reading it.
 */
export async function readList<T>(
  id: string,
  source: ListSource<T>,
  cached: T[] | undefined,
  signal: AbortSignal,
): Promise<T[]> {
  const last = cached && lastReads.get(id);
  const lastChange = source.fetchLastChange();
  // Awaited below; a failed read must not also be reported as unhandled.
  lastChange.catch(() => {});

  const readAt = Date.now();

  // A cancelled read is thrown away, so the next one starts where it did.
  const remember = async (fullReadAt: number) => {
    const changedAt = await lastChange;
    if (signal.aborted) return;
    const isSame = !!last && last.changedAt === changedAt;
    const seenAt = isSame ? last.seenAt : readAt;
    lastReads.set(id, { changedAt, seenAt, readAt, fullReadAt });
  };

  if (last?.changedAt && readAt - last.fullReadAt < FULL_READ_EVERY_MS) {
    // Once nothing can still show up from before the last change, only newer
    // ones are read. Otherwise a large import would be read again every time.
    const isSettled = last.readAt - last.seenAt >= OVERLAP_MS;
    const { rows, gone } = await source.fetchChanges(
      isSettled
        ? last.changedAt
        : new Date(Date.parse(last.changedAt) - OVERLAP_MS).toISOString(),
      cached!,
    );
    const byKey = new Map(cached!.map((row) => [source.keyOf(row), row]));
    for (const key of gone) byKey.delete(key);
    for (const row of rows) byKey.set(source.keyOf(row), row);
    const merged = [...byKey.values()];

    if (await source.isComplete(merged)) {
      await remember(last.fullReadAt);
      return merged.sort(source.compare);
    }
  }

  const all = await fetchAllPages(source.keyOf, source.fetchPage);
  await remember(readAt);
  return all.sort(source.compare);
}
