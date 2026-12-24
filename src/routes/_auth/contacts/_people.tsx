import {
  createFileRoute,
  useMatch,
  useParams,
  useSearch,
} from "@tanstack/react-router";
import { useWorkspace } from "@/hooks/useWorkspace";
import type { PatientScreen } from "@/components/people/patientScreen";
import PeoplePage from "@/components/people/PeoplePage";
import { parsePeopleSearch } from "@/utils/peopleSearch";

export const Route = createFileRoute("/_auth/contacts/_people")({
  validateSearch: parsePeopleSearch,
  component: People,
});

/** Draws `/contacts` and `/contacts/:contactId`: the same list, with that person's card
 *  beside it, so opening a card never reloads or scrolls the list. With a chat
 *  after the `#`, the chat takes the list's place. */
function People() {
  // Read again here: the router keeps a value that `validateSearch` dropped.
  const search = parsePeopleSearch(Route.useSearch());
  const navigate = Route.useNavigate();
  const { isTherapy } = useWorkspace();
  const { contactId: personId = null, reportId } = useParams({ strict: false });
  const { ai, line } = useSearch({ strict: false });
  const isRecord = !!useMatch({
    from: "/_auth/contacts/_people/$contactId/record",
    shouldThrow: false,
  });
  const screen: PatientScreen | null = isRecord
    ? { kind: "record" }
    : reportId
      ? { kind: "report", reportId, ai: !!ai, line }
      : personId && ai
        ? { kind: "ai" }
        : null;

  const hash = (prevHash?: string) => prevHash!;
  /** The list's own part of the address. */
  const list = (prev: Record<string, unknown>) => ({
    ...prev,
    ai: undefined,
    line: undefined,
  });
  const target = (id: string | null) =>
    id
      ? ({ to: "/contacts/$contactId", params: { contactId: id } } as const)
      : ({ to: "/contacts" } as const);

  return (
    <PeoplePage
      search={search}
      personId={personId}
      screen={screen}
      onSearch={(next) => {
        // The filters are out of reach meanwhile.
        if (screen && isTherapy) return;
        void navigate({
          ...target(personId),
          search: next,
          hash,
          replace: true,
        });
      }}
      onOpen={(id, options) =>
        void navigate({
          ...target(id),
          search: list,
          hash: options?.thread === undefined ? hash : (options.thread ?? ""),
          // Back returns to the list, not through everyone looked at.
          replace: !!id && !!personId,
          ignoreBlocker: options?.force,
        })
      }
      onTalk={(threadKey, { keepsCard }) =>
        void navigate({
          ...target(keepsCard ? personId : null),
          search: list,
          hash: threadKey ?? "",
          replace: !threadKey,
        })
      }
    />
  );
}
