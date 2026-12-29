import { Bot, Pause, User, UserRound } from "lucide-react";
import { useEffect, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import AssigneePicker from "@/components/people/AssigneePicker";
import { useAssignees } from "@/hooks/useAssignees";
import { useTranslation } from "@/hooks/useTranslation";
import { useContactByAddress } from "@/queries/useContacts";
import { type ConversationRow, NO_DEFAULT_AGENT } from "@/supabase/client";
import {
  assistantState,
  pauseRemainingMs,
  pauseWindowMs,
  updateConvExtra,
} from "@/utils/ConversationUtils";
import { fill } from "@/utils/fill";
import Switch from "./Switch";

/**
 * Whom this chat's contact is assigned to. An AI agent answers by itself, so it
 * comes with a switch that turns it off in this chat alone. Mirrors
 * agent-client/agent_selection.ts.
 */
export default function ConversationAgentSelect({
  conversation,
}: {
  conversation: ConversationRow;
}) {
  const { translate: t } = useTranslation();
  const navigate = useNavigate();
  const { data: contact, isLoading } = useContactByAddress(
    conversation.contact_address,
  );
  const { assigneeOf, isLoaded } = useAssignees();

  // Re-renders the pause countdown once a minute.
  const [, setTick] = useState(0);

  const answering = assigneeOf(contact?.assigned_to);
  // A chat with no contact is out of every member's sight, the default's too.
  const assignee = contact || answering?.ai ? answering : undefined;
  const windowMs = pauseWindowMs(assignee?.ai ? assignee.extra : null);
  const state = assignee?.ai ? assistantState(conversation, windowMs) : null;

  useEffect(() => {
    if (state !== "paused") return;

    const id = setInterval(() => setTick((n) => n + 1), 60_000);
    return () => clearInterval(id);
  }, [state]);

  if (!isLoaded || isLoading) return null;

  const remainingMs =
    state === "paused" ? pauseRemainingMs(conversation, windowMs) : 0;
  const pauseLabel =
    remainingMs >= 60 * 60 * 1000
      ? fill(t, "{n}h left", { n: Math.round(remainingMs / (60 * 60 * 1000)) })
      : fill(t, "{n}m left", {
          n: Math.max(1, Math.ceil(remainingMs / (60 * 1000))),
        });

  const turnOn = () =>
    void updateConvExtra(conversation, {
      default_agent_id: null,
      paused: null,
    });

  const look = {
    icon: state === "paused" && (
      <Pause className="w-[14px] h-[14px] shrink-0" />
    ),
    suffix: state === "paused" && (
      <span className="hidden sm:inline shrink-0">· {pauseLabel}</span>
    ),
    className: `text-[13px] ${
      state && state !== "active" ? "text-muted-foreground" : "text-foreground"
    }`,
  };
  const Icon = !assignee ? UserRound : assignee.ai ? Bot : User;

  return (
    <div className="flex items-center gap-[10px] min-w-0 max-w-[250px] px-[12px] py-[5px] min-h-[34px] rounded-full border border-border bg-popover">
      {contact ? (
        <AssigneePicker
          contact={contact}
          icon={look.icon || undefined}
          suffix={look.suffix}
          className={look.className}
          nameClassName="max-sm:sr-only"
          onAssigned={(assignedTo) => {
            // Choosing an AI agent here asks it to answer here.
            if (assigneeOf(assignedTo)?.ai) turnOn();
          }}
          onLost={() => void navigate({ to: ".", hash: undefined })}
        />
      ) : (
        <span
          title={t("Assigned to")}
          className={`inline-flex items-center gap-[6px] min-w-0 ${look.className}`}
        >
          {look.icon || <Icon className="w-[14px] h-[14px] shrink-0" />}
          <span dir="auto" className="truncate max-sm:sr-only">
            {assignee?.name ?? t("No one")}
          </span>
          {look.suffix}
        </span>
      )}
      {state && (
        <Switch
          className="shrink-0"
          checked={state === "active"}
          onCheckedChange={(isOn) =>
            isOn
              ? turnOn()
              : void updateConvExtra(conversation, {
                  default_agent_id: NO_DEFAULT_AGENT,
                })
          }
          aria-label={t("The AI agent answers in this chat")}
        />
      )}
    </div>
  );
}
