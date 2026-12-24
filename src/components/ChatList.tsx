import PageLoader from "@/components/PageLoader";
import { useEffect, useMemo, useRef } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import useBoundStore from "@/stores/useBoundStore";
import ChatListItem from "./ChatListItem";
import { timestampDescending, type ThreadState } from "@/stores/chatSlice";
import { filters, Filters } from "@/stores/uiSlice";
import { useConversationsPage } from "@/queries/useConversationsPage";
import { useTranslation } from "@/hooks/useTranslation";
import { Btn } from "@/components/leads/LeadBits";
import Empty from "@/components/people/Empty";
import Spinner from "./Spinner";

/** Row height (72px item + 4px gap) - items are fixed height, so no measuring. */
const ROW_HEIGHT = 76;

function pinnedAscending(a?: string | null, b?: string | null) {
  if (!a && !b) {
    return 0;
  }

  if (a && b) {
    return +new Date(a) > +new Date(b) ? 1 : -1;
  }

  return a && !b ? -1 : 1;
}

const ChatList = () => {
  const { translate: t } = useTranslation();
  const activeOrgId = useBoundStore((state) => state.ui.activeOrgId);
  const conversations = useBoundStore((state) => state.chat.conversations);
  const threads = useBoundStore((state) => state.chat.threads);
  const messages = useBoundStore((state) => state.chat.messages);
  const filterName = useBoundStore((state) => state.ui.filter);
  const setFilterName = useBoundStore((state) => state.ui.setFilter);
  const searchPattern = useBoundStore((state) => state.ui.searchPattern);
  const setSearchPattern = useBoundStore((state) => state.ui.setSearchPattern);
  const tagsFilter = useBoundStore((state) => state.ui.tagsFilter);
  const setTagsFilter = useBoundStore((state) => state.ui.setTagsFilter);

  // Filter, search and tags are applied by the RPC - with the list paginated,
  // narrowing client-side would only ever search the part already fetched.
  const {
    threadKeys,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    isLoading,
    isError,
    refetch,
  } = useConversationsPage();

  const isNarrowed =
    !!searchPattern || filterName !== Filters.ALL || tagsFilter.length > 0;

  const scroller = useRef<HTMLDivElement>(null);

  // The server decided *which* threads are here; ordering is re-derived locally
  // so a realtime message or a pin/archive reorders the list immediately,
  // without waiting for a refetch. The same predicates the RPC uses run here
  // too, so a chat archived in this session drops out at once.
  const itemIds = useMemo(() => {
    const describe = (key: string) => {
      const thread = threads.get(key);
      const conv = thread && conversations.get(thread.primaryConvId);
      const mostRecentMsg = messages.get(key)?.values().next().value;

      return { key, conv, mostRecentMsg, thread };
    };

    const loaded = threadKeys.map(describe);

    // A message can arrive over realtime for a thread no page has returned -
    // a first-time contact, or one that sat below the loaded window. It belongs
    // here once it is newer than the oldest loaded thread. Pinned threads ride
    // on the first page whatever their age, so they say nothing about how far
    // down the list is loaded.
    //
    // Only while the list is unnarrowed, though: search and tags are RPC-side
    // predicates with no local equivalent, so admitting a thread the server did
    // not return would show a non-matching chat.
    const narrowed = !!searchPattern || tagsFilter.length > 0;
    const loadedKeys = new Set(threadKeys);
    const lastMessageTime = (thread?: ThreadState) =>
      +new Date(thread?.lastMessageAt ?? 0);

    const loadedBackTo = hasNextPage
      ? loaded.reduce(
          (oldest, row) =>
            row.conv?.extra?.pinned
              ? oldest
              : Math.min(oldest, lastMessageTime(row.thread)),
          Infinity,
        )
      : 0;

    const isListMissing = isLoading || (isError && !threadKeys.length);

    const arrived =
      narrowed || isListMissing
        ? []
        : [...threads.values()]
            .filter(
              (thread) =>
                !loadedKeys.has(thread.key) &&
                lastMessageTime(thread) > loadedBackTo,
            )
            .map((thread) => describe(thread.key));

    const rows = [...loaded, ...arrived].filter(
      (row) =>
        row.conv &&
        row.conv.organization_id === activeOrgId &&
        filters[filterName](row.conv, row.mostRecentMsg),
    );

    return rows
      .sort(
        (a, b) =>
          pinnedAscending(a.conv!.extra?.pinned, b.conv!.extra?.pinned) ||
          timestampDescending(a.mostRecentMsg, b.mostRecentMsg),
      )
      .map((row) => row.key);
  }, [
    threadKeys,
    threads,
    conversations,
    messages,
    filterName,
    activeOrgId,
    searchPattern,
    tagsFilter,
    hasNextPage,
    isLoading,
    isError,
  ]);

  // One extra row at the tail: the loading sentinel that pulls the next page.
  const count = itemIds.length + (hasNextPage ? 1 : 0);

  const virtualizer = useVirtualizer({
    count,
    getScrollElement: () => scroller.current,
    estimateSize: () => ROW_HEIGHT,
    getItemKey: (index) => itemIds[index] ?? "__sentinel__",
    overscan: 8,
  });

  const virtualItems = virtualizer.getVirtualItems();

  useEffect(() => {
    const last = virtualItems[virtualItems.length - 1];

    if (!last || !hasNextPage || isFetchingNextPage) return;

    if (last.index >= itemIds.length - 1) {
      void fetchNextPage();
    }
  }, [
    virtualItems,
    hasNextPage,
    isFetchingNextPage,
    itemIds.length,
    fetchNextPage,
  ]);

  return (
    <div
      ref={scroller}
      className="overflow-y-auto [scrollbar-gutter:stable] w-full h-full pt-[10px] px-[10px]"
    >
      {itemIds.length ? (
        <div
          className="relative w-full"
          style={{ height: virtualizer.getTotalSize() }}
        >
          {virtualItems.map((virtualRow) => (
            <div
              key={virtualRow.key}
              className="absolute top-0 left-0 w-full pb-[4px]"
              style={{
                height: ROW_HEIGHT,
                transform: `translateY(${virtualRow.start}px)`,
              }}
            >
              {virtualRow.index < itemIds.length ? (
                <ChatListItem itemId={itemIds[virtualRow.index]} />
              ) : (
                <div className="h-full flex items-center justify-center">
                  <Spinner size={20} />
                </div>
              )}
            </div>
          ))}
        </div>
      ) : isLoading ? (
        <PageLoader />
      ) : (
        <Empty
          title={
            isError
              ? t("The list could not be loaded")
              : isNarrowed
                ? t("No results")
                : t("No conversations yet")
          }
          body={
            isError
              ? t("Check your connection and try again.")
              : isNarrowed
                ? undefined
                : t("New messages from every channel will appear here.")
          }
        >
          {isError ? (
            <Btn onClick={() => void refetch()}>{t("Try again")}</Btn>
          ) : (
            isNarrowed && (
              <Btn
                onClick={() => {
                  setSearchPattern("");
                  setFilterName(Filters.ALL);
                  setTagsFilter([]);
                }}
              >
                {t("Show everyone")}
              </Btn>
            )
          )}
        </Empty>
      )}
    </div>
  );
};

export default ChatList;
