import { createFileRoute } from "@tanstack/react-router";
import SettingsLayout from "@/components/settings/SettingsLayout";

export const Route = createFileRoute("/_auth/integrations")({
  component: SettingsLayout,
});
