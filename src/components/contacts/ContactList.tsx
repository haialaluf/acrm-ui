import { useEffect, useEffectEvent, useRef, type ReactNode } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import type { ContactWithAddressesRow } from "@/supabase/client";
import Checkbox from "@/components/Checkbox";
import ListRow from "@/components/ListRow";
import { useTranslation } from "@/hooks/useTranslation";
import ContactListItem from "./ContactListItem";

/**
 * One entry in a contact list. `key` is also the selection key, which is why
 * it is the caller's to choose: the contacts page selects contacts (`id`), the
 * bulk-send wizard selects addresses, so the same contact can appear twice
 * under two keys.
 */
export type ContactRow = {
  kind: "contact";
  key: string;
  contact: ContactWithAddressesRow;
  subtitle: ReactNode;
  disabledReason?: string;
};

/** An entry that is not a person: a broadcast, a template, an automation. */
export type ItemRow = {
  kind: "item";
  key: string;
  name: string;
  subtitle: ReactNode;
  aside: ReactNode;
};

export type ContactListRow =
  | { kind: "letter"; key: string; letter: string }
  | { kind: "heading"; key: string; height: number; content: ReactNode }
  | ContactRow
  | ItemRow;

/** A column after the name. `className` sizes both its header and its cells. */
export type ContactColumn = {
  id: string;
  label: string;
  className: string;
  render: (key: string) => ReactNode;
};

/** How far down each list was left, by its `placeKey`. */
const leftAt = new Map<string, number>();

const TITLES_HEIGHT = 32;
const LETTER_HEIGHT = 28;
const ROW_GAP = 4;
const ROW_HEIGHT = 72 + ROW_GAP;
const DENSE_ROW_HEIGHT = 52 + ROW_GAP;

/**
 * The virtualized list every page with a list draws, and the bulk-send
 * recipients step. Only the rows in view are mounted - an org with thousands
 * of contacts used to render every row (and an `<Avatar>` image each) on every
 * keystroke in the filter.
 */
