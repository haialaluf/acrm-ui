/** The most rows the API returns in one response. */
const PAGE_SIZE = 1000;

/** The database is small: more at once makes each page slower, not the read. */
const CONCURRENT_PAGES = 2;

/** Reads a whole table, a page at a time. `fetchPage` must sort by something
 *  unique, or rows can repeat or go missing between pages. */
export async function fetchAllPages<T>(
  fetchPage: (from: number, to: number) => Promise<T[]>,
): Promise<T[]> {
  const pages: T[][] = [];
  let next = 0;
  let isDone = false;

  async function loadNext() {
    const page = next++;
    const from = page * PAGE_SIZE;
    pages[page] = await fetchPage(from, from + PAGE_SIZE - 1);
    if (pages[page].length < PAGE_SIZE) isDone = true;
  }

  async function loadRest() {
    try {
      while (!isDone) await loadNext();
    } catch (error) {
      isDone = true;
      throw error;
    }
  }

  // Alone, so the many workspaces that fit in one page send one request.
  await loadNext();
  await Promise.all(Array.from({ length: CONCURRENT_PAGES }, loadRest));
  return pages.flat();
}
