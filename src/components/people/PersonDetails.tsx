import { useState } from "react";
import dayjs from "dayjs";
import ConfirmModal from "@/components/ConfirmModal";
import ContactEmailThreads from "@/components/contacts/ContactEmailThreads";
import ContactForm, {
  type useContactForm,
} from "@/components/contacts/ContactForm";
import {
  ArchivePatientButton,
  ExportPatientButton,
} from "@/components/contacts/PatientArchive";
import { DetailRow } from "@/components/leads/LeadBits";
import { FieldInput } from "@/components/leads/OutcomeForm";
import { useTranslation } from "@/hooks/useTranslation";
import type { ConversationRow } from "@/queries/useContactConversations";
import { useDeleteContact } from "@/queries/useContacts";
import { useSourceLabel } from "@/queries/useContactSources";
import type { LeadFlow } from "@/supabase/client";
import { dealFields, isBlank, type FieldDraft } from "@/utils/deals";
import { ltrIsolate } from "@/utils/FormatUtils";
import { lostFields, type Person } from "@/utils/people";

/** What is known about a person, and changing it. */
export default function PersonDetails({
  person,
  flow,
  isTherapy,
  formId,
  form,
  fields,
  onField,
  onSubmit,
  conversations,
  onOpenThread,
  onDeleted,
}: {
  person: Person;
  flow: LeadFlow | null;
  isTherapy: boolean;
  formId: string;
  form: ReturnType<typeof useContactForm>;
  /** The lead's own fields as edited so far, by field id. */
  fields: Record<string, FieldDraft>;
  onField: (id: string, value: FieldDraft) => void;
  onSubmit: (event: React.FormEvent) => void;
  conversations: ConversationRow[] | undefined;
  onOpenThread: (threadKey: string) => void;
  onDeleted: () => void;
}) {
  const { translate: t } = useTranslation();
  const sourceLabel = useSourceLabel();
  const deleteContact = useDeleteContact();
  const [isDeleting, setIsDeleting] = useState(false);
  const { contact, lead } = person;
  const answers = Object.entries(lead?.pipeline.answers ?? {});
  const lost = lostFields(flow);
  const inDeal = dealFields(flow)?.ids;
  const leadFields = (lead ? (flow?.fields ?? []) : []).filter(
    (f) =>
      !inDeal?.has(f.id) &&
      (!lost.has(f.id) ||
        person.stage?.phase === "lost" ||
        !isBlank(fields[f.id])),
  );

  return (
    <div className="flex flex-col gap-[26px]">
      {answers.length > 0 && (
        <section>
          <h3 className="label mb-[4px]">{t("Form answers")}</h3>
          {answers.map(([question, answer]) => (
            <DetailRow
              key={question}
              label={question.replaceAll("_", " ")}
              value={answer}
            />
          ))}
        </section>
      )}

      <ContactEmailThreads
        conversations={conversations}
        onOpen={onOpenThread}
      />

      <ContactForm
        id={formId}
        form={form}
        className="pl-0"
        onSubmit={onSubmit}
      />

      {leadFields.length > 0 && (
        <section className="flex flex-col gap-[18px]">
          {leadFields.map((field) => (
            <div key={field.id}>
              <div className="label">{field.label}</div>
              <FieldInput
                field={field}
                value={fields[field.id] ?? ""}
                onChange={(value) => onField(field.id, value)}
              />
            </div>
          ))}
        </section>
      )}

      <section>
        <h3 className="label mb-[4px]">{t("Where it came from")}</h3>
        <DetailRow label={t("Source")} value={sourceLabel(contact.source)} />
        <DetailRow label={t("Form")} value={lead?.form_name} />
        <DetailRow
          label={t("Campaign")}
          value={lead?.campaign_id && ltrIsolate(lead.campaign_id)}
        />
        <DetailRow
          label={t("Ad")}
          value={lead?.ad_id && ltrIsolate(lead.ad_id)}
        />
        <DetailRow
          label={t("Came in")}
          value={dayjs(person.arrivedAt).format("D.M.YY")}
        />
      </section>

      {isTherapy ? (
        <div className="flex gap-[4px]">
          <ExportPatientButton contactId={contact.id} />
          {!contact.archived_at && (
            <ArchivePatientButton contactId={contact.id} />
          )}
        </div>
      ) : (
        <button
          type="button"
          className="tap-area w-fit text-[14px] text-destructive hover:underline"
          onClick={() => setIsDeleting(true)}
        >
          {t("Delete contact")}
        </button>
      )}

      <ConfirmModal
        open={isDeleting}
        title={t("Delete contact?")}
        body={
          <>
            <span>
              {contact.name || t("No name")}:{" "}
              {t(
                "their notes and history are deleted too. This cannot be undone.",
              )}
            </span>
            {deleteContact.error && (
              <div className="mt-[8px] text-[13px] text-destructive">
                {t("Could not delete. Please try again.")}
              </div>
            )}
          </>
        }
        confirmLabel={t("Delete")}
        loading={deleteContact.isPending}
        onConfirm={() =>
          deleteContact.mutate(contact.id, { onSuccess: onDeleted })
        }
        onCancel={() => setIsDeleting(false)}
      />
    </div>
  );
}
