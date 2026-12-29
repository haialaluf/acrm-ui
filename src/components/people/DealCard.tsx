import { useState } from "react";
import dayjs from "dayjs";
import { ChevronDown, Pencil, Plus } from "lucide-react";
import { Btn, DetailRow, IconBtn, Label } from "@/components/leads/LeadBits";
import {
  AddressInputs,
  FieldInput,
  homeAddressOf,
} from "@/components/leads/OutcomeForm";
import { useTranslation } from "@/hooks/useTranslation";
import { useWorkspace } from "@/hooks/useWorkspace";
import { useSaveHomeAddress } from "@/queries/useContacts";
import { useUpdateLeadFields, type PipelineLead } from "@/queries/useLeads";
import type { LeadField, LeadFlow } from "@/supabase/client";
import {
  dealFields,
  fieldValueText,
  fromDraft,
  isBlank,
  isIncomplete,
  isSameValue,
  statusTone,
  toDraft,
  type DealFields,
  type FieldDraft,
} from "@/utils/deals";
import type { Person } from "@/utils/people";
import DealStatus, { DealStatusPill } from "./DealStatus";

const closedOn = ({ pipeline, created_time }: PipelineLead) =>
  dayjs(pipeline.closed_at ?? created_time).format("D.M.YY");

const hasDeal = ({ pipeline }: PipelineLead, { ids }: DealFields) =>
  [...ids].some((id) => fieldValueText(pipeline.fields[id]).trim());

function useDealText(field: LeadField | undefined) {
  const { money } = useWorkspace();
  return ({ pipeline }: PipelineLead) => {
    const value = field && fieldValueText(pipeline.fields[field.id]).trim();
    if (!value) return "";
    return field.type === "money" && !isNaN(+value) ? money(+value) : value;
  };
}

function DealRow({ field, lead }: { field: LeadField; lead: PipelineLead }) {
  const text = useDealText(field)(lead);
  return (
    <DetailRow
      label={field.label}
      value={
        field.type === "date" && text ? dayjs(text).format("D.M.YY") : text
      }
    />
  );
}

function DealEditor({
  person,
  lead,
  flow,
  deal,
  onTyping,
  onClose,
}: {
  person: Person;
  lead: PipelineLead;
  flow: LeadFlow;
  deal: DealFields;
  onTyping: () => void;
  onClose: () => void;
}) {
  const { translate: t } = useTranslation();
  const updateFields = useUpdateLeadFields();
  const saveAddress = useSaveHomeAddress();
  const saved = lead.pipeline.fields;
  const savedAddress = homeAddressOf(person.contact.extra);
  const [address, setAddress] = useState(savedAddress);
  const [isTried, setIsTried] = useState(false);
  const [drafts, setDrafts] = useState<Record<string, FieldDraft>>(() =>
    Object.fromEntries([...deal.ids].map((id) => [id, toDraft(saved[id])])),
  );

  const { products, amount } = deal;
  const isAmountTyped = !products || isBlank(drafts[products.id]);
  const fields = [
    ...(products ? [products] : []),
    ...(amount && isAmountTyped ? [amount] : []),
    ...deal.close,
    // A status changes with a tap on the card itself.
    ...deal.after.filter((f) => !deal.statuses.includes(f)),
  ];
  const incomplete = fields.filter((f) => isIncomplete(drafts[f.id]));
  const isSaving = updateFields.isPending || saveAddress.isPending;
  const error = updateFields.error ?? saveAddress.error;

  async function save() {
    setIsTried(true);
    if (incomplete.length) return;
    const changed = fields.filter(
      (f) => !isSameValue(drafts[f.id], saved[f.id]),
    );
    try {
      if (
        address.city !== savedAddress.city ||
        address.street !== savedAddress.street
      ) {
        await saveAddress.mutateAsync({ contactId: person.id, ...address });
      }
      if (changed.length) {
        await updateFields.mutateAsync({
          leadId: lead.leadgen_id,
          fields: Object.fromEntries(
            changed.map((f) => [f.id, fromDraft(drafts[f.id])]),
          ),
        });
      }
    } catch {
      return;
    }
    onClose();
  }

  return (
    <div className="flex flex-col gap-[16px]" onChange={onTyping}>
      {fields.map((field) => (
        <div key={field.id}>
          <Label>
            {field.label}
            {isTried && incomplete.includes(field) && (
              <span className="text-destructive">
                {" "}
                · {t("Fill in a name, quantity and price")}
              </span>
            )}
          </Label>
          <FieldInput
            field={field}
            value={drafts[field.id]}
            onChange={(value) => {
              onTyping();
              setDrafts((current) => ({ ...current, [field.id]: value }));
            }}
            invalid={isTried && incomplete.includes(field)}
          />
        </div>
      ))}
      {flow.asks_address && (
        <AddressInputs value={address} onChange={setAddress} />
      )}
      {error && (
        <div className="text-[13px] text-destructive">
          {t("Could not save. Please try again.")}
        </div>
      )}
      <div className="flex gap-[8px]">
        <Btn kind="primary" disabled={isSaving} onClick={() => void save()}>
          {t("Save")}
        </Btn>
        <Btn kind="ghost" onClick={onClose}>
          {t("Cancel")}
        </Btn>
      </div>
    </div>
  );
}

