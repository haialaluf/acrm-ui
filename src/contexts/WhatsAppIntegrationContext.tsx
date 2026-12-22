import { createContext, type ReactNode, useCallback, useEffect } from "react";
import { useWhatsAppSignup } from "@/queries/useWhatsAppSignup";
import {
  resetWaSessionInfo,
  setWaSessionInfo,
  waitForWaSessionInfo,
} from "@/utils/whatsappSessionInfo";
import {
  reportSignupEvent,
  startSignupEvents,
} from "@/utils/whatsappSignupEvents";
import useBoundStore from "@/stores/useBoundStore";

const FB_API_VERSION = "v24.0";

export type SignupPayload = {
  code: string;
  application_id?: string;
  organization_id?: string;
  phone_number_id?: string;
  waba_id?: string;
  business_id?: string;
  flow_type?: "only_waba" | "new_phone_number" | "existing_phone_number";
  signup_mode?: SignupMode;
  callback_url?: string;
  verify_token?: string;
};

// `coexistence` only accepts a number live in the WhatsApp Business app;
// `cloud_api` is the standard flow, and the only one that accepts a new number
// or one migrating in from another provider's WABA.
export type SignupMode = "coexistence" | "cloud_api";

export type SignupOptions = {
  callback_url?: string;
  verify_token?: string;
  signup_mode?: SignupMode;
};

// Successful flow data
type SuccessfulFlowData = {
  phone_number_id: string;
  waba_id: string;
  business_id: string;
  ad_account_ids?: string[];
  page_ids?: string[];
  dataset_ids?: string[];
};

// Abandoned flow data
type AbandonedFlowData = {
  current_step: string;
};

// Error flow data
type ErrorFlowData = {
  error_message: string;
  error_id: string;
  session_id: string;
  timestamp: string;
};

// Event listener data type - discriminated union based on event type
type EventListenerData =
  | {
      type: "WA_EMBEDDED_SIGNUP";
      event:
        | "FINISH"
        | "FINISH_ONLY_WABA"
        | "FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING";
      data: SuccessfulFlowData;
    }
  | {
      type: "WA_EMBEDDED_SIGNUP";
      event: "CANCEL";
      data: AbandonedFlowData | ErrorFlowData;
    };

// supabase-js puts only "non-2xx status code" on the Error and keeps the body,
// which carries Meta's actual reason, in `context`.
async function readErrorMessage(error: unknown): Promise<string | null> {
  const context = (error as { context?: Response })?.context;

  if (context && typeof context.json === "function") {
    try {
      const body = (await context.json()) as { error?: string } | null;

      if (body?.error) return body.error;
    } catch {
      // Not JSON; fall through to the Error's own message.
    }
  }

  return (error as Error)?.message || null;
}

type WhatsAppIntegrationContextType = {
  launchWhatsAppSignup: (
    onSuccess: (phone_number_id: string) => void,
    setLoading: (loading: boolean) => void,
    options?: SignupOptions,
    onError?: (message: string) => void,
  ) => void;
};

export const WhatsAppIntegrationContext = createContext<
  WhatsAppIntegrationContextType | undefined
>(undefined);

