import { useNavigate } from "@tanstack/react-router";
import ChatHeader from "@/components/ChatHeader";
import ChatPane from "@/components/ChatPane";
import { Btn } from "@/components/leads/LeadBits";
import { useTranslation } from "@/hooks/useTranslation";
import type { LeadFlow } from "@/supabase/client";
import { stageOf } from "@/utils/leads";
import type { Person } from "@/utils/people";
import { usePersonThread } from "./personThread";
import StagePicker from "./StagePicker";

/** The open chat, with a way to its person's card and stage. */
export default function PersonChat({
  person,
  flow,
  isTherapy,
  isCardOpen,
  onOpenPerson,
  onPickStage,
  onBack,
}: {
  person: Person | undefined;
  flow: LeadFlow | null;
  isTherapy: boolean;
  /** Their card, which shows the stage as well, is open beside the chat. */
  isCardOpen: boolean;
  onOpenPerson: (contactId: string) => void;
  onPickStage: (person: Person, stageId: string) => void;
  onBack?: () => void;
}) {
  const { translate: t } = useTranslation();
  const navigate = useNavigate();
  const { newThread } = usePersonThread(isTherapy);
  const canStart =
    !!person && person.contact.status !== "removed" && !!newThread(person);

  return (
    <ChatPane
      header={
        <ChatHeader
          person={person?.contact}
          onOpenPerson={onOpenPerson}
          onBack={onBack}
        >
          {flow && person && !isCardOpen && !person.contact.archived_at && (
            <div className="hidden md:block shrink-0 ms-[8px]">
              <StagePicker
                flow={flow}
                stage={person.stage ?? stageOf(flow, person.tab)}
                onPick={(stageId) => onPickStage(person, stageId)}
              />
            </div>
          )}
        </ChatHeader>
      }
      start={
        canStart && (
          <Btn
            kind="primary"
            onClick={() =>
              void navigate({
                to: "/conversations/bulk-send",
                state: { contactIds: [person.id] },
              })
            }
          >
            {t("Send a first message")}
          </Btn>
        )
      }
    />
  );
}