function DealBody({
  person,
  lead,
  flow,
  deal,
  isEarlier = false,
  onDirty,
  notify,
}: {
  person: Person;
  lead: PipelineLead;
  flow: LeadFlow;
  deal: DealFields;
  /** Shown under a line that already says when and how much. */
  isEarlier?: boolean;
  onDirty: (isDirty: boolean) => void;
  notify: (message: string) => void;
}) {
  const { translate: t } = useTranslation();
  const { money } = useWorkspace();
  const updateFields = useUpdateLeadFields();
  const [isEditing, setIsEditing] = useState(false);
  const { fields } = lead.pipeline;
  const { city, street } = homeAddressOf(person.contact.extra);
  const lines = deal.products && fields[deal.products.id];
  const amountText = useDealText(deal.amount)(lead);

  if (isEditing) {
    return (
      <DealEditor
        person={person}
        lead={lead}
        flow={flow}
        deal={deal}
        onTyping={() => onDirty(true)}
        onClose={() => {
          setIsEditing(false);
          onDirty(false);
        }}
      />
    );
  }

  const statuses = deal.statuses.length > 0 && (
    <div className="flex flex-wrap gap-x-[24px] gap-y-[10px]">
      {deal.statuses.map((field) => (
        <div key={field.id} className="min-w-0">
          <div className="text-[12px] text-muted-foreground mb-[4px]">
            {field.label}
          </div>
          <DealStatus
            field={field}
            value={fieldValueText(fields[field.id])}
            onPick={(value) =>
              updateFields.mutate(
                { leadId: lead.leadgen_id, fields: { [field.id]: value } },
                {
                  onError: () => notify(t("Could not save. Please try again.")),
                },
              )
            }
          />
        </div>
      ))}
    </div>
  );

  return (
    <div className="flex flex-col gap-[14px]">
      <div className="flex items-start gap-[8px]">
        <div className="grow min-w-0">
          {isEarlier ? (
            statuses
          ) : (
            <>
              <div className="text-[24px] leading-[30px] font-semibold tabular-nums">
                {amountText || t("No amount")}
              </div>
              <div className="text-[13px] text-muted-foreground">
                {t("Closed on")} {closedOn(lead)}
              </div>
            </>
          )}
        </div>
        <IconBtn
          title={t("Edit deal")}
          aria-label={t("Edit deal")}
          onClick={() => setIsEditing(true)}
        >
          <Pencil className="w-[16px] h-[16px]" />
        </IconBtn>
      </div>

      {!isEarlier && statuses}

      {Array.isArray(lines) && lines.length > 0 && (
        <div>
          {lines.map((line, i) => (
            <div
              key={i}
              className="flex items-baseline gap-[10px] py-[8px] border-t border-border text-[14px]"
            >
              <span className="grow min-w-0 break-words">{line.name}</span>
              <span className="shrink-0 text-muted-foreground">
                {line.quantity} × {money(line.price)}
              </span>
              <span className="shrink-0 min-w-[64px] text-end tabular-nums">
                {money(line.quantity * line.price)}
              </span>
            </div>
          ))}
        </div>
      )}

      <div className="empty:hidden">
        {[...deal.close, ...deal.after]
          .filter((f) => !deal.statuses.includes(f))
          .map((field) => (
            <DealRow key={field.id} field={field} lead={lead} />
          ))}
        {flow.asks_address && (
          <DetailRow
            label={t("Address")}
            value={[street, city].filter(Boolean).join(", ")}
          />
        )}
      </div>
    </div>
  );
}

