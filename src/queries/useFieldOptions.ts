import { useMemo } from "react";
import type { LeadField } from "@/supabase/client";
import { knownOptions } from "@/utils/deals";
import { useLoadedLeads } from "./useLeads";

/** What can be picked in a field. About a deal, that includes whatever was
 *  typed in other deals: like tags, a new one is remembered by being used. */
export function useFieldOptions(field: LeadField) {
  const { data: leads } = useLoadedLeads();
  return useMemo(() => knownOptions(field, leads ?? []), [field, leads]);
}
