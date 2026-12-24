import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/supabase/client";
import useBoundStore from "@/stores/useBoundStore";
import { currentLead } from "@/utils/leads";
import { queryKeys } from "./queryKeys";

/** One answer from a Meta Instant Form or a lead-intake POST. */
export interface LeadFieldAnswer {
  name: string;
  values: string[];
}

/** The contact's current lead with its pipeline (see `currentLead`). Null for a
 *  contact who has never been a lead. */
export function useContactLead(contactId: string) {
  const userId = useBoundStore((state) => state.ui.user?.id);
  const orgId = useBoundStore((state) => state.ui.activeOrgId);

  return useQuery({
    queryKey: queryKeys.contacts.lead(orgId, contactId),
    queryFn: async () => {
      const { data } = await supabase
        .from("leads")
        .select()
        .eq("organization_id", orgId!)
        .eq("contact_id", contactId)
        .is("merged_into", null)
        .throwOnError();

      return currentLead(data);
    },
    enabled: !!userId && !!orgId && !!contactId,
  });
}