export function WhatsAppIntegrationProvider({
  children,
}: {
  children: ReactNode;
}) {
  useEffect(() => {
    let sessionInfoListener: ((event: MessageEvent) => void) | null = null;

    (window as any).fbAsyncInit = function () {
      (window as any).FB.init({
        appId: import.meta.env.VITE_META_APP_ID,
        autoLogAppEvents: true,
        xfbml: true,
        version: FB_API_VERSION,
      });
    };

    // Session info listener for capturing WhatsApp Business Account details
    sessionInfoListener = function (event: MessageEvent) {
      // Verify message is from Facebook
      if (!event.origin.endsWith("facebook.com")) {
        return;
      }

      // Filter out messages that are not valid JSON or not from Embedded Signup
      if (
        typeof event.data !== "string" ||
        !event.data.includes("WA_EMBEDDED_SIGNUP")
      ) {
        return;
      }

      let data: EventListenerData;

      try {
        data = JSON.parse(event.data);
      } catch (error) {
        console.error("Could not JSON parse event data", error);
        return;
      }

      if (data.type !== "WA_EMBEDDED_SIGNUP") {
        return;
      }

      if (data.event === "CANCEL") {
        if ("error_message" in data.data) {
          console.warn("Embedded signup error:", data.data);
          reportSignupEvent("error", {
            error_message: data.data.error_message,
            error_id: data.data.error_id,
            session_id: data.data.session_id,
          });
        } else {
          console.log("User abandoned flow at step:", data.data.current_step);
          reportSignupEvent("abandoned", {
            current_step: data.data.current_step,
          });
        }
        return;
      }

      let flow_type: SignupPayload["flow_type"];

      if (data.event === "FINISH") {
        flow_type = "new_phone_number";
      } else if (data.event === "FINISH_ONLY_WABA") {
        flow_type = "only_waba";
      } else if (data.event === "FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING") {
        flow_type = "existing_phone_number";
      } else {
        console.warn("Unhandled event", data);
        return;
      }

      setWaSessionInfo({
        phone_number_id: data.data.phone_number_id,
        waba_id: data.data.waba_id,
        business_id: data.data.business_id,
        flow_type,
      });
    };

    window.addEventListener("message", sessionInfoListener);

    // Copy-pasted from the Embedded Signup integration helper
    (function (d, s, id) {
      const fjs = d.getElementsByTagName(s)[0];
      if (d.getElementById(id)) return;
      const js = d.createElement(s) as any;
      js.id = id;
      js.src = "https://connect.facebook.net/en_US/sdk.js";
      // The SDK is served from connect.facebook.net, which tracking protection
      // (e.g. Firefox ETP) and ad/privacy blockers commonly block. Flag the
      // failure so the onboarding page can show the error up front instead of
      // letting the user click a button that is bound to fail.
      js.onerror = function () {
        (window as any).__fbSdkFailed = true;
        window.dispatchEvent(new Event("fb-sdk-failed"));
      };
      fjs.parentNode?.insertBefore(js, fjs);
    })(document, "script", "facebook-jssdk");

    return () => {
      (window as any).fbAsyncInit = undefined;
      if (sessionInfoListener) {
        window.removeEventListener("message", sessionInfoListener);
      }
    };
  }, []);

  const { mutateAsync: signup } = useWhatsAppSignup();

  const launchWhatsAppSignup = useCallback(
    (
      onSuccess: (phone_number_id: string) => void,
      setLoading: (loading: boolean) => void,
      options?: SignupOptions,
      onError?: (message: string) => void,
    ) => {
      const signup_mode: SignupMode = options?.signup_mode ?? "coexistence";

      resetWaSessionInfo();

      const organization_id = useBoundStore.getState().ui.activeOrgId;
      if (organization_id) startSignupEvents({ organization_id, signup_mode });

      const FB = (window as any).FB;
      if (!FB) {
        reportSignupEvent("sdk_unavailable");
        onError?.(
          "Couldn't load the Facebook SDK. Disable tracking protection or your ad blocker for this site, or try another browser.",
        );
        return;
      }

      FB.login(
        function (response: any) {
          if (response.authResponse) {
            // Exchange this code for a business integration system user access token
            const code = response.authResponse.code;

            if (!code) {
              console.log("User cancelled login or did not fully authorize.");
              reportSignupEvent("no_code");
              return;
            }

            setLoading(true);

            waitForWaSessionInfo()
              .then((sessionInfo) =>
                signup({
                  code,
                  application_id: import.meta.env.VITE_META_APP_ID,
                  ...sessionInfo,
                  signup_mode,
                  callback_url: options?.callback_url || undefined,
                  verify_token: options?.verify_token || undefined,
                }),
              )
              .then((address: { address?: string } | null) => {
                onSuccess(address?.address || "");
              })
              .catch(async (error: Error) => {
                console.error("Signup failed:", error);
                const message = await readErrorMessage(error);
                if (message) onError?.(message);
              })
              .finally(() => {
                setLoading(false);
              });
          } else {
            console.log("User cancelled login or did not fully authorize.");
            reportSignupEvent("no_code");
          }
        },
        {
          config_id: import.meta.env.VITE_FB_LOGIN_CONFIG_ID, // Configuration ID obtained in https://developers.facebook.com/apps/629323992623834/business-login/configurations/?business_id=153181867762503
          response_type: "code", // Must be set to 'code' for System User access token
          override_default_response_type: true,
          extras: {
            setup: {},
            // The standard flow must NOT carry a featureType.
            ...(signup_mode === "coexistence"
              ? { featureType: "whatsapp_business_app_onboarding" }
              : {}),
            sessionInfoVersion: "3", // Required for receiving embedded signup events
          },
        },
      );
    },
    [],
  );

  return (
    <WhatsAppIntegrationContext.Provider value={{ launchWhatsAppSignup }}>
      {children}
    </WhatsAppIntegrationContext.Provider>
  );
}
