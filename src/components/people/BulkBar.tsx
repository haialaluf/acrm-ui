import { useContext, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Dropdown, Popover } from "antd";
import dayjs from "dayjs";
import {
  Archive,
  ArrowLeftRight,
  Clock,
  Megaphone,
  Tag,
  Trash2,
  User,
  X,
} from "lucide-react";
import StarredHeadphones from "@/components/agentCalls/StarredHeadphones";
import ConfirmModal from "@/components/ConfirmModal";
import ContactTagSelect from "@/components/ContactTagSelect";
import HideIfNotPermitted from "@/components/HideIfNotPermitted";
import { Btn, IconBtn, StagePill } from "@/components/leads/LeadBits";
import { PostponeMenu } from "@/components/leads/NextCard";
import OutcomeForm, {
  type OutcomeSubmit,
} from "@/components/leads/OutcomeForm";
import Spinner from "@/components/Spinner";
import { TickContext } from "@/contexts/useTick";
import { useAssignees } from "@/hooks/useAssignees";
import { useScrollEdgeFade } from "@/hooks/useScrollEdgeFade";
import { useTranslation } from "@/hooks/useTranslation";
import { useVoiceAgent } from "@/queries/useAgentCalls";
import { useAutomations } from "@/queries/useAutomations";
import {
  useAddContactTags,
  useArchiveContacts,
  useAssignContacts,
  useDeleteContacts,
  useRestoreContacts,
  useRestoreContactTags,
} from "@/queries/useContacts";
import {
  useBulkUpdateLeads,
  useRestoreLeads,
  type BulkUpdateInput,
} from "@/queries/useLeads";
import type { LeadFlow, LeadNext } from "@/supabase/client";
import { callableAddresses } from "@/utils/agentCalls";
import { fill } from "@/utils/fill";
import { isOpenPhase, newPipeline, stageOf } from "@/utils/leads";
import { fieldValue, type Person } from "@/utils/people";
import AssigneeMenu from "./AssigneeMenu";

const BTN = "h-[32px] shrink-0";

/** Live automations that start for people who are given one of these tags. */
function useTagAutomations(tags: string[]) {
  const { data = [] } = useAutomations();
  if (!tags.length) return [];
  return data.filter(
    ({ status, trigger }) =>
      status === "live" &&
      trigger.kind === "event" &&
      trigger.event === "tag_added" &&
      (!trigger.tags?.length || trigger.tags.some((tag) => tags.includes(tag))),
  );
}

function TagMenu({
  onAdd,
  isDisabled,
}: {
  onAdd: (tags: string[]) => void;
  isDisabled: boolean;
}) {
  const { translate: t } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);
  const [tags, setTags] = useState<string[]>([]);
  const automations = useTagAutomations(tags);

  return (
    <Popover
      trigger="click"
      placement="bottom"
      color="var(--popover)"
      open={isOpen}
      onOpenChange={setIsOpen}
      content={
        <div className="w-[min(320px,calc(100vw-56px))] flex flex-col gap-[10px]">
          {automations.length > 0 && (
            <div className="text-[13px] text-warning-strong">
              {t("Adding this tag also starts an automation for them:")}{" "}
              {automations.map((a) => a.name).join(", ")}
            </div>
          )}
          {/* Beside the field: the open list of tags covers what is below. */}
          <div className="flex items-end gap-[10px]">
            <div className="grow min-w-0">
              <ContactTagSelect value={tags} onChange={setTags} />
            </div>
            <Btn
              kind="primary"
              className={BTN}
              disabled={!tags.length}
              onClick={() => {
                setIsOpen(false);
                setTags([]);
                onAdd(tags);
              }}
            >
              {t("Add")}
            </Btn>
          </div>
        </div>
      }
    >
      <Btn className={BTN} disabled={isDisabled}>
        <Tag className="w-[14px] h-[14px]" />
        {t("Add tag")}
      </Btn>
    </Popover>
  );
}

/**
 * What can be done with everyone who is ticked. Takes the place of the filters
 * while anyone is.
 */
