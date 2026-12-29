import {
  type EmailEnvelope,
  type MessageRow,
  type OutgoingStatus,
  type ToolInfo,
} from "@/supabase/client";
import { EmailBubbleFooter } from "./EmailOriginal";
import AudioMessage from "./AudioMessage";
import DocumentMessage from "./DocumentMessage";
import ImageMessage from "./ImageMessage";
import VideoMessage from "./VideoMessage";
import { mediaCategory } from "./media";
import StatusIcon from "./StatusIcon";
import dayjs from "dayjs";
import { Remarkable } from "remarkable";
import {
  type FormEventHandler,
  type PropsWithChildren,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from "react";
import { prettyPrintJson } from "pretty-print-json";
import { replyText } from "@/utils/replyText";
import { useTranslation } from "@/hooks/useTranslation";
import AvatarComponent from "@/components/Avatar";
import { useAgent } from "@/queries/useAgents";
import { AVATAR_BG_COLORS, AVATAR_TEXT_COLORS } from "@/utils/colors";
import type { Json } from "@/supabase/db_types";
import {
  bookingLinkIn,
  ButtonKindIcon,
  type PreviewButton,
} from "@/components/templateButtons";
import TemplateMessage from "./TemplateMessage";
import BookingLinkPreview from "./BookingLinkPreview";
import SharedContactCard from "./SharedContactCard";
import MessageReactions from "./MessageReactions";
import ReactionPicker from "./ReactionPicker";
import MessageActions from "./MessageActions";
import QuotedMessage from "./QuotedMessage";
import { useLongPress } from "@/hooks/useLongPress";
import { useActiveConversation } from "@/hooks/useThread";
import { Mail } from "lucide-react";
import type { Reaction } from "@/utils/reactions";

const md = new Remarkable({
  breaks: true,
  html: false, // Security: Disabled to prevent XSS from untrusted WhatsApp messages
  linkify: true,
  linkTarget: "_blank",
  typographer: true,
});

// Links open in a new tab, so they need `rel="noopener noreferrer"`; Remarkable
// emits `target` itself (linkTarget above) but has no option for `rel`. Wrap its
// own link_open instead of replacing it: the built-in escapes `href` and
// `title`, and the replacement this used to be did not. A contact could close
// the `title` attribute from inside an ordinary inbound message and inject
// event handlers that ran in this origin - `html: false` does not cover
// attributes the renderer itself builds.
const renderLinkOpen = md.renderer.rules.link_open;

md.renderer.rules.link_open = (tokens, idx, options, env, instance) =>
  renderLinkOpen(tokens, idx, options, env, instance).replace(
    />$/,
    ' rel="noopener noreferrer">',
  );

// Convert WhatsApp formatting to standard markdown for Remarkable rendering
// Mirrors whatsappToMarkdown from acrm-api/_shared/markdown.ts
function whatsappToMarkdown(text: string): string {
  const parts = text.split(/(`{3}[\s\S]*?`{3})/);

  return parts
    .map((part) => {
      if (part.startsWith("```")) return part;

      const subParts = part.split(/(`[^`]+`)/);

      return subParts
        .map((subPart) => {
          if (subPart.startsWith("`")) return subPart;

          let processed = subPart;
          // Bold: *text* -> **text**
          processed = processed.replace(/\*([^*]+?)\*/g, "**$1**");
          // Italic: _text_ -> *text*
          processed = processed.replace(/_([^_]+?)_/g, "*$1*");
          // Strikethrough: ~text~ -> ~~text~~
          processed = processed.replace(/~([^~]+?)~/g, "~~$1~~");

          return processed;
        })
        .join("");
    })
    .join("");
}

