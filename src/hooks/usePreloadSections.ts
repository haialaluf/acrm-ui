import { useEffect } from "react";
import { useRouter } from "@tanstack/react-router";

const whenIdle = () =>
  new Promise<void>((resolve) => {
    // Safari has no requestIdleCallback.
    if ("requestIdleCallback" in window) {
      requestIdleCallback(() => resolve(), { timeout: 2000 });
    } else {
      setTimeout(resolve, 50);
    }
  });

/** Loads the code of every page the menus lead to, one at a time while the
 *  app is idle, so the first click on each opens it at once. */
export function usePreloadSections(isReady: boolean) {
  const router = useRouter();

  useEffect(() => {
    if (!isReady) return;
    let isStopped = false;

    const { routesById } = router;
    const routes = [
      routesById["/_auth/dashboard/"],
      routesById["/_auth/conversations/"],
      routesById["/_auth/contacts/_people"],
      routesById["/_auth/contacts/_people/"],
      routesById["/_auth/contacts/_people/$contactId"],
      routesById["/_auth/calendars/"],
      routesById["/_auth/calendars/$calendarId"],
      routesById["/_auth/broadcasts"],
      routesById["/_auth/broadcasts/$batchKey"],
      routesById["/_auth/templates/"],
      routesById["/_auth/automations/"],
      routesById["/_auth/agents/"],
      routesById["/_auth/stats"],
      routesById["/_auth/stats/quotas"],
      routesById["/_auth/stats/usage"],
      routesById["/_auth/settings"],
      routesById["/_auth/settings/"],
      routesById["/_auth/settings/organization/"],
      routesById["/_auth/settings/members/"],
      routesById["/_auth/integrations"],
      routesById["/_auth/integrations/"],
      routesById["/_auth/settings/webhooks/"],
      routesById["/_auth/settings/api-keys/"],
    ];

    void (async () => {
      for (const route of routes) {
        await whenIdle();
        if (isStopped) return;
        // Opening the page tries again, and reports it if it still fails.
        await Promise.resolve(router.loadRouteChunk(route)).catch(() => {});
      }
    })();

    return () => {
      isStopped = true;
    };
  }, [isReady, router]);
}
