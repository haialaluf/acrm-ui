import { useTranslation } from "@/hooks/useTranslation";

/** The end of a filter sheet: undo what was chosen in it, or see the result. */
export default function SheetActions({
  canClear,
  onClear,
  doneLabel,
  onDone,
}: {
  canClear: boolean;
  onClear: () => void;
  doneLabel: string;
  onDone: () => void;
}) {
  const { translate: t } = useTranslation();
  return (
    <div className="flex items-center gap-[10px]">
      <button
        type="button"
        disabled={!canClear}
        onClick={onClear}
        className="h-[48px] shrink-0 rounded-[12px] px-[18px] text-[16px] text-primary active:bg-muted disabled:text-muted-foreground disabled:opacity-50"
      >
        {t("Clear")}
      </button>
      <button
        type="button"
        onClick={onDone}
        className="min-h-[48px] min-w-0 flex-1 rounded-[12px] bg-primary px-[10px] text-[16px] leading-tight font-semibold text-primary-foreground active:bg-primary/90"
      >
        {doneLabel}
      </button>
    </div>
  );
}