/** A deal from before, folded into one line. */
function EarlierDeal(props: Parameters<typeof DealBody>[0]) {
  const { lead, deal } = props;
  const [isOpen, setIsOpen] = useState(false);
  const amountText = useDealText(deal.amount)(lead);
  const productsText = useDealText(deal.products)(lead);
  const waiting = deal.statuses.flatMap((field) => {
    const value = fieldValueText(lead.pipeline.fields[field.id]);
    return statusTone(field, value) === "waiting" ? { field, value } : [];
  });

  return (
    <div className="border-t border-border">
      <button
        type="button"
        aria-expanded={isOpen}
        onClick={() => setIsOpen(!isOpen)}
        className="w-full flex items-center gap-[10px] py-[10px] text-start text-[14px]"
      >
        <span className="shrink-0 text-muted-foreground tabular-nums">
          {closedOn(lead)}
        </span>
        <span className="grow min-w-0 truncate">
          <bdi>{productsText}</bdi>
        </span>
        {!isOpen &&
          waiting.slice(0, 1).map(({ field, value }) => (
            <span key={field.id} className="shrink-0 flex max-w-[50%]">
              <DealStatusPill field={field} value={value} />
            </span>
          ))}
        <span className="shrink-0 font-medium tabular-nums">{amountText}</span>
        <ChevronDown
          className={`w-[15px] h-[15px] shrink-0 text-muted-foreground transition-transform ${isOpen ? "rotate-180" : ""}`}
        />
      </button>
      {isOpen && (
        <div className="pb-[14px]">
          <DealBody {...props} isEarlier />
        </div>
      )}
    </div>
  );
}

/** What someone bought: the last deal in full, and the ones before it. */
export default function DealCard({
  person,
  flow,
  onNewDeal,
  onDirty,
  notify,
}: {
  person: Person;
  flow: LeadFlow;
  /** Absent while a deal is being recorded or cannot be. */
  onNewDeal?: () => void;
  /** Something typed here is not saved yet. */
  onDirty: (isDirty: boolean) => void;
  notify: (message: string) => void;
}) {
  const { translate: t } = useTranslation();
  const deal = dealFields(flow);
  if (!deal) return null;

  const isWon = person.stage?.phase === "won";
  const current = isWon ? person.lead : null;
  const earlier = person.deals.filter((d) => d !== current && hasDeal(d, deal));
  if (!current && !earlier.length) return null;

  const props = { person, flow, deal, onDirty, notify };
  return (
    <section
      aria-label={t("Deal")}
      className="rounded-2xl border border-border bg-background px-[16px] py-[14px] flex flex-col gap-[14px]"
    >
      {current && (
        <DealBody key={current.leadgen_id} lead={current} {...props} />
      )}
      {earlier.length > 0 && (
        <div>
          <Label>
            {t("Earlier deals")} ({earlier.length})
          </Label>
          {earlier.map((d) => (
            <EarlierDeal key={d.leadgen_id} lead={d} {...props} />
          ))}
        </div>
      )}
      {onNewDeal && (
        <Btn kind="tonal" className="w-fit" onClick={onNewDeal}>
          <Plus className="w-[15px] h-[15px]" />
          {t("New deal")}
        </Btn>
      )}
    </section>
  );
}
