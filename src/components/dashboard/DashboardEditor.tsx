import { useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Plus, Undo2 } from "lucide-react";
import AddMenu from "@/components/builder/AddMenu";
import LeaveGuard from "@/components/builder/LeaveGuard";
import MissingList from "@/components/builder/MissingList";
import HeaderButton from "@/components/HeaderButton";
import { Btn } from "@/components/leads/LeadBits";
import PageLoader from "@/components/PageLoader";
import SectionHeader from "@/components/SectionHeader";
import { useIsMobile } from "@/hooks/useIsMobile";
import { useTranslation } from "@/hooks/useTranslation";
import { useSaveDashboard } from "@/queries/useDashboard";
import type { DashboardBlock, LeadFlow } from "@/supabase/client";
import { DEFAULT_PERIOD } from "@/utils/dashboardPeriod";
import { fill } from "@/utils/fill";
import BlockCard, { pairedNumbers } from "./BlockCard";
import BlockPanel from "./BlockPanel";
import {
  blockTitle,
  MEASURES,
  measureOptions,
  newBlockId,
  VIEWS,
} from "./catalog";
import DashboardFrame from "./DashboardFrame";
import { addedBlock, READY_BLOCKS } from "./starter";
import { useDashboardBlocks } from "./useDashboardBlocks";

const MAX_BLOCKS = 40;

/** The blocks before a change. Changes in a row with the same `typing`, letter
 *  after letter, are one step. */
type Step = { blocks: DashboardBlock[]; typing?: string };

type Props = { days: number; onDaysChange: (days: number) => void };

export default function DashboardEditor(props: Props) {
  const { blocks, ready, flow } = useDashboardBlocks();
  if (!blocks) return <PageLoader />;
  return <Editor {...props} saved={blocks} ready={ready} flow={flow} />;
}

