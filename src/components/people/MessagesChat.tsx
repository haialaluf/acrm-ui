import { useNavigate } from "@tanstack/react-router";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { usePeople } from "@/queries/usePeople";
import PersonChat from "./PersonChat";
import PersonPanel from "./PersonPanel";
import { useChatPerson } from "./personThread";
import { usePersonWork, type OpenOptions } from "./usePersonWork";

/** The open chat in Messages, with the card of `contactId` beside it. */
export default function MessagesChat({
  contactId,
}: {
  contactId: string | null;
}) {
  const navigate = useNavigate();
  const isNarrow = useMediaQuery("(max-width: 1023px)");
  const { people, flow, isTherapy, isPending } = usePeople({
    needsActivity: !!contactId,
  });
  const chatPerson = useChatPerson(people);
  const work = usePersonWork({ flow, personId: contactId, onOpen: goTo });

  function open(id: string | null, options?: OpenOptions) {
    work.reset(id);
    goTo(id, options);
  }

  function goTo(id: string | null, options?: OpenOptions) {
    void navigate({
      to: "/conversations",
      search: id ? { contact: id } : {},
      hash: (prev) => prev!,
      replace: !!id && !!contactId,
      ignoreBlocker: options?.force,
    });
  }

  return (
    <div className="relative h-full flex">
      <PersonChat
        person={chatPerson}
        flow={flow}
        isTherapy={isTherapy}
        isCardOpen={!!contactId && contactId === chatPerson?.id}
        onOpenPerson={(id) => open(id === contactId ? null : id)}
        onPickStage={(person, stageId) => void work.pickStage(person, stageId)}
      />
      {contactId && (
        <PersonPanel
          person={people.find((p) => p.id === contactId)}
          isPending={isPending}
          flow={flow}
          isTherapy={isTherapy}
          work={work}
          onOpen={open}
          isTalking={!isNarrow}
          onOpenThread={(thread) =>
            void navigate({
              to: "/conversations",
              search: isNarrow ? {} : { contact: contactId },
              hash: thread,
            })
          }
        />
      )}
      {work.toast}
    </div>
  );
}
