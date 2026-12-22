import type { AutomationTrigger } from "@/supabase/client";

export function isMissingAudienceTags(trigger: AutomationTrigger): boolean {
  return (
    trigger.kind === "schedule" &&
    trigger.audience === "contacts" &&
    !trigger.tags?.length
  );
}
