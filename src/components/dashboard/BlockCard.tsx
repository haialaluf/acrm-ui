import type { DragEventHandler } from "react";
import { Card, CardHead } from "@/components/Card";
import { useTranslation } from "@/hooks/useTranslation";
import type { DashboardBlock, LeadFlow } from "@/supabase/client";
import BlockBody from "./BlockBody";
import { blockTitle, MEASURES } from "./catalog";

const WIDTHS: Record<DashboardBlock["size"], string> = {
  1: "",
  2: "@xl:col-span-2",
  4: "@xl:col-span-2 @3xl:col-span-4",
};

export type BlockEditing = {
  isSelected: boolean;
  isDropTarget: boolean;
  onSelect: () => void;
  onDragStart: DragEventHandler;
  onDragOver: DragEventHandler;
  onDrop: DragEventHandler;
  onDragEnd: DragEventHandler;
};

export default function BlockCard({
  block,
  flow,
  days,
  editing,
}: {
  block: DashboardBlock;
  flow: LeadFlow | null;
  days: number;
  editing?: BlockEditing;
}) {
  const { translate: t } = useTranslation();
  const title = blockTitle(block, flow, t);
  const isRate = block.view !== "number" && block.measure === "conversion";

  const card = (
    <Card
      className={`h-full flex flex-col ${
        editing?.isSelected ? "!border-primary ring-1 ring-primary" : ""
      }`}
    >
      <CardHead
        title={title}
        note={isRate ? t("Out of the leads that came in") : undefined}
      />
      <BlockBody block={block} flow={flow} days={days} />
    </Card>
  );
  const place = `min-w-0 ${WIDTHS[block.size] ?? ""}`;
  if (!editing) return <div className={place}>{card}</div>;

  const { isSelected, isDropTarget, onSelect, ...drag } = editing;
  return (
    <div
      {...drag}
      id={`block-${block.id}`}
      draggable
      onClick={onSelect}
      className={`group relative cursor-grab rounded-[16px] ${place} ${
        isDropTarget ? "outline-2 outline-dashed outline-primary" : ""
      }`}
    >
      <div inert className="h-full">
        {card}
      </div>
      {/* For the keyboard only: Firefox does not drag from a button. */}
      <button
        type="button"
        aria-pressed={isSelected}
        aria-label={`${t("Edit")}: ${title || t(MEASURES[block.measure]?.label)}`}
        className="pointer-events-none absolute inset-0 rounded-[16px] group-hover:bg-primary/5"
      />
    </div>
  );
}
