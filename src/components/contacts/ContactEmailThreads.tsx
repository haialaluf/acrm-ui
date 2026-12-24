import { Mail } from "lucide-react";
import { useNavigate } from "@tanstack/react-router";
import { useTranslation } from "@/hooks/useTranslation";
import type { ConversationRow } from "@/queries/useContactConversations";
import { threadKey } from "@/utils/ConversationUtils";

/** Every email subject is a conversation of its own, so they are listed. */
export default function ContactEmailThreads({
  conversations,
  onOpen,
}: {
  conversations: ConversationRow[] | undefined;
  /** Replaces going to Messages. */
  onOpen?: (threadKey: string) => void;
}) {
  const { translate: t } = useTranslation();
  const navigate = useNavigate();
  const emailConversations = (conversations ?? []).filter(
    (conversation) => conversation.service === "email",
  );
  if (!emailConversations.length) return null;

  return (
    <div className="flex flex-col gap-[6px]">
      <div className="label">{t("Email conversations")}</div>
      {emailConversations.slice(0, 10).map((conversation) => (
        <button
          key={conversation.id}
          type="button"
          className="flex items-center gap-[8px] rounded-lg px-[10px] py-[6px] text-start text-[14px] hover:bg-accent"
          onClick={() => {
            const hash = threadKey(conversation);
            if (onOpen) onOpen(hash);
            else void navigate({ to: "/conversations", hash });
          }}
        >
          <Mail className="w-[14px] h-[14px] shrink-0 text-muted-foreground" />
          <span dir="auto" className="truncate grow">
            {conversation.extra?.subject || t("(no subject)")}
          </span>
          <span className="text-[12px] text-muted-foreground shrink-0">
            {new Date(conversation.created_at).toLocaleDateString()}
          </span>
        </button>
      ))}
    </div>
  );
}
