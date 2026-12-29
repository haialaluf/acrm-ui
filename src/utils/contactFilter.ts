import type { ListedContact } from "@/supabase/client";
import { contactEmail } from "./ContactAddressUtils";

/**
 * Filter shape shared by the contact list and the bulk-send wizard recipients
 * step.
 *
 * - `tags` / `excludeTags`: a contact must have *any* of `tags` (OR include)
 *   and *none* of `excludeTags`.
 * - `sources`: OR semantics.
 * - `dateFrom`/`dateTo`: contact `created_at`, inclusive.
 * - `recvSince`/`sentSince`: ms epoch. Match contacts that *have* received /
 *   sent a message since that instant (last message in that direction is at or
 *   after it).
 * - `notRecvSince`/`notSentSince`: ms epoch. The inverse - contacts that have
 *   *not* received / sent a message since then (last one predates it, or they
 *   never had one). Useful for finding stale / re-engagement contacts. All four
 *   are resolved server-side by `useContactActivityMatch`, which hands
 *   `applyContactFilter` a ready predicate.
 */
export interface ContactFilterValue {
  search: string;
  tags: string[];
  excludeTags: string[];
  sources: string[];
  dateFrom: number | null;
  dateTo: number | null;
  recvSince: number | null;
  notRecvSince: number | null;
  sentSince: number | null;
  notSentSince: number | null;
}

export function emptyContactFilter(): ContactFilterValue {
  return {
    search: "",
    tags: [],
    excludeTags: [],
    sources: [],
    dateFrom: null,
    dateTo: null,
    recvSince: null,
    notRecvSince: null,
    sentSince: null,
    notSentSince: null,
  };
}

export function activeFilterCount(f: ContactFilterValue): number {
  return (
    (f.tags.length ? 1 : 0) +
    (f.excludeTags.length ? 1 : 0) +
    (f.sources.length ? 1 : 0) +
    (f.dateFrom != null || f.dateTo != null ? 1 : 0) +
    (f.recvSince != null ? 1 : 0) +
    (f.notRecvSince != null ? 1 : 0) +
    (f.sentSince != null ? 1 : 0) +
    (f.notSentSince != null ? 1 : 0)
  );
}

const searchTexts = new WeakMap<ListedContact, string>();

/** What a search looks in. Kept for each contact, as building it for everyone
 *  takes longer than the search. */
function searchText(contact: ListedContact) {
  let text = searchTexts.get(contact);
  if (text === undefined) {
    const addresses = (contact.addresses ?? []).map((a) => a.address);
    text = [contact.name ?? "", contactEmail(contact) ?? "", ...addresses]
      .join(" ")
      .toLowerCase()
      .replace(/\s/g, "");
    searchTexts.set(contact, text);
  }
  return text;
}

export function applyContactFilter<T extends ListedContact>(
  contacts: T[],
  f: ContactFilterValue,
  /** Recency predicate from `useContactActivityMatch` - resolves the four
   *  `*Since` fields server-side. Omitted / null when no recency filter is set
   *  or its queries are still loading, in which case that dimension is skipped. */
  activityMatch?: ((contact: ListedContact) => boolean) | null,
): T[] {
  const q = f.search.trim().toLowerCase().replace(/\s/g, "");
  const digits = /^[\d+()-]+$/.test(q)
    ? q.replace(/\D/g, "").replace(/^0/, "")
    : "";
  const tagSet = new Set(f.tags);
  const excludeTagSet = new Set(f.excludeTags);
  const sourceSet = new Set(f.sources);
  return contacts.filter((c) => {
    if (q) {
      const hay = searchText(c);
      if (!hay.includes(q) && !(digits.length > 2 && hay.includes(digits)))
        return false;
    }
    if (tagSet.size && !(c.tags ?? []).some((t) => tagSet.has(t))) return false;
    if (excludeTagSet.size && (c.tags ?? []).some((t) => excludeTagSet.has(t)))
      return false;
    if (sourceSet.size && !sourceSet.has(c.source)) return false;
    if (f.dateFrom != null && new Date(c.created_at).getTime() < f.dateFrom)
      return false;
    if (f.dateTo != null && new Date(c.created_at).getTime() > f.dateTo)
      return false;
    if (activityMatch && !activityMatch(c)) return false;
    return true;
  });
}
