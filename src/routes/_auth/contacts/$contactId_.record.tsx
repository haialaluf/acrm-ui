import {
  createFileRoute,
  useNavigate,
  useRouter,
} from "@tanstack/react-router";
import SectionHeader from "@/components/SectionHeader";
import { useTranslation } from "@/hooks/useTranslation";
import { useContact } from "@/queries/useContacts";
import RecordSession from "@/components/therapy/RecordSession";

export const Route = createFileRoute("/_auth/contacts/$contactId_/record")({
  component: RecordSessionPage,
});

function RecordSessionPage() {
  const { translate: t } = useTranslation();
  const navigate = useNavigate();
  const router = useRouter();
  const { contactId } = Route.useParams();
  const { data: contact } = useContact(contactId);

  const back = () => {
    if (router.history.canGoBack()) return router.history.back();
    void navigate({
      to: "/contacts/$contactId",
      params: { contactId },
      search: { tab: "sessions" },
      hash: (prevHash) => prevHash!,
      replace: true,
    });
  };

  return (
    <>
      <SectionHeader title={t("Record session")} onBack={back} />
      {contact && (
        <RecordSession
          contact={contact}
          base="/contacts"
          onBack={back}
          onDone={(reportId) =>
            void navigate({
              to: "/contacts/$contactId/reports/$reportId",
              params: { contactId, reportId },
              hash: (prevHash) => prevHash!,
              replace: true,
            })
          }
        />
      )}
    </>
  );
}
