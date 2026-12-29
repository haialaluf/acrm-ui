import { useState, type DragEvent, type ReactNode } from "react";
import { X } from "lucide-react";
import { useTranslation } from "@/hooks/useTranslation";
import type { PipelineLead } from "@/queries/useLeads";
import type { LeadFlow, LeadStage } from "@/supabase/client";
import { isOpenPhase, stageToneStyle } from "@/utils/leads";
import { AttemptDots, maxAttemptsOf, NextLine } from "./LeadBits";
import {
  LeadAvatar,
  leadName,
  ListHeader,
  useQueueCount,
  type LeadsView,
} from "./LeadList";

const DRAG_TYPE = "application/x-lead";

/** One stage of a board. People can be dropped on it when `onDropCard` is
 *  given. */
export function BoardColumn({
  stage,
  name,
  count,
  onDropCard,
  onOpen,
  onClose,
  isOpen = true,
  children,
}: {
  stage: LeadStage | null;
  name: string;
  count: number;
  onDropCard?: (id: string) => void;
  /** Closed columns are a narrow strip that opens on a click. */
  onOpen?: () => void;
  onClose?: () => void;
  isOpen?: boolean;
  children?: ReactNode;
}) {
  const { translate: t } = useTranslation();
  const [isOver, setIsOver] = useState(false);
  const dropTarget = onDropCard && {
    onDragOver: (e: DragEvent) => {
      e.preventDefault();
      setIsOver(true);
    },
    onDragLeave: (e: DragEvent) => {
      if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
        setIsOver(false);
      }
    },
    onDrop: (e: DragEvent) => {
      e.preventDefault();
      setIsOver(false);
      const id = e.dataTransfer.getData(DRAG_TYPE);
      if (id) onDropCard(id);
    },
  };
  const look = {
    ...dropTarget,
    style: stageToneStyle(stage ?? undefined),
  };
  const tone = `stage-tone flex flex-col rounded-2xl shrink-0 snap-start transition-colors ${
    isOver
      ? "bg-[var(--stage-bg)] solid:ring-2 solid:ring-(--stage-dot)"
      : "bg-muted solid:bg-(--stage-bg)"
  }`;
  const dot = (
    <span className="shrink-0 w-[8px] h-[8px] rounded-full bg-[var(--stage-dot)] solid:hidden" />
  );

  if (!isOpen) {
    return (
      <button
        type="button"
        {...look}
        aria-expanded={false}
        aria-label={`${name}: ${count}`}
        onClick={onOpen}
        className={`${tone} items-center gap-[10px] w-[52px] py-[14px] hover:bg-accent solid:bg-(--stage-dot) solid:text-(--stage-on)`}
      >
        {dot}
        <span className="text-[14px] text-muted-foreground solid:font-semibold solid:text-inherit">
          {count}
        </span>
        <span className="min-h-0 truncate [writing-mode:vertical-rl] text-[14px] font-semibold">
          {name}
        </span>
      </button>
    );
  }

  return (
    <section
      {...look}
      aria-label={name}
      className={`${tone} w-[82vw] max-w-[300px] md:w-[272px]`}
    >
      <div className="flex items-center gap-[8px] px-[14px] pt-[12px] pb-[8px] solid:mb-[8px] solid:rounded-t-2xl solid:pb-[12px] solid:bg-(--stage-dot) solid:text-(--stage-on)">
        {dot}
        <span className="text-[14px] font-semibold truncate">{name}</span>
        <span className="text-[12px] text-muted-foreground solid:text-[14px] solid:font-semibold solid:text-inherit">
          {count}
        </span>
        {onClose && (
          <button
            type="button"
            title={t("Collapse")}
            aria-label={`${t("Collapse")}: ${name}`}
            onClick={onClose}
            className="ms-auto -me-[6px] -my-[4px] p-[5px] rounded-full text-muted-foreground hover:bg-background solid:text-inherit solid:hover:bg-current/20"
          >
            <X className="w-[15px] h-[15px]" />
          </button>
        )}
      </div>
      {children}
    </section>
  );
}

