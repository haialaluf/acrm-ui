import { useId } from "react";
import { ArrowDown, ArrowUp, Copy, Trash2 } from "lucide-react";
import { ChoiceTiles } from "@/components/builder/ChoiceCard";
import EditPanel from "@/components/builder/EditPanel";
import {
  Field,
  inputClass,
  Segmented,
  Select,
} from "@/components/builder/Fields";
import { Btn } from "@/components/leads/LeadBits";
import Switch from "@/components/Switch";
import { useIsMobile } from "@/hooks/useIsMobile";
import { useTranslation } from "@/hooks/useTranslation";
import { CURRENCY_SYMBOLS, useWorkspace } from "@/hooks/useWorkspace";
import { useFormQuestions } from "@/queries/useDashboard";
import type { DashboardBlock, LeadFlow } from "@/supabase/client";
import { fieldOf } from "@/utils/leads";
import {
  blockTitle,
  byOptions,
  canIncludeImported,
  fitBlock,
  fromMeasureKey,
  MEASURES,
  measureKey,
  measureOptions,
  VIEWS,
  viewsOf,
} from "./catalog";

/** A chosen value that is no longer offered stays in the list, so opening a
 *  block never changes it. */
const isOffered = (
  groups: { options: { key: string }[] }[],
  value: string | undefined,
) => groups.some(({ options }) => options.some(({ key }) => key === value));

export default function BlockPanel({
  block,
  flow,
  onChange,
  onMove,
  onDuplicate,
  onRemove,
  onClose,
}: {
  block: DashboardBlock | undefined;
  flow: LeadFlow | null;
  onChange: (block: DashboardBlock) => void;
  /** A direction with nowhere to go has no handler. */
  onMove: { back?: () => void; forward?: () => void };
  onDuplicate: () => void;
  onRemove: () => void;
  onClose: () => void;
}) {
  const { translate: t } = useTranslation();
  const isMobile = useIsMobile();
  const measure = block && MEASURES[block.measure];

  return (
    <EditPanel
      icon={measure?.icon}
      title={block ? blockTitle(block, flow, t) : t("Block settings")}
      subtitle={block ? t("Block settings") : undefined}
      isPinned
      isShort
      isOpen={!!block}
      onClose={onClose}
      footer={
        block && (
          <div className="flex items-center gap-2">
            <Btn className="!text-destructive-strong" onClick={onRemove}>
              <Trash2 className="h-[15px] w-[15px]" />
              {t("Delete block")}
            </Btn>
            <Btn
              className="w-[36px] !px-0"
              aria-label={t("Duplicate")}
              title={t("Duplicate")}
              onClick={onDuplicate}
            >
              <Copy className="h-[15px] w-[15px]" />
            </Btn>
            <div className="flex-1" />
            {isMobile && <Btn onClick={onClose}>{t("Done")}</Btn>}
          </div>
        )
      }
    >
      {block ? (
        <BlockFields
          key={block.id}
          block={block}
          flow={flow}
          onChange={onChange}
          onMove={onMove}
        />
      ) : (
        <p className="m-0 text-[13px] leading-relaxed text-muted-foreground">
          {t(
            "Click a block to change what it shows, or drag it to another place. New blocks are added at the end.",
          )}
        </p>
      )}
    </EditPanel>
  );
}

