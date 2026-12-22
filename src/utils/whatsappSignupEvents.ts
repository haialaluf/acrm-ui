import { supabase } from "@/supabase/client";
import type { SignupMode } from "@/contexts/WhatsAppIntegrationContext";

type SignupEventName =
  | "started"
  | "abandoned"
  | "error"
  | "no_code"
  | "sdk_unavailable";

type SignupEventDetails = {
  current_step?: string;
  error_message?: string;
  error_id?: string;
  session_id?: string;
};

type Reporter =
  | { organization_id: string; signup_mode: SignupMode }
  | { token: string; signup_mode: SignupMode };

// Meta's CANCEL message arrives in a window listener that doesn't know which
// flow opened the popup, so the flow registers itself here first.
let reporter: Reporter | undefined;

export function startSignupEvents(next: Reporter) {
  reporter = next;
  reportSignupEvent("started");
}

export function reportSignupEvent(
  event: SignupEventName,
  details: SignupEventDetails = {},
) {
  if (!reporter) return;

  const body = { ...reporter, event, ...details };

  const request =
    "token" in reporter
      ? fetch(
          `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/whatsapp-management/onboard/event`,
          {
            method: "POST",
            headers: {
              Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_ANON_KEY}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify(body),
          },
        )
      : supabase.functions.invoke("whatsapp-management/signup/event", {
          method: "POST",
          body,
        });

  Promise.resolve(request).catch((error) =>
    console.warn("Could not report signup event", error),
  );
}
