import { useQueryClient } from "@tanstack/react-query";
import { useActiveConversation } from "@/hooks/useThread";
import {
  contactConversationsQuery,
  type ConversationRow,
} from "@/queries/useContactConversations";
import { useOrganizationsAddresses } from "@/queries/useOrganizationsAddresses";
import useBoundStore from "@/stores/useBoundStore";
import {
  contactThreadKey,
  parseThreadKey,
  threadKey,
} from "@/utils/ConversationUtils";
import type { Person } from "@/utils/people";

const phoneOf = ({ contact }: Person) =>
  contact.addresses.find((a) => a.service === "whatsapp")?.address;

/** Finds the chat to open for a person: their latest on any channel, else an
 *  empty one on WhatsApp. A clinic does not write first from here. */
export function usePersonThread(isTherapy: boolean) {
  const queryClient = useQueryClient();
  const orgId = useBoundStore((state) => state.ui.activeOrgId);
  const { data: orgAddresses } = useOrganizationsAddresses();
  const businessNumber = orgAddresses?.find(
    (a) => a.service === "whatsapp" && a.status === "connected",
  )?.address;

  /** The chat to start with someone who has none. */
  function newThread(person: Person) {
    const phone = phoneOf(person);
    return phone && businessNumber && !isTherapy
      ? contactThreadKey(businessNumber, phone)
      : null;
  }

  function pickThread(person: Person, conversations?: ConversationRow[]) {
    if (!conversations) return null;
    const [latest] = conversations;
    return latest ? threadKey(latest) : newThread(person);
  }

  /** Someone who cannot be written to still gets a chat, an empty one, so
   *  going from person to person does not close it. */
  async function findThread(person: Person) {
    const addresses = person.contact.addresses.map((a) => a.address);
    const conversations = addresses.length
      ? await queryClient.fetchQuery({
          ...contactConversationsQuery(orgId, person.id, addresses),
          staleTime: 60_000,
        })
      : [];
    return pickThread(person, conversations) ?? contactThreadKey("", person.id);
  }

  return { newThread, pickThread, findThread };
}

/** Whom the open chat is with. */
export function useChatPerson(people: Person[]) {
  const activeThreadKey = useBoundStore((state) => state.ui.activeThreadKey);
  const conversation = useActiveConversation();
  if (!activeThreadKey) return undefined;

  const { counterpart } = parseThreadKey(activeThreadKey);
  const address = conversation?.contact_address ?? counterpart;
  return people.find(
    (p) =>
      p.id === counterpart ||
      p.contact.addresses.some((a) => a.address === address),
  );
}
