import { useEffect, useEffectEvent, useRef, type ReactNode } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import type { ListedContact } from "@/supabase/client";
import Checkbox from "@/components/Checkbox";
import ListRow from "@/components/ListRow";
import ColumnTitle from "@/components/table/ColumnTitle";
import type { TableColumn } from "@/components/table/fitColumns";
import {
  columnWidth,
  useTableColumns,
} from "@/components/table/useTableColumns";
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
  contact: ListedContact;
  subtitle: ReactNode;
  /** Ends the name's line, leaving the line under it whole. */
  badge?: ReactNode;
  disabledReason?: string;
};

/** An entry that is not a person: a broadcast, a template, an automation. */
export type ItemRow = {
  kind: "item";
  key: string;
  name: string;
  subtitle: ReactNode;
  aside: ReactNode;
  /** Only shown: there is nothing to open. */
  isStatic?: boolean;
};

export type ContactListRow =
  | { kind: "letter"; key: string; letter: string }
  | { kind: "heading"; key: string; height: number; content: ReactNode }
  | ContactRow
  | ItemRow;

/** A column after the name. */
export type ContactColumn = TableColumn & {
  render: (key: string) => ReactNode;
};

/** How far down each list was left, by its `placeKey`. */
const leftAt = new Map<string, number>();

const TITLES_HEIGHT = 32;
const ROW_PADDING = 20;
const CHECKBOX_WIDTH = 30;
const NO_COLUMNS: ContactColumn[] = [];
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
  tableId,
  columns = NO_COLUMNS,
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
  /** Remembers the column widths under this name. */
  tableId?: string;
  columns?: ContactColumn[];
  /** Present to draw the row of column titles, whose edges resize the columns;
   *  this one is the name's. */
  nameLabel?: string;
}) {
  const { translate: t } = useTranslation();
  const isTable = !!nameLabel;
  const {
    ref: scroller,
    visible,
    heads,
    style,
  } = useTableColumns<TableColumn>({
    tableId,
    columns: isTable
      ? [{ id: "name", label: nameLabel, grow: 2, minWidth: 160 }, ...columns]
      : NO_COLUMNS,
    inset: ROW_PADDING + (selectedKeys && onToggle ? CHECKBOX_WIDTH : 0),
  });
  const shown = columns.filter((c) => !isTable || visible.includes(c));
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
      style={isTable ? style : undefined}
      className={`grow min-h-0 overflow-y-auto ${isTable ? "overflow-x-auto" : ""} [scrollbar-gutter:stable] w-full px-[10px] ${className ?? ""}`}
    >
      {nameLabel && rows.length > 0 && (
        <div className="sticky top-0 z-10 flex items-center h-[32px] min-w-(--table-width) px-[10px] bg-background border-b border-border text-[13px] text-muted-foreground solid:bg-accent solid:border-tonal solid:font-semibold solid:text-tonal-foreground">
          {selectedKeys && onToggle && (
            <span className="shrink-0 flex w-[30px]">
              {onToggleAll && (
                <Checkbox
                  checked={isAllSelected}
                  onChange={onToggleAll}
                  label={t("Select all")}
                />
              )}
            </span>
          )}
          {heads.map((head) => (
            <div
              key={head.column.id}
              style={columnWidth(head.column.id)}
              className="relative shrink-0 h-full flex items-center pe-[14px]"
            >
              <ColumnTitle head={head} />
            </div>
          ))}
        </div>
      )}
      {rows.length === 0 ? (
        empty
      ) : (
        <div
          className={`relative w-full ${isTable ? "min-w-(--table-width)" : ""}`}
          style={{ height: virtualizer.getTotalSize() }}
        >
          {virtualItems.map((virtualRow) => {
            const row = rows[virtualRow.index];
            const cells =
              row.kind === "contact" || row.kind === "item"
                ? shown.map((c) => (
                    <div
                      key={c.id}
                      style={isTable ? columnWidth(c.id) : undefined}
                      className={`shrink-0 overflow-x-clip ${isTable ? "pe-[10px]" : "max-w-[45%]"} ${c.className ?? ""}`}
                    >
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
                  <div className="h-full flex items-center px-[10px] text-[12px] font-semibold tracking-[0.08em] text-muted-foreground solid:text-[14px] solid:text-primary">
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
                      isTable={isTable}
                      active={row.key === activeKey}
                      onOpen={
                        onOpen && !row.isStatic
                          ? () => onOpen(row.key)
                          : undefined
                      }
                    >
                      {cells}
                    </ListRow>
                  </div>
                ) : (
                  <div style={{ height: virtualRow.size - ROW_GAP }}>
                    <ContactListItem
                      contact={row.contact}
                      subtitle={row.subtitle}
                      badge={row.badge}
                      dense={dense}
                      isTable={isTable}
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
