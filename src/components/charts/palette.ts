export const SERIES_COLORS = [1, 2, 3, 4, 5, 6].map(
  (slot) => `var(--chart-${slot})`,
);

/** Whatever has no color of its own: "other", or not known. */
export const OTHER_COLOR = "var(--chart-other)";

/** Past the last color there is no new one, so nothing repeats. */
export const seriesColor = (index: number) =>
  SERIES_COLORS[index] ?? OTHER_COLOR;

export const OTHER_ID = "__other";

/** One named amount, as in a ranking or a pie. */
export type ShareRow = {
  id: string;
  label: string;
  value: number;
  /** Keeps a color with its subject when the order changes. */
  color?: string;
};

/** Biggest first, with everything past `max` added up as one last row. */
export function foldRest<T extends ShareRow>(
  rows: T[],
  max: number,
  otherLabel: string,
): (T | ShareRow)[] {
  const isRest = (row: ShareRow) => row.id === OTHER_ID;
  const sorted = rows
    .filter((row) => !isRest(row))
    .sort((a, b) => b.value - a.value);
  const rest = [...sorted.slice(max), ...rows.filter(isRest)];
  if (!rest.length) return sorted;

  return [
    ...sorted.slice(0, max),
    {
      id: OTHER_ID,
      label: otherLabel,
      value: rest.reduce((sum, row) => sum + row.value, 0),
      color: OTHER_COLOR,
    },
  ];
}