function Editor({
  saved,
  ready,
  flow,
  days,
  onDaysChange,
}: Props & {
  saved: DashboardBlock[];
  ready: DashboardBlock[];
  flow: LeadFlow | null;
}) {
  const { translate: t } = useTranslation();
  const navigate = useNavigate();
  const isMobile = useIsMobile();
  const save = useSaveDashboard();
  const [initial] = useState(saved);
  const [blocks, setBlocks] = useState(initial);
  const [history, setHistory] = useState<Step[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [menuAt, setMenuAt] = useState<DOMRect | null>(null);
  const draggedId = useRef<string | null>(null);
  const [overId, setOverId] = useState<string | null>(null);

  const paired = pairedNumbers(blocks);
  const isDirty = JSON.stringify(blocks) !== JSON.stringify(initial);
  const at = blocks.findIndex(({ id }) => id === selectedId);
  const selected = blocks[at];
  const search = days === DEFAULT_PERIOD ? {} : { days };
  const show = (id: string) => {
    setSelectedId(id);
    // A new block is on the page only after the next draw. On a phone the
    // settings cover the bottom of the page.
    requestAnimationFrame(() =>
      document.getElementById(`block-${id}`)?.scrollIntoView({
        block: isMobile ? "start" : "nearest",
        behavior: "smooth",
      }),
    );
  };
  const missing = blocks
    .filter(({ view, goal }) => view === "goal" && !goal)
    .map((block) => ({
      text: fill(t, "Set a goal for: {title}", {
        title: blockTitle(block, flow, t),
      }),
      onGo: () => show(block.id),
    }));

  const edit = (next: DashboardBlock[], typing?: string) => {
    if (!typing || history.at(-1)?.typing !== typing) {
      setHistory([...history, { blocks, typing }]);
    }
    setBlocks(next);
  };
  const update = (block: DashboardBlock) => {
    const typed = (["title", "goal"] as const).find(
      (key) => selected[key] !== block[key] && selected.view === block.view,
    );
    edit(
      blocks.map((one) => (one.id === block.id ? block : one)),
      typed && `${typed}:${block.id}`,
    );
  };
  const add = (block: DashboardBlock, index = blocks.length) => {
    edit([...blocks.slice(0, index), block, ...blocks.slice(index)]);
    show(block.id);
  };
  const move = (id: string, to: number) => {
    const block = blocks.find((one) => one.id === id);
    if (!block || blocks[to]?.id === id) return;
    const rest = blocks.filter((one) => one !== block);
    edit([...rest.slice(0, to), block, ...rest.slice(to)]);
  };
  const undo = () => {
    setBlocks(history[history.length - 1].blocks);
    setHistory(history.slice(0, -1));
  };
  const leave = () =>
    void navigate({ to: "/dashboard", search, ignoreBlocker: true });

  const offered = new Set(
    measureOptions(flow, t).flatMap(({ options }) =>
      options.map(({ key }) => key),
    ),
  );
  const hasProducts = flow?.fields.some((f) => f.type === "products");
  const readyGroups = READY_BLOCKS.map(({ group, blocks: drafts }) => ({
    label: t(group),
    items: drafts
      .map((draft, i) => ({ draft, id: `${group}:${i}` }))
      .filter(
        ({ draft }) =>
          offered.has(draft.measure) && (draft.by !== "product" || hasProducts),
      )
      .map(({ draft, id }) => ({
        id,
        label: blockTitle({ ...draft, id }, flow, t),
        hint: t(VIEWS[draft.view].label),
        icon: MEASURES[draft.measure].icon,
      })),
  })).filter(({ items }) => items.length > 0);

  const pick = (id: string) => {
    const [group, i] = id.split(":");
    const { blocks: drafts } = READY_BLOCKS.find((g) => g.group === group)!;
    setMenuAt(null);
    add(addedBlock(drafts[Number(i)]));
  };

  return (
    <div className="flex h-full min-h-0">
      <div className="flex min-w-0 flex-1 flex-col">
        <SectionHeader
          title={t("Edit dashboard")}
          onBack={() => void navigate({ to: "/dashboard", search })}
          action={
            <>
              <Btn
                className="w-[36px] !px-0"
                title={t("Undo")}
                aria-label={t("Undo")}
                disabled={!history.length}
                onClick={undo}
              >
                <Undo2 className="h-[16px] w-[16px]" />
              </Btn>
              <HeaderButton
                label={isDirty ? t("Save") : t("Saved")}
                invalid={!isDirty}
                disabled={missing.length > 0}
                loading={save.isPending}
                onClick={() => save.mutate(blocks, { onSuccess: leave })}
              />
            </>
          }
        />
        <MissingList
          className="border-b border-border px-[20px] py-[10px]"
          items={
            save.error
              ? [
                  ...missing,
                  { text: t("The dashboard was not saved. Try again.") },
                ]
              : missing
          }
        />
        <div
          className={`grow min-h-0 overflow-y-auto [scrollbar-gutter:stable] ${
            selected ? "max-md:pb-[50dvh]" : ""
          }`}
        >
          <DashboardFrame days={days} onDaysChange={onDaysChange}>
            {blocks.map((block, i) => (
              <BlockCard
                key={block.id}
                block={block}
                flow={flow}
                days={days}
                isPaired={paired.has(block.id)}
                editing={{
                  isSelected: block.id === selectedId,
                  isDropTarget: block.id === overId,
                  onSelect: () => show(block.id),
                  onDragStart: (e) => {
                    draggedId.current = block.id;
                    e.dataTransfer.effectAllowed = "move";
                  },
                  onDragOver: (e) => {
                    if (!draggedId.current) return;
                    e.preventDefault();
                    setOverId(block.id === draggedId.current ? null : block.id);
                  },
                  onDrop: (e) => {
                    e.preventDefault();
                    if (draggedId.current) move(draggedId.current, i);
                  },
                  onDragEnd: () => {
                    draggedId.current = null;
                    setOverId(null);
                  },
                }}
              />
            ))}
            {blocks.length < MAX_BLOCKS && (
              <button
                type="button"
                aria-haspopup="menu"
                onClick={(e) =>
                  setMenuAt(e.currentTarget.getBoundingClientRect())
                }
                className="col-span-2 @xl:col-span-1 min-h-[112px] flex items-center justify-center gap-[8px] rounded-[16px] border-2 border-dashed border-input text-[14px] text-primary hover:bg-accent"
              >
                <Plus className="h-[17px] w-[17px]" />
                {t("Add block")}
              </button>
            )}
            {!blocks.length && (
              <button
                type="button"
                onClick={() => edit(ready)}
                className="col-span-2 @xl:col-span-1 min-h-[112px] rounded-[16px] border border-border text-[14px] text-primary hover:bg-accent"
              >
                {t("Start from the ready-made dashboard")}
              </button>
            )}
          </DashboardFrame>
        </div>
      </div>

      <BlockPanel
        block={selected}
        flow={flow}
        onChange={update}
        onMove={{
          back: at > 0 ? () => move(selected.id, at - 1) : undefined,
          forward:
            at < blocks.length - 1
              ? () => move(selected.id, at + 1)
              : undefined,
        }}
        onDuplicate={() => add({ ...selected, id: newBlockId() }, at + 1)}
        onRemove={() => {
          edit(blocks.filter((one) => one !== selected));
          setSelectedId(null);
        }}
        onClose={() => setSelectedId(null)}
      />

      {menuAt && (
        <AddMenu
          title={t("Add block")}
          groups={readyGroups}
          anchor={menuAt}
          onPick={pick}
          onClose={() => setMenuAt(null)}
        />
      )}

      <LeaveGuard
        isDirty={isDirty}
        body={t("Your changes to the dashboard were not saved.")}
      />
    </div>
  );
}
