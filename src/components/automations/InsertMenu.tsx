import { Copy, Trash2 } from "lucide-react";
import AddMenu from "@/components/builder/AddMenu";
import { useTranslation } from "@/hooks/useTranslation";
import { useAccess } from "@/hooks/useAccess";
import { useIsMobile } from "@/hooks/useIsMobile";
import { STEP_GROUPS, STEP_TYPES, type StepType } from "./catalog";
import BottomSheet from "@/components/BottomSheet";

export function InsertMenu({
  anchor,
  onPick,
  onClose,
}: {
  anchor: DOMRect;
  onPick: (type: StepType) => void;
  onClose: () => void;
}) {
  const { translate: t } = useTranslation();
  // Which step types this organization can build with. Every StepType has a
  // row in the SURFACES table, so a new one must be classified before it
  // compiles.
  const { allows } = useAccess();

  const groups = STEP_GROUPS.map((group) => ({
    label: t(group),
    items: (Object.keys(STEP_TYPES) as StepType[])
      .filter(
        (type) => STEP_TYPES[type].group === group && allows(`step.${type}`),
      )
      .map((type) => {
        const { label, icon, tint } = STEP_TYPES[type];
        return { id: type, label: t(label), icon, tint };
      }),
  }))
    // An organization with no channel connected would otherwise get a bare
    // "MESSAGING" heading with nothing under it.
    .filter(({ items }) => items.length > 0);

  return (
    <AddMenu
      title={t("Add a step")}
      groups={groups}
      anchor={anchor}
      onPick={onPick}
      onClose={onClose}
    />
  );
}

export function StepMenu({
  anchor,
  onDuplicate,
  onDelete,
  onClose,
}: {
  anchor: DOMRect;
  onDuplicate: () => void;
  onDelete: () => void;
  onClose: () => void;
}) {
  const { translate: t } = useTranslation();
  const isMobile = useIsMobile();

  if (isMobile) {
    return (
      <BottomSheet title={t("Step options")} onClose={onClose}>
        <div className="flex flex-col gap-1 p-2 pb-4">
          <button
            type="button"
            className="flex items-center gap-3 rounded-xl px-3 py-[14px] text-start text-[15px] active:bg-muted"
            onClick={onDuplicate}
          >
            <Copy className="h-[18px] w-[18px]" />
            {t("Duplicate")}
          </button>
          <button
            type="button"
            className="flex items-center gap-3 rounded-xl px-3 py-[14px] text-start text-[15px] text-destructive active:bg-destructive/10"
            onClick={onDelete}
          >
            <Trash2 className="h-[18px] w-[18px]" />
            {t("Delete step")}
          </button>
        </div>
      </BottomSheet>
    );
  }

  return (
    <>
      <div className="fixed inset-0 z-[79]" onClick={onClose} />
      <div
        className="fixed z-[80] w-[190px] rounded-xl border border-border bg-popover p-[6px] shadow-lg"
        style={{
          top: Math.min(anchor.bottom + 6, window.innerHeight - 100),
          left: Math.max(
            12,
            Math.min(anchor.left - 160, window.innerWidth - 200),
          ),
        }}
      >
        <button
          type="button"
          className="flex w-full items-center gap-[10px] rounded-lg px-[9px] py-[7px] text-start text-[13.5px] hover:bg-muted"
          onClick={onDuplicate}
        >
          <Copy className="h-[15px] w-[15px]" />
          {t("Duplicate")}
        </button>
        <button
          type="button"
          className="flex w-full items-center gap-[10px] rounded-lg px-[9px] py-[7px] text-start text-[13.5px] text-destructive hover:bg-destructive/10"
          onClick={onDelete}
        >
          <Trash2 className="h-[15px] w-[15px]" />
          {t("Delete step")}
        </button>
      </div>
    </>
  );
}
