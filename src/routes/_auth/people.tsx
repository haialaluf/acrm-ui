import { createFileRoute } from "@tanstack/react-router";
import PeoplePage from "@/components/people/PeoplePage";
import { parsePeopleSearch } from "@/utils/peopleSearch";

export const Route = createFileRoute("/_auth/people")({
  validateSearch: parsePeopleSearch,
  component: People,
});

function People() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();

  return (
    <PeoplePage
      search={search}
      onSearch={(next) =>
        void navigate({
          search: next,
          hash: (prevHash) => prevHash!,
          replace: true,
        })
      }
    />
  );
}
