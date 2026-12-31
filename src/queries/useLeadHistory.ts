import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/supabase/client";
import useBoundStore from "@/stores/useBoundStore";
import { queryKeys } from "./queryKeys";

/** Every time a contact came in as a lead, repeats included, with what was
 *  reported on each since. */
export function useLeadHistory(contactId: string) {
  const userId = useBoundStore((state) => state.ui.user?.id);
  const orgId = useBoundStore((state) => state.ui.activeOrgId);

  return useQuery({
    queryKey: queryKeys.contacts.leadHistory(orgId, contactId),
    queryFn: async () => {
      const { data } = await supabase
        .from("leads")
        .select(
          "leadgen_id, created_time, form_name, page_id, source, events:lead_events(*, agent:agents(name))",
        )
        .eq("organization_id", orgId!)
        .eq("contact_id", contactId)
        .throwOnError();
      return data;
    },
    enabled: !!userId && !!orgId,
  });
}
