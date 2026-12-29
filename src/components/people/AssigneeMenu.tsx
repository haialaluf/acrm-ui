import { type ReactNode, useState } from "react";
import { Dropdown, type MenuProps } from "antd";
import { Bot, Check, User, UserRound } from "lucide-react";
import ConfirmModal from "@/components/ConfirmModal";
import { useAssignees } from "@/hooks/useAssignees";
import { useTranslation } from "@/hooks/useTranslation";
import { fill } from "@/utils/fill";

const DEFAULT_KEY = "default";

/** Opens the list of who contacts can be assigned to. */
export default function AssigneeMenu({
  value,
  onPick,
  disabled,
  children,
}: {
  /** The contact's `assigned_to`. Left out when several contacts are chosen. */
  value?: string | null;
  onPick: (assignedTo: string | null) => void;
  disabled?: boolean;
  children: ReactNode;
}) {
  const { translate: t } = useTranslation();
  const { team, aiAgents, fallback, assigneeOf, isAdmin, isLoaded, me } =
    useAssignees();
  /** Whom a member is about to hand their contact over to. */
  const [handingTo, setHandingTo] = useState<string | null>(null);

  const item = (
    key: string,
    icon: ReactNode,
    label: string,
    note?: string,
  ) => ({
    key,
    icon,
    label: (
      <span className="flex items-baseline gap-[6px] max-w-[260px]">
        <span dir="auto" className="truncate">
          {label}
        </span>
        {note && (
          <span className="shrink-0 text-[12px] text-muted-foreground">
            {note}
          </span>
        )}
      </span>
    ),
    extra: key === (value === null ? DEFAULT_KEY : value) && (
      <Check className="w-[15px] h-[15px]" />
    ),
  });

  const items: MenuProps["items"] = [
    item(
      DEFAULT_KEY,
      <UserRound className="w-[14px] h-[14px]" />,
      t("Default"),
      `(${fallback?.name ?? t("No one")})`,
    ),
    {
      type: "group",
      label: t("Team"),
      children: team.map((a) =>
        item(
          a.id,
          <User className="w-[14px] h-[14px]" />,
          a.name,
          a.id === me?.id ? t("(you)") : undefined,
        ),
      ),
    },
    ...(aiAgents.length
      ? [
          {
            type: "group" as const,
            label: t("AI agents"),
            children: aiAgents.map((a) =>
              item(a.id, <Bot className="w-[14px] h-[14px]" />, a.name),
            ),
          },
        ]
      : []),
  ];

  function pick(key: string) {
    const assignedTo = key === DEFAULT_KEY ? null : key;
    if (assignedTo === value) return;
    if (!isAdmin && assigneeOf(assignedTo)?.id !== me?.id) setHandingTo(key);
    else onPick(assignedTo);
  }

  const nextName =
    assigneeOf(handingTo === DEFAULT_KEY ? null : handingTo)?.name ??
    t("No one");

  return (
    // The menu is a portal, but its clicks still bubble here through React.
    <div className="flex min-w-0" onClick={(e) => e.stopPropagation()}>
      <Dropdown
        trigger={["click"]}
        disabled={disabled || !isLoaded}
        menu={{
          items,
          onClick: ({ key }) => pick(key),
          className: "max-h-[min(420px,60vh)] overflow-y-auto",
        }}
      >
        {children}
      </Dropdown>
      {handingTo !== null && (
        <ConfirmModal
          open
          danger={false}
          title={fill(t, "Assign to {name}?", { name: nextName })}
          body={t(
            "You will no longer see them or their chats. Only an admin can assign them back to you.",
          )}
          confirmLabel={t("Assign")}
          onConfirm={() => {
            setHandingTo(null);
            onPick(handingTo === DEFAULT_KEY ? null : handingTo);
          }}
          onCancel={() => setHandingTo(null)}
        />
      )}
    </div>
  );
}
