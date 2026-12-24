import { createFileRoute, useParams } from "@tanstack/react-router";
import BroadcastsPage, {
  type BroadcastsTab,
} from "@/components/broadcasts/BroadcastsPage";

export const Route = createFileRoute("/_auth/broadcasts")({
  validateSearch: (raw: Record<string, unknown>): { tab?: BroadcastsTab } => ({
    tab: raw.tab === "upcoming" || raw.tab === "history" ? raw.tab : undefined,
  }),
  component: Broadcasts,
});

/** Draws `/broadcasts` and `/broadcasts/:batchKey`: one list, with that batch
 *  beside it, so opening one never reloads or scrolls the list. */
function Broadcasts() {
  const { tab } = Route.useSearch();
  const navigate = Route.useNavigate();
  const { batchKey } = useParams({ strict: false });

  return (
    <BroadcastsPage
      tab={tab}
      batchKey={batchKey}
      onTab={(next) =>
        void navigate({
          to: "/broadcasts",
          search: { tab: next },
          replace: true,
        })
      }
      onOpen={(key) =>
        void navigate({
          ...(key
            ? ({
                to: "/broadcasts/$batchKey",
                params: { batchKey: key },
              } as const)
            : ({ to: "/broadcasts" } as const)),
          search: { tab },
          // Back returns to the list, not through every one looked at.
          replace: !!key && !!batchKey,
        })
      }
    />
  );
}
