import type { PanelPlace } from "@/components/SidePanel";

/** Where an open row stands in its list. */
export function placeIn(ids: string[], id: string | undefined): PanelPlace {
  const index = id ? ids.indexOf(id) : -1;
  return {
    position: index < 0 ? null : index + 1,
    total: ids.length,
    previous: ids[index - 1] ?? null,
    next: index < 0 ? null : (ids[index + 1] ?? null),
  };
}
