import PageLoader from "@/components/PageLoader";
import { createFileRoute, Navigate } from "@tanstack/react-router";
import { useAccess } from "@/hooks/useAccess";
import useBoundStore from "@/stores/useBoundStore";

export const Route = createFileRoute("/_auth/")({
  component: OpenHome,
});

/** The dashboard, or Messages for members, who have no dashboard. */
function OpenHome() {
  const activeOrgId = useBoundStore((state) => state.ui.activeOrgId);
  const { allows, isResolved } = useAccess();

  // Right after signing in no organization is chosen yet.
  if (!activeOrgId || !isResolved) return <PageLoader />;

  return (
    <Navigate
      to={allows("/dashboard") ? "/dashboard" : "/conversations"}
      replace
    />
  );
}
