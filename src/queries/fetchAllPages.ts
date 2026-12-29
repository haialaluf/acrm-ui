/** The most rows the API returns in one response. */
const PAGE_SIZE = 1000;

export type PageRequest = {
  ascending: boolean;
  /** Read on from this key, or from the end of the table. */
  after: string | null;
  limit: number;
};

/** The `.or()` filter that starts a page where the one before it ended. */
export const pastKey = (column: string, { ascending, after }: PageRequest) =>
  after === null
    ? `${column}.not.is.null`
    : `${column}.${ascending ? "gt" : "lt"}.${JSON.stringify(after)}`;

/**
 * Reads a whole table by its unique key, from both ends until they meet. Each
 * page starts from a key, so the database never sorts or skips the rows before
 * it, and rows written meanwhile cannot shift others between pages. Two at a
 * time: the database is small, and more makes each page slower, not the read.
 */
export async function fetchAllPages<T>(
  keyOf: (row: T) => string,
  fetchPage: (request: PageRequest) => Promise<T[]>,
): Promise<T[]> {
  const rows = new Map<string, T>();
  let isDone = false;

  /** Returns the key to read on from. */
  async function loadPage(ascending: boolean, after: string | null) {
    const page = await fetchPage({ ascending, after, limit: PAGE_SIZE });
    if (page.length < PAGE_SIZE || page.some((row) => rows.has(keyOf(row)))) {
      isDone = true;
    }
    for (const row of page) rows.set(keyOf(row), row);
    return page.length ? keyOf(page[page.length - 1]) : after;
  }

  async function loadFrom(ascending: boolean, start: string | null) {
    let after = start;
    try {
      while (!isDone) after = await loadPage(ascending, after);
    } catch (error) {
      isDone = true;
      throw error;
    }
  }

  // Alone, so the many workspaces that fit in one page send one request.
  const first = await loadPage(true, null);
  await Promise.all([loadFrom(true, first), loadFrom(false, null)]);
  return [...rows.values()];
}
