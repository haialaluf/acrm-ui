import { useContext } from "react";
import Avatar, { avatarHue } from "./Avatar";
import { useTheme } from "@/contexts/ThemeContext";
import { getStatusPresentation } from "@/utils/MessageStatusUtils";
import useBoundStore from "@/stores/useBoundStore";
import {
  type Draft,
  type InstagramContactAddressExtra,
  type MessageRow,
  type OutgoingStatus,
} from "@/supabase/client";
import ItemActions from "./ItemActions";
import ServiceBadge from "./ServiceBadge";
import dayjs from "dayjs";
import "dayjs/locale/es";
import "dayjs/locale/pt";
import localizedFormat from "dayjs/plugin/localizedFormat";
dayjs.extend(localizedFormat);
import { TickContext } from "@/contexts/useTick";
import { useTranslation } from "@/hooks/useTranslation";
import { AtSign, Hand } from "lucide-react";

import { useCurrentAgent, useCurrentAgents } from "@/queries/useAgents";
import { useContactByAddress } from "@/queries/useContacts";
import { useContactAddress } from "@/queries/useContactsAddresses";
import {
  formatPhoneNumber,
  instagramHandle,
  nameInitials,
} from "@/utils/FormatUtils";
import { useNavigate } from "@tanstack/react-router";
import { useThreadConversation } from "@/hooks/useThread";
import {
  contactAddressName,
  addressPicture,
  contactPicture,
} from "@/utils/ContactAddressUtils";
import { mediaPreview, messagePreviewText } from "@/utils/messagePreview";
import { isAdminRole } from "@/utils/roles";

function statusIcon(status: OutgoingStatus, t: (text: string) => string) {
  const { icon, color, title } = getStatusPresentation(status);

  return (
    <div>
      <svg
        className={
          `h-[18px] me-[3px] ${color}` +
          (icon === "clock" ? " w-[14px]" : " w-[18px]")
        }
      >
        {title && <title>{t(title)}</title>}
        <use href={`/icons.svg#chat-${icon}`} />
      </svg>
    </div>
  );
}

function severityClass(hours: number) {
  if (hours < 6) {
    return { text: "text-success-strong", bg: "bg-green-600 text-white" }; // First six hours (green)
  } else if (hours < 12) {
    return { text: "text-warning-strong", bg: "bg-amber-600 text-white" }; // Second six hours (yellow)
  } else if (hours < 24) {
    return { text: "text-destructive-strong", bg: "bg-red-600 text-white" }; // Remaining twelve hours (red)
  } else {
    return {
      text: "text-muted-foreground",
      bg: "bg-muted-foreground text-background",
    }; // Overdue (gray)
  }
}