function BlockFields({
  block,
  flow,
  onChange,
  onMove,
}: {
  block: DashboardBlock;
  flow: LeadFlow | null;
  onChange: (block: DashboardBlock) => void;
  onMove: { back?: () => void; forward?: () => void };
}) {
  const { translate: t } = useTranslation();
  const { currency } = useWorkspace();
  const { data: questions = [] } = useFormQuestions();
  const importedId = useId();

  const change = (patch: Partial<DashboardBlock>) =>
    onChange(fitBlock({ ...block, ...patch }));

  const measures = measureOptions(flow, t);
  const chosen = measureKey(block);
  const breakdowns = byOptions(block, flow, questions, t);
  const views = viewsOf(block);
  const { format } = MEASURES[block.measure] ?? {};
  const isMoney =
    format === "money" ||
    (flow && fieldOf(flow, block.field ?? "")?.type === "money");
  const unit =
    format === "percent" ? "%" : isMoney ? CURRENCY_SYMBOLS[currency] : null;
  // A share is kept as 0.25 and typed as 25.
  const goalScale = format === "percent" ? 100 : 1;

  return (
    <>
      <Field label={t("What to measure")}>
        <Select
          aria-label={t("What to measure")}
          value={chosen}
          onChange={(e) =>
            change({ ...fromMeasureKey(e.target.value), goal: undefined })
          }
        >
          {!isOffered(measures, chosen) && (
            <option value={chosen}>{blockTitle(block, flow, t)}</option>
          )}
          {measures.map(({ group, options }) => (
            <optgroup key={group} label={t(group)}>
              {options.map(({ key, label }) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </optgroup>
          ))}
        </Select>
      </Field>

      {breakdowns.length > 0 && (
        <Field label={t("Break down by")}>
          <Select
            aria-label={t("Break down by")}
            value={block.by ?? ""}
            onChange={(e) => {
              const by = e.target.value || undefined;
              // A number needs a quarter of the page, a chart at least half.
              const size = !by ? 1 : block.by ? block.size : 2;
              change({ by, size });
            }}
          >
            <option value="">{t("One number, no breakdown")}</option>
            {block.by && !isOffered(breakdowns, block.by) && (
              <option value={block.by}>
                {block.by.startsWith("answer:")
                  ? block.by.slice(7).replaceAll("_", " ")
                  : t("Deleted field")}
              </option>
            )}
            {breakdowns.map(({ label, options }) => (
              <optgroup key={label} label={label}>
                {options.map(({ key, label }) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </optgroup>
            ))}
          </Select>
        </Field>
      )}

      {views.length > 1 && (
        <Field label={t("How to show it")}>
          <ChoiceTiles
            label={t("How to show it")}
            value={block.view}
            options={views.map((view) => {
              const { label, icon: Icon } = VIEWS[view];
              return {
                value: view,
                label: t(label),
                icon: <Icon className="h-[17px] w-[17px]" />,
              };
            })}
            onChange={(view) => change({ view })}
          />
        </Field>
      )}

      {block.view === "goal" && (
        <Field
          label={
            unit ? `${t("Goal for 30 days")} (${unit})` : t("Goal for 30 days")
          }
          hint={
            MEASURES[block.measure].isSum
              ? t("For another period the goal grows or shrinks with it.")
              : undefined
          }
        >
          <input
            type="number"
            inputMode="decimal"
            min={1}
            aria-label={t("Goal for 30 days")}
            className={inputClass}
            value={
              block.goal ? Math.round(block.goal * goalScale * 100) / 100 : ""
            }
            onChange={(e) =>
              change({ goal: Number(e.target.value) / goalScale || undefined })
            }
          />
        </Field>
      )}

      <Field label={t("Title")}>
        <input
          aria-label={t("Title")}
          className={inputClass}
          value={block.title ?? ""}
          maxLength={80}
          placeholder={blockTitle({ ...block, title: undefined }, flow, t)}
          onChange={(e) => change({ title: e.target.value || undefined })}
        />
      </Field>

      <Field
        label={t("Width")}
        hint={t(
          "On a phone two numbers share a row, and every other block takes all of it.",
        )}
      >
        <Segmented
          value={String(block.size) as "1" | "2" | "4"}
          options={[
            { value: "1", label: t("Quarter") },
            { value: "2", label: t("Half") },
            { value: "4", label: t("Full") },
          ]}
          onChange={(size) => change({ size: Number(size) as 1 | 2 | 4 })}
        />
      </Field>

      <Field label={t("Place")}>
        <div className="flex gap-[8px]">
          <Btn className="flex-1" disabled={!onMove.back} onClick={onMove.back}>
            <ArrowUp className="h-[15px] w-[15px]" />
            {t("Earlier")}
          </Btn>
          <Btn
            className="flex-1"
            disabled={!onMove.forward}
            onClick={onMove.forward}
          >
            <ArrowDown className="h-[15px] w-[15px]" />
            {t("Later")}
          </Btn>
        </div>
      </Field>

      {canIncludeImported(block) && (
        <div className="flex items-start gap-[12px]">
          <Switch
            id={importedId}
            checked={!!block.include_imported}
            onCheckedChange={(include_imported) => change({ include_imported })}
          />
          <label htmlFor={importedId} className="text-[13px]">
            {t("Count leads imported from a file")}
            <span className="block mt-[2px] text-xs leading-relaxed text-muted-foreground">
              {t(
                "They count on the day of the import, so that day can look unusually busy.",
              )}
            </span>
          </label>
        </div>
      )}
    </>
  );
}
