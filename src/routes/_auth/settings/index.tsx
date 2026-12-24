import { createFileRoute, Navigate } from "@tanstack/react-router";
import { useOnboarding } from "@/hooks/useOnboarding";

export const Route = createFileRoute("/_auth/settings/")({
  component: SettingsIndex,
});

function SettingsIndex() {
  const { step, isResolved, homePath } = useOnboarding();
  if (!isResolved) return null;

  // While onboarding, the same place the shell redirects to: two redirects
  // that disagree chase each other forever.
  return <Navigate to={step ? homePath : "/settings/organization"} replace />;
}
