import {
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { flushSync } from "react-dom";
import {
  columnResizingFeature,
  columnSizingFeature,
  functionalUpdate,
  tableFeatures,
  useTable,
  type ColumnSizingState,
  type Updater,
} from "@tanstack/react-table";
import useBoundStore from "@/stores/useBoundStore";
import { isRtl } from "@/stores/uiSlice";
import {
  fitColumns,
  MIN_WIDTH,
  type ColumnWidths,
  type TableColumn,
} from "./fitColumns";

const features = tableFeatures({ columnSizingFeature, columnResizingFeature });
const NO_ROWS: object[] = [];

/** The style that gives a cell its column's width. */
export const columnWidth = (id: string): CSSProperties => ({
  width: `var(--col-${id})`,
});

export type ColumnHead = {
  column: TableColumn;
  isResizing: boolean;
  /** Absent for a column that cannot be resized. */
  onResizeStart?: (event: unknown) => void;
  onReset: () => void;
};

/**
 * Sizes a table's columns to the element `ref` is put on, and lets the user
 * drag them. The widths reach the cells as CSS variables in `style`, so a drag
 * does not draw the rows again.
 */
export function useTableColumns<Column extends TableColumn>({
  tableId,
  columns,
  inset = 0,
}: {
  /** Remembers the widths in this browser. Without it they last as long as
   *  the table is on screen. */
  tableId?: string;
  columns: Column[];
  /** Width inside the element that the columns cannot use. */
  inset?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ outer: 0, inner: 0 });
  const language = useBoundStore((state) => state.ui.language);
  const stored = useBoundStore((state) =>
    tableId ? state.ui.columnWidths[tableId] : undefined,
  );
  const setStored = useBoundStore((state) => state.ui.setColumnWidths);
  const [own, setOwn] = useState<ColumnWidths>();
  const saved = tableId ? stored : own;
  const save = tableId
    ? (next: ColumnWidths) => setStored(tableId, next)
    : setOwn;

  const measure = useCallback(() => {
    const element = ref.current;
    if (!element) return;
    const { paddingLeft, paddingRight } = getComputedStyle(element);
    const outer = element.offsetWidth;
    const inner =
      element.clientWidth - parseFloat(paddingLeft) - parseFloat(paddingRight);
    setSize((old) =>
      old.outer === outer && old.inner === inner ? old : { outer, inner },
    );
  }, []);

  useLayoutEffect(() => {
    measure();
    // In the same frame, or the columns trail behind a panel that opens.
    const observer = new ResizeObserver(() => flushSync(measure));
    observer.observe(ref.current!);
    return () => observer.disconnect();
  }, [measure]);

  const room = Math.floor(size.inner) - inset;
  const visible = columns.filter(
    (c) => !c.hideBelow || size.outer >= c.hideBelow,
  );
  const widths = fitColumns(visible, room, saved);

  const onColumnSizingChange = (updater: Updater<ColumnSizingState>) => {
    const next = functionalUpdate(updater, widths);
    const dragged = visible.findIndex((c) => next[c.id] !== widths[c.id]);
    if (dragged < 0) return;
    // Those before the dragged one are kept too: were they to grow or shrink,
    // the edge would move away from the pointer.
    const kept = visible.filter(
      (c, i) => i <= dragged || saved?.widths[c.id] !== undefined,
    );
    save({
      room,
      widths: {
        ...saved?.widths,
        ...Object.fromEntries(
          kept.map((c) => [c.id, Math.max(MIN_WIDTH, next[c.id])]),
        ),
      },
    });
  };

  const table = useTable({
    features,
    data: NO_ROWS,
    columns: visible.map((c) => ({
      id: c.id,
      minSize: MIN_WIDTH,
      enableResizing: !!c.label,
    })),
    state: { columnSizing: widths },
    onColumnSizingChange,
    columnResizeMode: "onChange",
    columnResizeDirection: isRtl(language) ? "rtl" : "ltr",
  });
  const headers = table.getHeaderGroups()[0]?.headers ?? [];
  const resizingId = table.state.columnResizing.isResizingColumn;

  const heads = visible.map(
    (column, i): ColumnHead => ({
      column,
      isResizing: resizingId === column.id,
      onResizeStart: column.label ? headers[i]?.getResizeHandler() : undefined,
      onReset: () => {
        if (!saved) return;
        const rest = { ...saved.widths };
        delete rest[column.id];
        save({ ...saved, widths: rest });
      },
    }),
  );

  const total = Object.values(widths).reduce((a, b) => a + b, 0) + inset;
  const style = {
    "--table-width": `${total}px`,
    ...Object.fromEntries(
      visible.map((c) => [`--col-${c.id}`, `${widths[c.id]}px`]),
    ),
  } as CSSProperties;

  return { ref, visible, heads, style };
}
