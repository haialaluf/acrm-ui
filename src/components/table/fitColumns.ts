import type { ReactNode } from "react";

export type TableColumn = {
  id: string;
  /** Without one the column cannot be resized. */
  label?: ReactNode;
  /** Pixels, for a column that keeps its size. */
  width?: number;
  /** The share of the leftover width, for a column that takes what is there. */
  grow?: number;
  /** As narrow as it gets on its own. The user can go below. */
  minWidth?: number;
  /** Hidden while the table is narrower than this. */
  hideBelow?: number;
  className?: string;
};

/** What the user dragged, and how much room there was at the time. */
export type ColumnWidths = { room: number; widths: Record<string, number> };

/** As narrow as a column can be dragged. */
export const MIN_WIDTH = 60;

const minWidthOf = (column: TableColumn) => column.minWidth ?? MIN_WIDTH;

function shareRoom(columns: TableColumn[], room: number): Map<string, number> {
  const total = columns.reduce((sum, c) => sum + (c.grow ?? 0), 0);
  const share = (c: TableColumn) =>
    Math.floor((room * (c.grow ?? 0)) / (total || 1));
  const tight = columns.filter((c) => share(c) < minWidthOf(c));
  if (tight.length === 0) return new Map(columns.map((c) => [c.id, share(c)]));

  const taken = tight.reduce((sum, c) => sum + minWidthOf(c), 0);
  const rest = columns.filter((c) => !tight.includes(c));
  return new Map([
    ...tight.map((c) => [c.id, minWidthOf(c)] as const),
    ...shareRoom(rest, room - taken),
  ]);
}

/**
 * The width of every column in `room` pixels. Growing columns nobody resized
 * take what is left. The resized ones follow the table as it gets wider or
 * narrower than it was when they were dragged, so opening a panel beside the
 * table does not push its columns out of view.
 */
export function fitColumns(
  columns: TableColumn[],
  room: number,
  saved?: ColumnWidths,
): Record<string, number> {
  const savedWidth = (c: TableColumn) => saved?.widths[c.id];
  const isFree = (c: TableColumn) => !!c.grow && savedWidth(c) === undefined;
  const widths = Object.fromEntries(
    columns
      .filter((c) => !isFree(c))
      .map((c) => [c.id, savedWidth(c) ?? c.width ?? minWidthOf(c)]),
  );
  const spare = () => room - Object.values(widths).reduce((a, b) => a + b, 0);

  Object.assign(
    widths,
    Object.fromEntries(shareRoom(columns.filter(isFree), spare())),
  );

  const left = spare();
  const change = room - (saved?.room ?? room);
  if (Math.sign(left) !== Math.sign(change)) return widths;

  const flexible = columns.filter((c) => c.grow && !isFree(c));
  const before = flexible.reduce((sum, c) => sum + widths[c.id], 0);
  const delta = Math.sign(left) * Math.min(Math.abs(left), Math.abs(change));
  for (const c of flexible) {
    const next = Math.floor(widths[c.id] * (1 + delta / before));
    widths[c.id] = Math.max(Math.min(minWidthOf(c), widths[c.id]), next);
  }
  return widths;
}
