import PageLoader from "@/components/PageLoader";
import type { ReactNode } from "react";
import { Navigate } from "@tanstack/react-router";
import { useAccess, type Surface } from "@/hooks/useAccess";
import useBoundStore from "@/stores/useBoundStore";

/**
 * Keeps a route's contents off screen unless the integration behind them is
 * connected, and sends a bookmarked or typed URL somewhere useful instead of
 * rendering a half-broken screen.
 *
 * The redirecting half of the pair: `HideIfNotPermitted` renders nothing and
 * moves on, this one navigates. Both read the same table in `useAccess`, so a
 * hidden button and its route can never disagree about what they require.
 *
 * Two different defaults, deliberately:
 *  - RENDER: nothing shows until the integration is known connected, so a
 *    surface can never flash in and be pulled back out a frame later.
 *  - REDIRECT: nothing navigates until `isResolved`, so a hard refresh with no
 *    session yet - or a failed fetch - leaves you where you are rather than
 *    bouncing you to `/integrations`.
 *
 * Not a `beforeLoad` redirect. The organization lives in Zustand and the
 * addresses in react-query, and neither re-runs a route lifecycle when it
 * changes, so a guard there would keep a stale surface alive after an
 * organization switch or a disconnect in another tab. A component gate is
 * reactive by construction. (The router is also created without a `context`,
 * so a loader has no `QueryClient` to reach for.)
 */
export default function IntegrationGate({
  surface,
  children,
}: {
  surface: Surface;
  children: ReactNode;
}) {
  const orgId = useBoundStore((state) => state.ui.activeOrgId);
  const { allows, isResolved } = useAccess();

  if (allows(surface)) return <>{children}</>;

  if (!isResolved) {
    return <PageLoader />;
  }

  return (
    <Navigate
      // With no organization there is nothing to connect yet, so land on the
      // app's home, whose center panel already offers "Create organization".
      to={orgId ? "/integrations" : "/conversations"}
      // The hash carries the open conversation; dropping it would silently
      // close whatever chat is on screen.
      hash={(prevHash) => prevHash!}
      replace
    />
  );
}