export default function ContactList({
  rows,
  dense,
  selectedKeys,
  activeKey,
  onToggle,
  onToggleAll,
  onOpen,
  empty,
  className,
  scrollResetKey,
  placeKey,
  columns,
  nameLabel,
}: {
  rows: ContactListRow[];
  dense?: boolean;
  /** Present to draw checkboxes. Without `onOpen` the whole row ticks them. */
  selectedKeys?: Set<string>;
  /** The row that is open beside the list, marked and kept in view. */
  activeKey?: string | null;
  onToggle?: (key: string) => void;
  /** Present to draw the checkbox that ticks every row, beside the titles. */
  onToggleAll?: () => void;
  onOpen?: (key: string) => void;
  empty?: ReactNode;
  className?: string;
  /** Changing this scrolls back to the top. Pass the filter the rows come
   *  from: a shrunken list otherwise keeps the old offset, leaving the user at
   *  the tail of their search results with the rest above them. */
  scrollResetKey?: unknown;
  /** Present to come back to the same place after a visit to another page. */
  placeKey?: string;
  columns?: ContactColumn[];
  /** Present to draw the row of column titles; this one is the name's. */
  nameLabel?: string;
}) {
  const { translate: t } = useTranslation();
  const scroller = useRef<HTMLDivElement>(null);
  const isAllSelected = rows.every(
    (row) => row.kind !== "contact" || !!selectedKeys?.has(row.key),
  );
  const rowHeight = dense ? DENSE_ROW_HEIGHT : ROW_HEIGHT;

  const virtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => scroller.current,
    estimateSize: (i) => {
      const row = rows[i];
      if (row.kind === "letter") return LETTER_HEIGHT;
      return row.kind === "heading" ? row.height : rowHeight;
    },
    getItemKey: (i) => rows[i].key,
    overscan: 8,
    // The titles push every row down by their height.
    scrollPaddingEnd: nameLabel ? TITLES_HEIGHT : 0,
    initialOffset: () => (placeKey && leftAt.get(placeKey)) || 0,
  });

  // Read out here, not inside the JSX: the React Compiler memoizes the list
  // markup on the values it can see, and a `virtualizer.getVirtualItems()`
  // call buried in the tree is not one of them - the window would then stay
  // frozen at whatever it was on mount, so scrolling showed blank space.
  const virtualItems = virtualizer.getVirtualItems();

  const lastResetKey = useRef(scrollResetKey);
  useEffect(() => {
    if (lastResetKey.current === scrollResetKey) return;
    lastResetKey.current = scrollResetKey;
    virtualizer.scrollToOffset(0);
  }, [scrollResetKey, virtualizer]);

  useEffect(() => {
    if (!placeKey) return;
    return () => void leftAt.set(placeKey, virtualizer.scrollOffset ?? 0);
  }, [placeKey, virtualizer]);

  const activeIndex = activeKey
    ? rows.findIndex((row) => row.key === activeKey)
    : -1;
  const scrollToActive = useEffectEvent(() => {
    if (activeIndex >= 0) virtualizer.scrollToIndex(activeIndex);
  });
  useEffect(() => {
    // Opening a row can resize the list, which is only measured by next frame.
    const frame = requestAnimationFrame(() => scrollToActive());
    return () => cancelAnimationFrame(frame);
  }, [activeKey]);

  return (
    <div
      ref={scroller}
      className={`grow min-h-0 overflow-y-auto [scrollbar-gutter:stable] w-full px-[10px] ${className ?? ""}`}
    >
      {nameLabel && rows.length > 0 && (
        <div
          className={`sticky top-0 z-10 flex items-center h-[32px] px-[10px] bg-background border-b border-border text-[13px] text-muted-foreground ${dense ? "gap-[10px]" : "gap-[15px]"}`}
        >
          {onToggleAll && (
            <Checkbox
              checked={isAllSelected}
              onChange={onToggleAll}
              label={t("Select all")}
            />
          )}
          <span className="grow-[2] basis-0 min-w-0">{nameLabel}</span>
          {columns?.map((c) => (
            <span key={c.id} className={`truncate ${c.className}`}>
              {c.label}
            </span>
          ))}
        </div>
      )}
      {rows.length === 0 ? (
        empty
      ) : (
        <div
          className="relative w-full"
          style={{ height: virtualizer.getTotalSize() }}
        >
          {virtualItems.map((virtualRow) => {
            const row = rows[virtualRow.index];
            const cells =
              row.kind === "contact" || row.kind === "item"
                ? columns?.map((c) => (
                    <div key={c.id} className={c.className}>
                      {c.render(row.key)}
                    </div>
                  ))
                : null;
            return (
              <div
                key={virtualRow.key}
                className="absolute top-0 left-0 w-full"
                style={{
                  height: virtualRow.size,
                  transform: `translateY(${virtualRow.start}px)`,
                }}
              >
                {row.kind === "letter" ? (
                  // Aligned with the avatars: the list's px-[10px] plus the
                  // row's own px-[10px].
                  <div className="h-full flex items-center px-[10px] text-[12px] font-semibold tracking-[0.08em] text-muted-foreground">
                    {row.letter}
                  </div>
                ) : row.kind === "heading" ? (
                  row.content
                ) : row.kind === "item" ? (
                  <div style={{ height: virtualRow.size - ROW_GAP }}>
                    <ListRow
                      name={row.name}
                      subtitle={row.subtitle}
                      aside={row.aside}
                      dense={dense}
                      active={row.key === activeKey}
                      onOpen={onOpen ? () => onOpen(row.key) : undefined}
                    >
                      {cells}
                    </ListRow>
                  </div>
                ) : (
                  <div style={{ height: virtualRow.size - ROW_GAP }}>
                    <ContactListItem
                      contact={row.contact}
                      subtitle={row.subtitle}
                      dense={dense}
                      disabledReason={row.disabledReason}
                      selected={selectedKeys?.has(row.key)}
                      active={row.key === activeKey}
                      onToggle={
                        selectedKeys && onToggle
                          ? () => onToggle(row.key)
                          : undefined
                      }
                      onOpen={onOpen ? () => onOpen(row.key) : undefined}
                    >
                      {cells}
                    </ContactListItem>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
