import { useRouterState } from "@tanstack/react-router";

/**
 * The address of the page on screen. `useLocation` already names the next page
 * while its code is still loading, so a layout that follows it changes shape
 * around the old one.
 */
export function useShownLocation() {
  return useRouterState({
    select: (s) =>
      s.isLoading ? (s.resolvedLocation ?? s.location) : s.location,
  });
}
