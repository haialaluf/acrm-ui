import { useCallback, useSyncExternalStore } from "react";
import {
  type Query,
  type QueryKey,
  matchQuery,
  useQueryClient,
} from "@tanstack/react-query";

/** Set in a query's `meta` when it may not run more often, not even on
 *  request. */
const minInterval = (query: Query) =>
  query.meta?.minRefreshInterval as number | undefined;

const lastTried = ({ state }: Query) =>
  Math.max(state.dataUpdatedAt, state.errorUpdatedAt);

const mayRun = (query: Query) =>
  Date.now() - lastTried(query) >= (minInterval(query) ?? 0);

/**
 * The state of everything a page shows, and a way to load it all again.
 *
 * `keys` are query key prefixes, so parts of the page can own their queries.
 * What was loaded stays on screen meanwhile, and what is not on screen loads
 * again the next time it is.
 */
export function usePageRefresh(keys: QueryKey[]) {
  const queryClient = useQueryClient();
  const cache = queryClient.getQueryCache();

  const subscribe = useCallback(
    (onChange: () => void) => cache.subscribe(onChange),
    [cache],
  );
  const isOnPage = (query: Query) =>
    keys.some((queryKey) => matchQuery({ queryKey }, query));

  // A string, because a snapshot has to stay equal until something changes.
  const snapshot = useSyncExternalStore(subscribe, () => {
    // A query with its own pace also says for itself how it went.
    const shown = cache
      .getAll()
      .filter((q) => isOnPage(q) && q.isActive() && !minInterval(q));
    const loadedAt = shown
      .map((q) => q.state.dataUpdatedAt)
      .filter((time) => time > 0);

    return [
      loadedAt.length ? Math.min(...loadedAt) : 0,
      shown.some((q) => q.state.fetchStatus === "fetching") ? 1 : 0,
      shown.some((q) => q.state.status === "error") ? 1 : 0,
    ].join();
  });
  const [updatedAt, isRefreshing, hasFailed] = snapshot.split(",").map(Number);

  return {
    /** The oldest number on the page, or `null` before anything loaded. */
    updatedAt: updatedAt || null,
    isRefreshing: !!isRefreshing,
    hasFailed: !!hasFailed,
    refresh: () =>
      void queryClient.invalidateQueries(
        { predicate: (query) => isOnPage(query) && mayRun(query) },
        { cancelRefetch: false },
      ),
  };
}
