import { useMemo } from "react";
import type { LeadField } from "@/supabase/client";
import { knownProducts } from "@/utils/deals";
import { useLoadedLeads } from "./useLeads";

/** What can be sold: the products listed in the settings, and any other that
 *  was already sold. Like tags, a new one is remembered by being used. */
export function useProducts(field: LeadField) {
  const { data: leads } = useLoadedLeads();
  return useMemo(() => knownProducts(field, leads ?? []), [field, leads]);
}
