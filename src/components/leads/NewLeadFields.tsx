import Checkbox from "@/components/Checkbox";
import SelectField from "@/components/SelectField";
import { useTranslation } from "@/hooks/useTranslation";
import { stageOf } from "@/utils/leads";
import { Label, StagePill } from "./LeadBits";
import { FieldInput, NextPicker } from "./OutcomeForm";
import type { NewLead } from "./useNewLead";

/** Asks whether the people being added start as leads. Absent for a workspace
 *  that has no process. */
export default function NewLeadFields({
  lead,
  label,
  hint,
}: {
  lead: NewLead;
  label: string;
  hint: string;
}) {
  const { translate: t } = useTranslation();
  const { boxRef, flow, stage, isOn, fields, missing } = lead;

  if (!flow || !stage) return null;

  return (
    <div
      ref={boxRef}
      className="rounded-[12px] border border-border bg-background"
    >
      <label className="flex items-start gap-[10px] p-[12px] cursor-pointer">
        <span className="flex mt-[1px]">
          <Checkbox checked={isOn} onChange={() => lead.setIsOn(!isOn)} />
        </span>
        <span className="grow min-w-0">
          <span className="block text-[14px]">{label}</span>
          <span className="block text-[12px] text-muted-foreground">
            {hint}
          </span>
        </span>
      </label>

      {isOn && (
        <div className="flex flex-col gap-[18px] border-t border-border p-[12px]">
          <SelectField
            label={t("Stage")}
            options={flow.stages.map((s) => ({ value: s.id, label: s.name }))}
            renderOption={(id) => (
              <StagePill stage={stageOf(flow, id)} size="md" />
            )}
            value={stage.id}
            onChange={lead.pickStage}
          />

          {fields.map((field) => {
            const isMissing = missing.includes(field.id);
            return (
              <div key={field.id}>
                <Label>
                  {field.label}
                  {isMissing && (
                    <span className="text-destructive">
                      {" "}
                      · {t("Required at this stage")}
                    </span>
                  )}
                </Label>
                <FieldInput
                  field={field}
                  value={lead.values[field.id] ?? ""}
                  onChange={(value) => lead.setValue(field.id, value)}
                  invalid={isMissing}
                />
              </div>
            );
          })}

          {lead.needsNext && (
            <div>
              <Label>{t("Next step")}</Label>
              <NextPicker
                type={lead.nextType}
                onType={lead.setNextType}
                value={lead.next}
                onChange={lead.setNext}
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