export default function BulkBar({
  chosen,
  hiddenCount,
  flow,
  isTherapy,
  onSelectAll,
  onClear,
  onRemoved,
  notify,
}: {
  chosen: Person[];
  /** How many of them the current search and tab do not show. */
  hiddenCount: number;
  flow: LeadFlow | null;
  isTherapy: boolean;
  onSelectAll?: () => void;
  onClear: () => void;
  /** These people were deleted or archived. */
  onRemoved: (ids: string[]) => void;
  notify: (message: string, undo?: () => Promise<unknown>) => void;
}) {
  const { translate: t } = useTranslation();
  const now = useContext(TickContext);
  const navigate = useNavigate();
  const fade = useScrollEdgeFade<HTMLDivElement>();
  const updateLeads = useBulkUpdateLeads();
  const restoreLeads = useRestoreLeads();
  const addTags = useAddContactTags();
  const restoreTags = useRestoreContactTags();
  const deletePeople = useDeleteContacts();
  const assignPeople = useAssignContacts();
  const { assigneeOf } = useAssignees();
  const archivePeople = useArchiveContacts();
  const restorePeople = useRestoreContacts();
  const voiceAgent = useVoiceAgent();
  const [askingFor, setAskingFor] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const ids = chosen.map((p) => p.id);
  const isBusy =
    updateLeads.isPending ||
    addTags.isPending ||
    assignPeople.isPending ||
    archivePeople.isPending ||
    deletePeople.isPending;

  const people = (one: string, many: string, n: number) =>
    n === 1 ? t(one) : fill(t, many, { n });

  async function run(change: () => Promise<unknown>) {
    setError(null);
    try {
      await change();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }

  const update = (
    input: BulkUpdateInput,
    describe: (n: number) => string,
    leftOut = 0,
  ) =>
    run(async () => {
      const { changes, skipped, failed } = await updateLeads.mutateAsync(input);
      const skippedCount = leftOut + skipped.length;
      const parts = [describe(changes.length)];
      if (skippedCount) {
        parts.push(
          people(
            "One person is not in the process and was left out",
            "{n} are not in the process and were left out",
            skippedCount,
          ),
        );
      }
      if (failed) {
        parts.push(
          fill(t, "{n} were not saved. Try them again.", { n: failed }),
        );
      }
      setAskingFor(null);
      onClear();
      notify(
        parts.join(" · "),
        changes.length ? () => restoreLeads.mutateAsync(changes) : undefined,
      );
    });

  const stage = stageOf(flow, askingFor);
  const moving = chosen.filter((p) => p.tab !== askingFor);

  const lacksNext = (p: Person) => {
    const next = p.lead?.pipeline.next;
    return !next || !dayjs(next.at).isAfter(now);
  };

  function move(stageId: string) {
    const to = stageOf(flow, stageId)!;
    const movers = chosen.filter((p) => p.tab !== stageId);
    if (!movers.length) {
      setError(
        fill(t, "Everyone chosen is already in {stage}", { stage: to.name }),
      );
      return;
    }
    const isComplete =
      to.requires.every((id) =>
        movers.every((p) => fieldValue(p, id).trim()),
      ) &&
      (!isOpenPhase(to.phase) || !movers.some(lacksNext));
    if (isComplete) return void saveMove(stageId, movers);
    setError(null);
    setAskingFor(stageId);
  }

  const saveMove = (
    stageId: string,
    movers: Person[],
    { fields, next }: Partial<OutcomeSubmit> = {},
  ) =>
    update(
      { contactIds: movers.map((p) => p.id), toStage: stageId, fields, next },
      (n) =>
        `${people("One person moved to", "{n} people moved to", n)} ${stageOf(flow, stageId)!.name}`,
    );

  function setNext(next: LeadNext) {
    const working = chosen.filter((p) => p.lead && isOpenPhase(p.stage?.phase));
    if (!working.length) {
      setError(t("A next step fits only people who are still in the process"));
      return;
    }
    void update(
      {
        contactIds: working.map((p) => p.id),
        next: { ...next, type: "followup" },
      },
      (n) =>
        people(
          "A next step was set for one person",
          "A next step was set for {n} people",
          n,
        ),
      chosen.length - working.length,
    );
  }

  const tag = (tags: string[]) =>
    run(async () => {
      const before = await addTags.mutateAsync({ ids, tags });
      if (!before.length) return setError(t("They all have this tag already"));
      onClear();
      notify(
        `${people("The tag was added to one person", "The tag was added to {n} people", before.length)}: ${tags.join(", ")}`,
        () => restoreTags.mutateAsync(before),
      );
    });

  const assign = (assignedTo: string | null) =>
    run(async () => {
      const before = chosen.flatMap(({ contact: { id, assigned_to } }) =>
        assigned_to === assignedTo ? [] : { id, assigned_to },
      );
      if (!before.length) {
        return setError(t("They are all assigned this way already"));
      }
      const { hasLost } = await assignPeople.mutateAsync(
        before.map(({ id }) => ({ id, assigned_to: assignedTo })),
      );
      if (hasLost) onRemoved(before.map(({ id }) => id));
      onClear();
      notify(
        `${people("One person was updated", "{n} people were updated", before.length)} · ${t("Assigned to")}: ${assigneeOf(assignedTo)?.name ?? t("No one")}`,
        // Whoever handed them over can no longer take them back.
        hasLost ? undefined : () => assignPeople.mutateAsync(before),
      );
    });

  function broadcast() {
    if (chosen.every((p) => p.contact.status === "removed")) {
      setError(t("Everyone chosen asked not to be messaged"));
      return;
    }
    void navigate({
      to: "/conversations/bulk-send",
      state: { contactIds: ids },
      hash: (prev) => prev!,
    });
  }

  function callWithAgent() {
    if (!chosen.some((p) => callableAddresses(p.contact).length)) {
      setError(t("Nobody chosen has a phone number"));
      return;
    }
    void navigate({ to: "/contacts/call", state: { contactIds: ids } });
  }

  const archive = () =>
    run(async () => {
      await archivePeople.mutateAsync(ids);
      onRemoved(ids);
      onClear();
      notify(
        people(
          "One was moved to the archive",
          "{n} were moved to the archive",
          ids.length,
        ),
        () => restorePeople.mutateAsync(ids),
      );
    });

  const remove = () =>
    run(async () => {
      await deletePeople.mutateAsync(ids);
      setIsDeleting(false);
      onRemoved(ids);
      onClear();
      notify(
        people("One person was deleted", "{n} people were deleted", ids.length),
      );
    });

  const isDisabled = isBusy || !chosen.length;
  const missingFields =
    stage?.requires.filter((id) =>
      moving.some((p) => !fieldValue(p, id).trim()),
    ) ?? [];
  const someHaveIt =
    moving.some((p) => missingFields.some((id) => fieldValue(p, id).trim())) ||
    (isOpenPhase(stage?.phase) && !moving.every(lacksNext));

  return (
    <div className="shrink-0 mx-[20px]">
      <div className="flex items-center gap-[8px] min-h-[52px]">
        <IconBtn
          onClick={onClear}
          title={t("Clear selection")}
          aria-label={t("Clear selection")}
          className="-ms-[8px]"
        >
          <X className="w-[18px] h-[18px]" />
        </IconBtn>
        <span className="shrink-0 text-[14px]" role="status">
          <b className="font-semibold">
            {people("One chosen", "{n} chosen", chosen.length)}
          </b>
          {hiddenCount > 0 && (
            <span className="text-muted-foreground">
              {" "}
              {people(
                "(one is not shown here)",
                "({n} are not shown here)",
                hiddenCount,
              )}
            </span>
          )}
        </span>
        <div
          {...fade}
          className="flex items-center gap-[8px] min-w-0 grow overflow-x-auto scrollbar-hide"
        >
          {onSelectAll && (
            <Btn className={BTN} onClick={onSelectAll}>
              {t("Select all")}
            </Btn>
          )}
          {flow && (
            <>
              <Dropdown
                trigger={["click"]}
                disabled={isDisabled}
                menu={{
                  items: flow.stages.map((s) => ({
                    key: s.id,
                    label: <StagePill stage={s} size="md" />,
                  })),
                  onClick: ({ key }) => move(key),
                }}
              >
                <Btn className={BTN} disabled={isDisabled}>
                  <ArrowLeftRight className="w-[14px] h-[14px]" />
                  {t("Change stage")}
                </Btn>
              </Dropdown>
              <PostponeMenu next={null} onPick={setNext}>
                <Btn className={BTN} disabled={isDisabled}>
                  <Clock className="w-[14px] h-[14px]" />
                  {t("Next step")}
                </Btn>
              </PostponeMenu>
            </>
          )}
          <AssigneeMenu
            disabled={isDisabled}
            onPick={(assignedTo) => void assign(assignedTo)}
          >
            <Btn className={BTN} disabled={isDisabled}>
              <User className="w-[14px] h-[14px]" />
              {t("Assign")}
            </Btn>
          </AssigneeMenu>
          <TagMenu onAdd={(tags) => void tag(tags)} isDisabled={isDisabled} />
          <HideIfNotPermitted surface="broadcasts.create">
            <Btn className={BTN} disabled={isDisabled} onClick={broadcast}>
              <Megaphone className="w-[14px] h-[14px]" />
              {t("Send a broadcast")}
            </Btn>
          </HideIfNotPermitted>
          {voiceAgent && (
            <Btn
              kind="tonal"
              className={`${BTN} border border-primary`}
              disabled={isDisabled}
              onClick={callWithAgent}
            >
              <StarredHeadphones className="w-[21px] h-[16px]" />
              {fill(t, "Call with {name}", { name: voiceAgent.name })}
            </Btn>
          )}
          {isTherapy ? (
            <Btn
              className={BTN}
              disabled={isDisabled}
              onClick={() => void archive()}
            >
              <Archive className="w-[14px] h-[14px]" />
              {t("Archive")}
            </Btn>
          ) : (
            <Btn
              className={`${BTN} text-destructive`}
              disabled={isDisabled}
              onClick={() => {
                setError(null);
                setIsDeleting(true);
              }}
            >
              <Trash2 className="w-[14px] h-[14px]" />
              {t("Delete")}
            </Btn>
          )}
          {isBusy && <Spinner size={18} />}
        </div>
      </div>

      {error && !askingFor && !isDeleting && (
        <div className="pb-[10px] text-[13px] text-destructive">{error}</div>
      )}

      {flow && stage && moving.length > 0 && (
        <div className="max-w-[560px] max-h-[55vh] overflow-y-auto pb-[12px]">
          <OutcomeForm
            key={stage.id}
            // Asks only for what someone is missing.
            flow={{
              ...flow,
              stages: flow.stages.map((s) =>
                s === stage ? { ...s, requires: missingFields } : s,
              ),
            }}
            lead={{ pipeline: newPipeline(now) }}
            intent={{ toStage: stage.id }}
            isBulk
            hint={
              someHaveIt
                ? t(
                    "People who already have an upcoming step or these details keep their own.",
                  )
                : undefined
            }
            saving={isBusy}
            error={error}
            onCancel={() => setAskingFor(null)}
            onSwitch={() => {}}
            onSave={(submit) => void saveMove(stage.id, moving, submit)}
          />
        </div>
      )}

      <ConfirmModal
        open={isDeleting}
        title={people(
          "Delete one person?",
          "Delete {n} people?",
          chosen.length,
        )}
        body={
          <>
            {t(
              "Their notes and history are deleted too. This cannot be undone.",
            )}
            {error && (
              <div className="mt-[8px] text-[13px] text-destructive">
                {error}
              </div>
            )}
          </>
        }
        confirmLabel={t("Delete")}
        loading={deletePeople.isPending}
        onConfirm={() => void remove()}
        onCancel={() => setIsDeleting(false)}
      />
    </div>
  );
}