export function Markdown({
  content,
  direction,
  onInput,
  withoutEndingSpace,
  plain,
}: {
  content: string;
  direction: MessageRow["direction"];
  onInput?: FormEventHandler<HTMLDivElement>;
  withoutEndingSpace?: boolean;
  /** Email text: `*`, `_` and `~` are ordinary characters there, not
   *  WhatsApp formatting. */
  plain?: boolean;
}) {
  // Hack to induce some space to not to overwrite the timestamp.
  if (!withoutEndingSpace) {
    content += "&emsp;&emsp;&emsp;";

    if (direction === "outgoing") {
      content += "&emsp;&emsp;";
    }
  }

  const renderedHTML = md.render(plain ? content : whatsappToMarkdown(content));

  return (
    <div
      className="markdown"
      dangerouslySetInnerHTML={{ __html: renderedHTML }}
      onInput={onInput}
    />
  );
}

export function TextMessage({
  header,
  body,
  footer,
  buttons,
  preview,
  timestamp,
  status,
  onInput,
  direction,
  type,
  fixedWidth,
  plain,
}: {
  header?: string;
  body: string | Json;
  footer?: string;
  buttons?: PreviewButton[];
  /** Link card shown above the text, the way WhatsApp stacks one. */
  preview?: ReactNode;
  timestamp?: string;
  status?: OutgoingStatus;
  onInput?: FormEventHandler<HTMLDivElement>;
  direction: MessageRow["direction"];
  type?: "markdown" | "json";
  fixedWidth?: boolean;
  plain?: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  const { translate: t } = useTranslation();
  const MAX_LENGTH = 500;

  // Calculate if content is "too long"
  const isTooLong =
    type === "json"
      ? JSON.stringify(body).length > MAX_LENGTH
      : (body as string).length > MAX_LENGTH;

  return (
    <>
      {/* `dir="auto"` takes the direction from the message's first strong
          character, so a Hebrew message lays out RTL (punctuation at its end,
          timestamp at its logical end) even in an LTR interface. */}
      <div dir="auto" className="relative">
        {/* Content */}
        <div
          className={
            "pl-[6px] pt-[6px] pb-[5px] pr-[4px]" +
            (fixedWidth ? " w-[320px]" : "")
          }
        >
          {/* Link preview */}
          {preview}

          {/* Header */}
          {header && (
            <div className="text-[15px] mb-3 font-semibold">{header}</div>
          )}

          {/* Body */}
          {type === "json" ? (
            <>
              <div
                className={
                  "scrollbar-hide overflow-x-auto " +
                  (isTooLong && !expanded
                    ? "max-h-[150px] overflow-y-hidden"
                    : "")
                }
              >
                <pre
                  dangerouslySetInnerHTML={{
                    __html: prettyPrintJson.toHtml(body as Json, {
                      indent: 2,
                    }),
                  }}
                />
              </div>

              {/* This invisible inline element does not play well with Markdown block elements. */}
              {!!footer && (
                <span className="text-[11px] mx-[4px] invisible">
                  {dayjs(timestamp).format("HH:mm")}
                  {direction === "outgoing" && (
                    <span className="px-[8px] ms-[3px]"></span>
                  )}
                </span>
              )}
            </>
          ) : body ? (
            <div
              className={
                "scrollbar-hide overflow-x-auto " +
                (isTooLong && !expanded
                  ? "max-h-[150px] overflow-y-hidden"
                  : "")
              }
            >
              <Markdown
                content={body as string}
                direction={direction}
                onInput={onInput}
                withoutEndingSpace={!!footer}
                plain={plain}
              />
            </div>
          ) : (
            /* Nothing but a link card. The timestamp is positioned against the
               bubble's bottom edge, so reserve just its own height - a full
               text line (the bubble's 19px leading) would leave it floating
               well clear of the card. */
            <div className="h-[15px]" />
          )}

          {isTooLong && (
            <div
              className="text-primary cursor-pointer mt-1"
              onClick={() => setExpanded(!expanded)}
            >
              {/* The bubble may run the other way; without its own direction the
                  trailing dots land in front of the words. */}
              <span dir="auto">
                {expanded ? t("show less...") : t("show more...")}
              </span>
            </div>
          )}

          {/* Footer */}
          {footer && (
            <div className="text-[13px] text-muted-foreground mt-1">
              {footer}
              <span className="text-[11px] mx-[4px] invisible">
                {dayjs(timestamp).format("HH:mm")}
                {direction === "outgoing" && !!status && (
                  <span className="px-[8px] ms-[3px]"></span>
                )}
              </span>
            </div>
          )}
        </div>

        {/* Timestamp - positioned at the text's logical end so it sits in the
            trailing-space gap in both LTR and RTL layouts. */}
        <div className="text-[11px] text-muted-foreground absolute bottom-[0px] end-[7px] flex items-center">
          {dayjs(timestamp).format("HH:mm")}
          {direction === "outgoing" && !!status && <StatusIcon {...status} />}
        </div>
      </div>

      {/* Actions - CTA buttons stacked inside the bubble, divided by hairlines */}
      {buttons?.map((button, idx) => (
        <div
          key={idx}
          className="py-3 border-t border-border flex items-center justify-center gap-[6px] text-primary"
        >
          <ButtonKindIcon kind={button.kind} className="w-[15px] h-[15px]" />
          {button.text}
        </div>
      ))}
    </>
  );
}

function Avatar({
  agentId,
  color,
  display,
}: {
  agentId: string;
  color: string;
  display: "name" | "picture-left" | "picture-right";
}) {
  const { data: agent } = useAgent(agentId);

  // RLS hides super-admin agents, so their messages resolve to no agent row.
  if (!agent) return null;

  if (display === "picture-left" || display === "picture-right") {
    return (
      <AvatarComponent
        src={agent.picture}
        fallback={agent.name.charAt(0) || "A"}
        size={28}
        className={
          `${(color && AVATAR_BG_COLORS[color]) || ""} absolute text-foreground border border-border -top-[0.25px]` +
          (display === "picture-left" ? " -left-[38px]" : " -right-[38px]")
        }
      />
    );
  }

  if (display === "name") {
    return (
      <div
        className={`text-[12.8px] p-[6px] pb-0 ${(color && AVATAR_TEXT_COLORS[color]) || ""}`}
      >
        {agent.name}
      </div>
    );
  }
}

// Shared in/out message classes. I could not find a better way to do it. - cabra 15/05/2024
const msgRowClasses = "lg:px-[63px] px-[24px] flex";
const avatarMsgRowClasses = "lg:px-[calc(63px+38px)] px-[calc(24px+33px)] flex";

/* `wrap-anywhere` rather than `break-words`: the break opportunities the latter
   introduces are ignored when a box's min-content width is computed, so one long
   unbreakable token - a booking URL is the usual one - pushed the bubble past
   its max-width and, with it, the whole list sideways on a phone. */
const msgBubbleClasses =
  "relative rounded-lg shadow wrap-anywhere text-[14.2px] leading-[19px] p-[3px]";

const textMsgMaxWidth = " max-w-[90%] lg:max-w-[65%]";

const msgTailClasses = "w-[8px] h-[13px] absolute top-0";

/* The quoted block sits inside the bubble's own 3px padding, above the content.
   The min-width keeps a short quote from collapsing narrower than the text it
   introduces, which is what makes the pair read as one card. */
const quotedInBubbleClasses = "mx-[3px] mt-[3px] mb-[2px] min-w-[160px]";

/** Brief flash marking the message a quote jumped to. */
const highlightClasses = " ring-2 ring-primary transition-shadow duration-300";

/**
 * The column a bubble lives in: the bubble itself, the reaction chips hanging
 * off its bottom edge, and the picker floating above it.
 *
 * The max-width used to sit on the bubble; it moved here so the chips line up
 * with the bubble's edge. It is equivalent - the bubble is this column's only
 * wide child.
 */
function BubbleColumn({
  align,
  text,
  reactions,
  onReact,
  reactDisabledReason,
  onReply,
  replyDisabledReason,
  bubbleColor,
  children,
}: PropsWithChildren<{
  align: "start" | "end";
  text?: boolean;
  reactions?: Reaction[];
  onReact?: (emoji: string) => void;
  reactDisabledReason?: string;
  onReply?: () => void;
  replyDisabledReason?: string;
  bubbleColor: string;
}>) {
  // A long press brings out the same two buttons hover does on a pointer
  // device - the reaction smiley and the actions chevron - and neither opens
  // until it is tapped, the way WhatsApp does it.
  const [revealed, setRevealed] = useState(false);
  const longPress = useLongPress(() => setRevealed(true));

  const column = useRef<HTMLDivElement>(null);

  /* Touch has no "pointer left the bubble", so the pinned buttons are put away
     by the next press elsewhere. A document listener rather than a backdrop:
     the chat list positions every row with a `transform`, which makes it the
     containing block for `position: fixed`, so a "full screen" overlay would
     only ever cover its own row. The menus these buttons open portal out of
     this subtree, so they are matched by class. */
  useEffect(() => {
    if (!revealed) return;

    const dismiss = (event: PointerEvent) => {
      const target = event.target as HTMLElement | null;

      if (
        column.current?.contains(target) ||
        target?.closest(".emoji-popover, .ant-dropdown")
      ) {
        return;
      }

      setRevealed(false);
    };

    document.addEventListener("pointerdown", dismiss);

    return () => document.removeEventListener("pointerdown", dismiss);
  }, [revealed]);

  // Nothing to offer on messages that never reach a channel (tool traces).
  const reactable = !!onReact || !!reactDisabledReason;
  const replyable = !!onReply || !!replyDisabledReason;

  return (
    <div
      ref={column}
      className={
        "group relative flex flex-col " +
        (align === "end" ? "items-end" : "items-start") +
        // max-w-65% applies to text only but could not find a way to abstract it
        (text ? textMsgMaxWidth : "")
      }
      {...(reactable || replyable ? longPress : {})}
    >
      {reactable && (
        <ReactionPicker
          align={align}
          current={reactions?.find((r) => r.side === "org")?.emoji}
          onPick={onReact ?? (() => {})}
          disabledReason={reactDisabledReason}
          revealed={revealed}
        />
      )}
      {replyable && (
        <MessageActions
          bubbleColor={bubbleColor}
          onReply={onReply ?? (() => {})}
          disabledReason={replyDisabledReason}
          revealed={revealed}
        />
      )}
      {children}
      {!!reactions?.length && (
        <MessageReactions
          reactions={reactions}
          align={align}
          onRemove={onReact}
        />
      )}
    </div>
  );
}

export function InMessage({
  text,
  first,
  last,
  avatar,
  reactions,
  onReact,
  reactDisabledReason,
  onReply,
  replyDisabledReason,
  quoted,
  hasQuote,
  onJumpToQuoted,
  highlight,
  children,
}: PropsWithChildren<UIMessage>) {
  return (
    <div
      className={
        (avatar ? avatarMsgRowClasses : msgRowClasses) +
        " justify-start" +
        // Chips overhang the bubble, so a grouped message needs the full gap.
        (last || reactions?.length ? " mb-[12px]" : " mb-[2px]")
      }
    >
      <BubbleColumn
        align="start"
        text={text}
        reactions={reactions}
        onReact={onReact}
        reactDisabledReason={reactDisabledReason}
        onReply={onReply}
        replyDisabledReason={replyDisabledReason}
        bubbleColor="from-incoming-chat-bubble"
      >
        <div
          className={
            msgBubbleClasses +
            " bg-incoming-chat-bubble text-foreground" +
            (first ? " rounded-tl-none" : "") +
            (highlight ? highlightClasses : "")
          }
        >
          {first && (
            <>
              {avatar && <Avatar {...avatar} display="picture-left" />}
              <svg
                className={
                  msgTailClasses + " text-incoming-chat-bubble -left-[8px]"
                }
              >
                <use href="/icons.svg#tail-in" />
              </svg>
            </>
          )}
          {avatar && first && <Avatar {...avatar} display="name" />}
          {hasQuote && (
            <QuotedMessage
              message={quoted}
              onClick={onJumpToQuoted}
              className={quotedInBubbleClasses}
            />
          )}
          {children}
        </div>
      </BubbleColumn>
    </div>
  );
}

export function OutMessage({
  text,
  first,
  last,
  children,
  avatar,
  internal,
  reactions,
  onReact,
  reactDisabledReason,
  onReply,
  replyDisabledReason,
  quoted,
  hasQuote,
  onJumpToQuoted,
  highlight,
}: PropsWithChildren<UIMessage>) {
  return (
    <div
      className={
        (avatar ? avatarMsgRowClasses : msgRowClasses) +
        " justify-end" +
        (last || reactions?.length ? " mb-[12px]" : " mb-[2px]")
      }
    >
      <BubbleColumn
        align="end"
        text={text}
        reactions={reactions}
        onReact={onReact}
        reactDisabledReason={reactDisabledReason}
        onReply={onReply}
        replyDisabledReason={replyDisabledReason}
        bubbleColor={
          internal ? "from-incoming-chat-bubble" : "from-outgoing-chat-bubble"
        }
      >
        <div
          className={
            msgBubbleClasses +
            " text-foreground" +
            (first ? " rounded-tr-none" : "") +
            (internal
              ? " bg-incoming-chat-bubble"
              : " bg-outgoing-chat-bubble") +
            (highlight ? highlightClasses : "")
          }
        >
          {first && (
            <>
              {!!avatar && <Avatar {...avatar} display="picture-right" />}
              <svg
                className={
                  msgTailClasses +
                  " -right-[8px]" +
                  (internal
                    ? " text-incoming-chat-bubble"
                    : " text-outgoing-chat-bubble")
                }
              >
                <use href="/icons.svg#tail-out" />
              </svg>
            </>
          )}
          {!!avatar && first && <Avatar {...avatar} display="name" />}
          {hasQuote && (
            <QuotedMessage
              message={quoted}
              onClick={onJumpToQuoted}
              className={quotedInBubbleClasses}
            />
          )}
          {children}
        </div>
      </BubbleColumn>
    </div>
  );
}

type UIMessage = {
  text?: boolean;
  first?: boolean;
  last?: boolean;
  orgName?: string;
  convName?: string;
  avatar?: { agentId: string; color: string };
  internal?: boolean;
  /** Live reactions on this message - at most one per party. */
  reactions?: Reaction[];
  /** Adds, replaces or removes the organization's reaction. Absent = read-only. */
  onReact?: (emoji: string) => void;
  /** Why reacting is unavailable; shows the picker greyed with this tooltip. */
  reactDisabledReason?: string;
  /** Starts a reply to this message. Absent = no reply affordance at all. */
  onReply?: () => void;
  /** Why replying is unavailable; shows the item greyed with this tooltip. */
  replyDisabledReason?: string;
  /** This message is a reply - draw the quoted block. */
  hasQuote?: boolean;
  /** The message it quotes, when that one is in the loaded window. */
  quoted?: MessageRow;
  /** Scrolls to the quoted message. Absent when it is not loaded. */
  onJumpToQuoted?: () => void;
  /** Flashes the bubble; set right after a quote jumped to it. */
  highlight?: boolean;
};

/* ─── Content render strategies ───────────────────────────────────────────
   A message's inner content is rendered by the first strategy whose `matches`
   predicate accepts its content. Adding a new content kind means adding a leaf
   component and one entry below - no growing if/else chain. */

type MessageContentProps = {
  message: MessageRow;
  header?: string;
  fixedWidth?: boolean;
  orgName?: string;
  convName?: string;
};

function TextContent({ message, header, fixedWidth }: MessageContentProps) {
  if (message.content.type !== "text") return null;
  // A booking link is sent with `preview_url: true`, so WhatsApp shows a card
  // for it - draw the same card here rather than leaving a bare URL. When the
  // message is nothing but the link, WhatsApp drops the URL text too: the card
  // already carries it, so all that is left is the raw token.
  const text = message.content.text ?? "";
  const bookingLink = bookingLinkIn(text);
  const body = text.trim() === bookingLink ? "" : text;
  const email = (message.content as { email?: EmailEnvelope }).email;
  return (
    <>
      <TextMessage
        header={header}
        body={body}
        preview={
          bookingLink ? (
            <BookingLinkPreview url={bookingLink} />
          ) : email?.subject ? (
            <EmailSubject subject={email.subject} />
          ) : undefined
        }
        type="markdown"
        direction={message.direction}
        timestamp={message.timestamp}
        status={message.direction === "outgoing" ? message.status : undefined}
        fixedWidth={fixedWidth}
        plain={message.service === "email"}
      />
      {email && message.direction === "incoming" && (
        <EmailBubbleFooter message={message} envelope={email} />
      )}
    </>
  );
}

/** Shown only when a message strays from the thread's subject, which the
 *  header already carries. */
function EmailSubject({ subject }: { subject: string }) {
  const threadSubject = useActiveConversation()?.extra?.subject;
  const strip = (s: string) => s.replace(/^((re|fwd?):\s*)+/i, "").trim();
  if (threadSubject && strip(threadSubject) === strip(subject)) return null;
  return (
    <div
      dir="auto"
      className="flex items-center gap-[5px] mb-[3px] text-[12px] text-muted-foreground"
    >
      <Mail size={12} className="shrink-0" />
      {subject}
    </div>
  );
}

function ReplyContent({ message, header, fixedWidth }: MessageContentProps) {
  return (
    <TextMessage
      header={header}
      body={replyText(message.content) ?? ""}
      type="markdown"
      direction={message.direction}
      timestamp={message.timestamp}
      status={message.direction === "outgoing" ? message.status : undefined}
      fixedWidth={fixedWidth}
    />
  );
}

function SharedContactsContent({
  message,
  header,
  fixedWidth,
}: MessageContentProps) {
  if (message.content.type !== "data" || message.content.kind !== "contacts") {
    return null;
  }
  return (
    <TextMessage
      header={header}
      body=""
      preview={message.content.data.map((contact, i) => (
        <SharedContactCard key={i} contact={contact} />
      ))}
      type="markdown"
      direction={message.direction}
      timestamp={message.timestamp}
      status={message.direction === "outgoing" ? message.status : undefined}
      fixedWidth={fixedWidth}
    />
  );
}

function DataTextContent({ message, header, fixedWidth }: MessageContentProps) {
  if (message.content.type !== "data" || !message.content.text) return null;
  return (
    <TextMessage
      header={header}
      body={message.content.text}
      type="markdown"
      direction={message.direction}
      timestamp={message.timestamp}
      status={message.direction === "outgoing" ? message.status : undefined}
      fixedWidth={fixedWidth}
    />
  );
}

function DataJsonContent({ message, header, fixedWidth }: MessageContentProps) {
  if (message.content.type !== "data") return null;
  return (
    <TextMessage
      header={header}
      body={message.content.data}
      type="json"
      direction={message.direction}
      timestamp={message.timestamp}
      status={message.direction === "outgoing" ? message.status : undefined}
      fixedWidth={fixedWidth}
    />
  );
}

function FileContent({ message, orgName, convName }: MessageContentProps) {
  if (message.content.type !== "file") return null;
  // Resolve the renderer by kind first, falling back to MIME (see
  // mediaCategory). This keeps the Instagram "native" kinds - a shared reel
  // (ig_reel/reel) is a video, a post/story is decided by MIME - rendering
  // correctly even when the stored MIME is wrong.
  const category = mediaCategory(
    message.content.kind,
    message.content.file.mime_type || "",
  );
  switch (category) {
    case "audio":
      return (
        <AudioMessage
          message={message}
          orgName={orgName || ""}
          convName={convName || ""}
        />
      );
    case "video":
      return <VideoMessage {...message} />;
    case "image":
      return <ImageMessage {...message} />;
    default:
      return <DocumentMessage {...message} />;
  }
}

function MissingContent({ message, header, fixedWidth }: MessageContentProps) {
  const { translate: t } = useTranslation();
  if (message.content.type !== "data") return null;
  const label =
    message.content.kind === "media_placeholder"
      ? t("Unavailable media")
      : t("Unavailable message");
  return (
    <TextMessage
      header={header}
      body={`_${label}_`}
      type="markdown"
      direction={message.direction}
      timestamp={message.timestamp}
      status={message.direction === "outgoing" ? message.status : undefined}
      fixedWidth={fixedWidth}
    />
  );
}

type MessageStrategy = {
  matches: (content: MessageRow["content"]) => boolean;
  /** Whether the bubble uses the text-style width treatment. */
  text: boolean;
  Component: (props: MessageContentProps) => ReactNode;
};

// Order matters: more specific data kinds (template, button reply, captioned
// data) must precede the generic JSON fallback.
const MESSAGE_STRATEGIES: MessageStrategy[] = [
  { matches: (c) => c.type === "text", text: true, Component: TextContent },
  {
    matches: (c) => c.type === "data" && !c.data && !c.text,
    text: true,
    Component: MissingContent,
  },
  {
    matches: (c) => c.type === "data" && c.kind === "template" && !!c.data,
    text: true,
    Component: TemplateMessage,
  },
  {
    matches: (c) => !!replyText(c),
    text: true,
    Component: ReplyContent,
  },
  {
    matches: (c) =>
      c.type === "data" && c.kind === "contacts" && Array.isArray(c.data),
    text: true,
    Component: SharedContactsContent,
  },
  {
    matches: (c) => c.type === "data" && c.kind === "media_placeholder",
    text: true,
    Component: MissingContent,
  },
  {
    matches: (c) => c.type === "data" && !!c.text,
    text: true,
    Component: DataTextContent,
  },
  { matches: (c) => c.type === "data", text: true, Component: DataJsonContent },
  { matches: (c) => c.type === "file", text: false, Component: FileContent },
];

export default function Message(props: UIMessage & { message: MessageRow }) {
  const { translate: t } = useTranslation();

  let headerText: string | undefined = undefined;
  let fixedWidth = false;

  if ("tool" in props.message.content && props.message.content.tool) {
    const toolInfo = (props.message.content.tool as ToolInfo["tool"])!;

    const toolName = [
      "label" in toolInfo && toolInfo.label,
      "name" in toolInfo && toolInfo.name,
    ]
      .filter(Boolean)
      .join("__");

    if (toolInfo.event === "use") {
      headerText = `${t("Usage")}: ${toolName}`;
    } else if (toolInfo.event === "result") {
      headerText = `${t("Result")}: ${toolName}`;
    }

    fixedWidth = true;
  }

  const strategy = MESSAGE_STRATEGIES.find((s) =>
    s.matches(props.message.content),
  );

  const content = strategy ? (
    <strategy.Component
      message={props.message}
      header={headerText}
      fixedWidth={fixedWidth}
      orgName={props.orgName}
      convName={props.convName}
    />
  ) : null;

  const text = strategy?.text ?? false;

  return (
    <>
      {props.message.direction === "incoming" && (
        <InMessage {...{ ...props, text, fixedWidth }}>{content}</InMessage>
      )}
      {(props.message.direction === "outgoing" ||
        props.message.direction === "internal") && (
        <OutMessage
          {...{
            ...props,
            text,
            internal: props.message.direction === "internal",
            fixedWidth,
          }}
        >
          {content}
        </OutMessage>
      )}
    </>
  );
}