export function BoardCard({
  id,
  avatar,
  name,
  mark,
  next,
  detail,
  isActive,
  onOpen,
}: {
  id: string;
  avatar: ReactNode;
  name: string;
  mark?: ReactNode;
  next: ReactNode;
  detail?: ReactNode;
  /** Open beside the board. */
  isActive?: boolean;
  onOpen: () => void;
}) {
  return (
    <div
      draggable
      onDragStart={(e) => e.dataTransfer.setData(DRAG_TYPE, id)}
      onClick={onOpen}
      className={`h-full rounded-xl p-[10px] cursor-pointer bg-background border hover:shadow-md transition-shadow ${
        isActive
          ? "border-primary ring-1 ring-primary solid:ring-2"
          : "border-border solid:border-(--stage-line)"
      } solid:border-s-[6px] solid:border-s-(--stage-dot)`}
    >
      <div className="flex items-center gap-[8px]">
        {avatar}
        <button
          type="button"
          className="text-start text-[14px] grow min-w-0 solid:font-semibold"
        >
          <span dir="auto" className="block w-fit max-w-full truncate">
            {name}
          </span>
        </button>
        {mark}
      </div>
      <div className="text-[12px] mt-[6px] truncate text-muted-foreground">
        {next}
      </div>
      {detail && (
        <div className="text-[12px] mt-[2px] truncate text-muted-foreground">
          {detail}
        </div>
      )}
    </div>
  );
}

export default function LeadBoard({
  flow,
  leads,
  onView,
  onOpen,
  onDropMove,
  canSetup,
}: {
  flow: LeadFlow;
  leads: PipelineLead[];
  onView: (view: LeadsView) => void;
  onOpen: (id: string) => void;
  onDropMove: (id: string, stageId: string) => void;
  canSetup: boolean;
}) {
  const { translate: t } = useTranslation();
  const [over, setOver] = useState<string | null>(null);
  const queueCount = useQueueCount(leads);
  const columns = flow.stages.filter((s) => isOpenPhase(s.phase));
  const ends = flow.stages.filter((s) => !isOpenPhase(s.phase));
  const inStage = (stage: LeadStage) =>
    leads.filter((l) => l.pipeline.stage === stage.id);

  const dropTarget = (stageId: string) => ({
    onDragOver: (e: DragEvent) => {
      e.preventDefault();
      setOver(stageId);
    },
    onDragLeave: () => setOver(null),
    onDrop: (e: DragEvent) => {
      e.preventDefault();
      setOver(null);
      const id = e.dataTransfer.getData(DRAG_TYPE);
      if (id) onDropMove(id, stageId);
    },
  });

  return (
    <div className="h-full flex flex-col bg-sidebar">
      <div className="max-w-[520px]">
        <ListHeader
          view="board"
          onView={onView}
          queueCount={queueCount}
          canSetup={canSetup}
        />
      </div>
      <div className="grow flex gap-[12px] px-[16px] pb-[16px] overflow-x-auto snap-x snap-mandatory md:snap-none">
        {columns.map((stage) => {
          const items = inStage(stage);
          return (
            <BoardColumn
              key={stage.id}
              stage={stage}
              name={stage.name}
              count={items.length}
              onDropCard={(id) => onDropMove(id, stage.id)}
            >
              <div className="grow overflow-y-auto px-[8px] pb-[8px] flex flex-col gap-[6px]">
                {items.map((lead) => (
                  <div key={lead.leadgen_id}>
                    <BoardCard
                      id={lead.leadgen_id}
                      avatar={<LeadAvatar lead={lead} size={26} />}
                      name={leadName(lead)}
                      mark={
                        <AttemptDots
                          n={lead.pipeline.attempts}
                          max={maxAttemptsOf(flow)}
                        />
                      }
                      next={
                        <NextLine
                          pipeline={lead.pipeline}
                          createdTime={lead.created_time}
                        />
                      }
                      onOpen={() => onOpen(lead.leadgen_id)}
                    />
                  </div>
                ))}
              </div>
            </BoardColumn>
          );
        })}

        <div className="flex flex-col gap-[12px] shrink-0 w-[82vw] max-w-[300px] md:w-[200px] snap-start">
          {ends.map((stage) => {
            const items = inStage(stage);
            return (
              <div
                key={stage.id}
                {...dropTarget(stage.id)}
                style={stageToneStyle(stage)}
                className={`stage-tone flex-1 rounded-2xl p-[14px] flex flex-col gap-[6px] border-2 border-dashed ${
                  over === stage.id
                    ? "border-[var(--stage-dot)] bg-[var(--stage-bg)]"
                    : "border-border"
                }`}
              >
                <div className="flex items-center gap-[8px]">
                  <span className="w-[8px] h-[8px] rounded-full bg-[var(--stage-dot)]" />
                  <span className="text-[14px] font-semibold">
                    {stage.name}
                  </span>
                  <span className="text-[12px] text-muted-foreground">
                    {items.length}
                  </span>
                </div>
                <div className="text-[12px] text-muted-foreground">
                  {t("Drag here to close")}
                </div>
                {items.slice(0, 4).map((lead) => (
                  <button
                    key={lead.leadgen_id}
                    type="button"
                    onClick={() => onOpen(lead.leadgen_id)}
                    className="text-start text-[13px] truncate hover:underline"
                  >
                    {leadName(lead)}
                  </button>
                ))}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
