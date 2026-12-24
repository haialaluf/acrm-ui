import { useState, type ReactNode } from "react";
import { MessageSquare } from "lucide-react";
import useBoundStore from "@/stores/useBoundStore";
import { useActiveConversation } from "@/hooks/useThread";
import { useTranslation } from "@/hooks/useTranslation";
import { useCurrentAgent } from "@/queries/useAgents";
import { useThreadConversations } from "@/queries/useThreadMessages";
import { isGhost } from "@/utils/roles";
import Chat from "./Chat";
import ChatFooter from "./ChatFooter";
import ChatHeader from "./ChatHeader";
import FilePicker from "./FileUploader/FilePicker";
import FilePreviewer from "./FilePreviewer";

/** The open chat: who it is with, the messages and the message box. */
export default function ChatPane({
  header = <ChatHeader />,
  start,
}: {
  header?: ReactNode;
  /** Offered in place of the message box while nothing was ever written. */
  start?: ReactNode;
}) {
  const { translate: t } = useTranslation();
  const activeThreadKey = useBoundStore((state) => state.ui.activeThreadKey);
  const conversation = useActiveConversation();
  const { isSuccess } = useThreadConversations(activeThreadKey);
  const { data: agent } = useCurrentAgent();
  const [isHoveringFiles, setIsHoveringFiles] = useState(false);
  const canSend = !!conversation && !isGhost(agent?.extra?.role);

  return (
    <div
      className="relative grow min-w-0 min-h-0 flex flex-col overflow-hidden bg-chat"
      onDragEnter={() => canSend && setIsHoveringFiles(true)}
      onDrop={() => setIsHoveringFiles(false)}
    >
      {isHoveringFiles && <FilePicker setHovering={setIsHoveringFiles} />}
      <FilePreviewer />
      {header}
      {!conversation && isSuccess ? (
        <div className="grow flex flex-col items-center justify-center gap-[14px] px-[24px] text-center text-muted-foreground">
          <MessageSquare className="w-[28px] h-[28px]" />
          <div className="text-[16px]">{t("No messages yet")}</div>
          {start}
        </div>
      ) : (
        <>
          <Chat />
          <ChatFooter />
        </>
      )}
    </div>
  );
}
