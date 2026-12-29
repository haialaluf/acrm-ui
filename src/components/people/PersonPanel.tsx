import type { OutcomeSubmit } from "@/components/leads/OutcomeForm";
import SidePanel, { type PanelPlace } from "@/components/SidePanel";
import Spinner from "@/components/Spinner";
import { useTranslation } from "@/hooks/useTranslation";
import type { LeadFlow } from "@/supabase/client";
import type { Person } from "@/utils/people";
import Empty from "./Empty";
import type { PatientScreen } from "./patientScreen";
import PersonCard from "./PersonCard";
import type { OpenOptions, PersonWork } from "./usePersonWork";

/** The card at the side of the screen, beside a list or a chat. */
export default function PersonPanel({
  person,
  isPending = false,
  flow,
  isTherapy,
  work,
  place = null,
  canFollow = false,
  onSave = (saved, submit) => work.save(saved, submit),
  onOpen,
  isTalking,
  isWide = false,
  onWide,
  screen = null,
  onOpenThread,
}: {
  person: Person | undefined;
  isPending?: boolean;
  flow: LeadFlow | null;
  isTherapy: boolean;
  work: PersonWork;
  place?: PanelPlace | null;
  canFollow?: boolean;
  onSave?: (
    person: Person,
    submit: OutcomeSubmit,
    follow: false | "go" | "ask",
  ) => Promise<boolean>;
  onOpen: (personId: string | null, options?: OpenOptions) => void;
  isTalking: boolean;
  isWide?: boolean;
  onWide?: (isWide: boolean) => void;
  screen?: PatientScreen | null;
  onOpenThread: (threadKey: string) => void;
}) {
  const { translate: t } = useTranslation();

  return (
    <SidePanel
      label={t("Contact card")}
      place={place}
      onGo={(id) => onOpen(id)}
      onClose={screen ? undefined : () => onOpen(null)}
      isWide={isWide}
      onWide={onWide}
    >
      {person ? (
        <PersonCard
          key={person.id}
          person={person}
          flow={flow}
          isTherapy={isTherapy}
          {...work.cardProps(person)}
          canFollow={canFollow}
          onSave={(submit, follow) => onSave(person, submit, follow)}
          isTalking={isTalking}
          isWide={isWide}
          screen={screen}
          onOpenThread={onOpenThread}
          onMerged={(survivorId) => onOpen(survivorId, { force: true })}
          onDeleted={() => onOpen(null, { force: true, thread: null })}
        />
      ) : isPending ? (
        <div className="flex justify-center py-[64px] appear-late">
          <Spinner size={24} />
        </div>
      ) : (
        <Empty
          title={t("This person is not here anymore")}
          body={t("They may have been deleted, or belong to another business.")}
        />
      )}
    </SidePanel>
  );
}