export default function ChatListItem({ itemId }: { itemId: string }) {
  const navigate = useNavigate();
  const activeThreadKey = useBoundStore((state) => state.ui.activeThreadKey);

  const active = itemId === activeThreadKey;

  const conversation = useThreadConversation(itemId);

  const { data: contact } = useContactByAddress(conversation?.contact_address);
  const { data: contactAddress } = useContactAddress(
    conversation?.contact_address,
  );

  const { data: agent } = useCurrentAgent();
  const { data: agents } = useCurrentAgents();
  const isAdmin = isAdminRole(agent?.extra?.role);

  // The sidebar only ever holds the thread's most recent message (or whatever
  // the open conversation loaded), so this list is a preview source, never a
  // basis for counting.
  const messages: MessageRow[] | undefined = Array.from(
    useBoundStore((state) => state.chat.messages.get(itemId || ""))?.values() ||
      [],
  );

  // Counted server-side by `conversations_page` over the whole history and kept
  // live by realtime - the loaded window is far too small to derive it here.
  const unreadCount = useBoundStore(
    (state) => state.chat.threads.get(itemId)?.unread ?? 0,
  );

  // If the role is not admin, then do not show internal messages.
  const mostRecent = messages?.find(
    (m) => isAdmin || m.direction !== "internal",
  );

  const draft: Draft | null | undefined = conversation?.extra?.draft;

  const preview =
    +new Date(mostRecent?.timestamp || 0) >= +new Date(draft?.timestamp || 0)
      ? mostRecent
      : ({
          direction: "incoming", // direction is not important, except that incoming does not display status icons, which is correct for drafts
          content: {
            version: "1",
            type: "text",
            kind: "text",
            text: draft!.text,
          },
          timestamp: draft!.timestamp,
          status: {},
        } as MessageRow);

  const unread = (() => {
    let notification = false;

    // The @-mention marker still comes from the loaded messages: it only
    // matters for a thread that has unanswered incoming messages, and those
    // are exactly the ones whose tail is loaded.
    for (const msg of messages ?? []) {
      if (
        msg.direction === "internal" &&
        // @ts-expect-error notification is deprecated (TODO: remove)
        msg.content.kind === "notification"
      ) {
        notification = true;
      } else if (
        msg.direction === "outgoing" &&
        agents
          ?.filter((a) => !a.ai)
          .map((a) => a.id)
          .includes(msg.agent_id || "")
      ) {
        // Only humans can mark notifications as responded.
        break;
      }
    }

    return { count: unreadCount, notification };
  })();

  const tick = useContext(TickContext); // one-minute ticks

  const isPinned = conversation?.extra?.pinned;

  // Several email threads with one contact share a name; the subject is what
  // tells them apart.
  const emailSubject =
    conversation?.service === "email" ? conversation.extra?.subject : undefined;

  // Set when the agent handed this conversation off to a person and cleared
  // the moment one of them actually replies here - so its presence means
  // still waiting.
  const handoff = conversation?.extra?.handoff;

  const igExtra =
    conversation?.service === "instagram"
      ? (contactAddress?.extra as InstagramContactAddressExtra | null)
      : null;

  // Name fallback order: conversation.name → contact.name →
  // contactAddressName(contactAddress) → @username (Instagram)
  const name =
    conversation?.name ||
    contact?.name ||
    contactAddressName(contactAddress) ||
    (igExtra?.username ? instagramHandle(igExtra.username) : undefined);

  // When there is no name, show the (formatted) contact address instead of "?".
  // WhatsApp addresses are phone numbers; Instagram addresses need no formatting.
  const address = conversation?.contact_address;
  const displayName =
    name ||
    (address
      ? conversation?.service === "whatsapp"
        ? formatPhoneNumber(address)
        : address
      : "?");

  const { translate: t, currentLanguage } = useTranslation();
  const { isSolid } = useTheme();

  function formatTime(timestamp: string): string {
    const dayjsTs = dayjs(timestamp).locale(currentLanguage);

    const days = dayjs().diff(dayjsTs, "day", true);

    if (days < 1) return dayjsTs.format("HH:mm");

    if (days < 2) return t("yesterday");

    if (days < 7) return dayjsTs.format("dddd"); // Jueves

    return dayjsTs.format("DD/MM/YYYY");
  }

  const { mediaIcon, mediaPreviewContent } = mediaPreview(t, preview);

  // Note: severity depends on the most recent incoming message timestamp.
  // `mostRecent` does not distinguish between incoming/outgoing. Nonetheless
  // `severity` is used when `unread` is greater than zero. This only happens
  // when the most recent messages are of the incoming type.
  const severity = severityClass(
    tick.diff(mostRecent?.timestamp, "hours", true),
  );

  return (
    conversation && (
      <ItemActions trigger={["contextMenu"]} itemId={itemId} name={displayName}>
        <div
          className={
            "chat-list-item h-[72px] flex cursor-pointer rounded-xl group" +
            (active
              ? " bg-accent solid:bg-tonal solid:shadow-[inset_5px_0_0_var(--primary)] solid:rtl:shadow-[inset_-5px_0_0_var(--primary)]"
              : " hover:bg-accent")
          }
          onClick={(e) => {
            e.stopPropagation();
            e.preventDefault();
            // setActiveConv(itemId);
            navigate({
              to: "/conversations",
              // An open card follows to whoever this chat is with.
              search: (prev) =>
                prev.contact && contact ? { contact: contact.id } : {},
              hash: itemId,
            });
          }}
        >
          <div className="profile-picture ps-[10px] pe-[12px] flex items-center">
            <div className="relative">
              <Avatar
                src={addressPicture(contactAddress) ?? contactPicture(contact)}
                fallback={nameInitials(name || "?")}
                size={49}
                hue={isSolid && contact?.name ? avatarHue(contact.id) : null}
                className="bg-accent text-accent-foreground border border-border text-[16px]"
              />
              <ServiceBadge service={conversation.service} />
            </div>
          </div>
          <div className="info flex flex-col justify-center grow min-w-0 pe-[10px]">
            {/* Upper row */}
            <div className="flex justify-between items-baseline">
              <div
                dir="auto"
                className="truncate text-foreground text-[16px] solid:font-semibold"
              >
                {displayName}
              </div>
              <div
                className={
                  "text-[12px] ms-[8px] shrink-0 capitalize tabular-nums" +
                  (unread.count
                    ? ` ${severity.text} font-bold`
                    : " text-muted-foreground")
                }
              >
                {preview && formatTime(preview.timestamp)}
              </div>
            </div>
            {/* Lower row */}
            <div className="flex justify-between mt-[2px] items-start">
              <div className="min-w-0 flex items-start text-muted-foreground">
                {preview?.direction === "outgoing" &&
                  statusIcon(preview.status, t)}
                {preview?.agent_id && preview.agent_id !== agent?.id && (
                  <div className="text-primary text-[14px] me-1 shrink-0">
                    {agents?.find((a) => a.id === preview.agent_id)?.name ||
                      "?"}
                    :
                  </div>
                )}
                {mediaIcon}
                {draft && (
                  <div className="text-[14px] text-primary me-1 whitespace-nowrap">
                    {t("Draft:")}
                  </div>
                )}
                {preview?.content.type === "data" &&
                  preview?.content.kind === "template" && (
                    <div className="text-[14px] text-primary me-1 whitespace-nowrap">
                      {t("Template:")}
                    </div>
                  )}
                <div dir="auto" className="truncate text-[14px]">
                  {emailSubject && (
                    <span className="text-foreground">{emailSubject} · </span>
                  )}
                  {preview && messagePreviewText(preview, mediaPreviewContent)}
                </div>
              </div>

              <div className="flex flex-row items-center">
                {/* Handoff - waiting on a person, doesn't pause the assistant */}
                {handoff && (
                  <span
                    className="ms-[6px]"
                    title={`${t("Waiting on a person")}: ${handoff.reason}`}
                  >
                    <Hand className="h-[17px] w-[17px] text-muted-foreground" />
                  </span>
                )}
                {/* Pin - For now just conversations can be fixed */}
                {isPinned && (
                  <svg className="h-[18px] w-[12px] ms-[6px] text-muted-foreground">
                    <use href="/icons.svg#pin" />
                  </svg>
                )}
                {/* Mention */}
                {unread.notification && (
                  <AtSign
                    className={`h-[15px] w-[15px] ms-[6px] ${severity.text}`}
                  />
                )}
                {/* Pending messages badge */}
                {unread.count > 0 && (
                  <div className="ms-[6px]">
                    <span
                      className={`font-bold text-[12px] rounded-full py-[2px] px-[6px] tabular-nums ${severity.bg}`}
                    >
                      {unread.count}
                    </span>
                  </div>
                )}
                <ItemActions
                  trigger={["click"]}
                  itemId={itemId}
                  name={displayName}
                >
                  <svg
                    className="h-[20px] w-[19px] ms-[6px] text-muted-foreground hidden group-hover:block pointer-coarse:block"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <use href="/icons.svg#down" />
                  </svg>
                </ItemActions>
              </div>
            </div>
          </div>
        </div>
      </ItemActions>
    )
  );
}
