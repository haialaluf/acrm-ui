import { createFileRoute, useParams } from "@tanstack/react-router";
import PeoplePage from "@/components/people/PeoplePage";
import { parsePeopleSearch } from "@/utils/peopleSearch";

export const Route = createFileRoute("/_auth/people")({
  validateSearch: parsePeopleSearch,
  component: People,
});

/** Also draws `/people/:personId`: the same list, with that person's card
 *  beside it, so opening a card never reloads or scrolls the list. With a chat
 *  after the `#`, the chat takes the list's place. */
function People() {
  // Read again here: the router keeps a value that `validateSearch` dropped.
  const search = parsePeopleSearch(Route.useSearch());
  const navigate = Route.useNavigate();
  const { personId = null } = useParams({ strict: false });

  const hash = (prevHash?: string) => prevHash!;
  const target = (id: string | null) =>
    id
      ? ({ to: "/people/$personId", params: { personId: id } } as const)
      : ({ to: "/people" } as const);

  return (
    <PeoplePage
      search={search}
      personId={personId}
      onSearch={(next) =>
        void navigate({
          ...target(personId),
          search: next,
          hash,
          replace: true,
        })
      }
      onOpen={(id, options) =>
        void navigate({
          ...target(id),
          search: (prev) => prev,
          hash: options?.thread === undefined ? hash : (options.thread ?? ""),
          // Back returns to the list, not through everyone looked at.
          replace: !!id && !!personId,
          ignoreBlocker: options?.force,
        })
      }
      onTalk={(threadKey, { keepsCard }) =>
        void navigate({
          ...target(keepsCard ? personId : null),
          search: (prev) => prev,
          hash: threadKey ?? "",
          replace: !threadKey,
        })
      }
    />
  );
}
