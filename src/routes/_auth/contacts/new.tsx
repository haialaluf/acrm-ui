import { useState } from "react";
import {
  createFileRoute,
  Link,
  useNavigate,
  useRouter,
} from "@tanstack/react-router";
import useBoundStore from "@/stores/useBoundStore";
import SectionHeader from "@/components/SectionHeader";
import { useTranslation } from "@/hooks/useTranslation";
import { useWorkspace } from "@/hooks/useWorkspace";
import NewLeadFields from "@/components/leads/NewLeadFields";
import { useNewLead } from "@/components/leads/useNewLead";
import { isAssignedToOther, useCreateContact } from "@/queries/useContacts";
import { useStartLead, type LeadStart } from "@/queries/useLeads";
import { useForm, useFieldArray, Controller } from "react-hook-form";
import ChatPane from "@/components/ChatPane";
import SidePanel from "@/components/SidePanel";
import SectionBody from "@/components/SectionBody";
import HeaderButton from "@/components/HeaderButton";
import ContactTagSelect from "@/components/ContactTagSelect";
import ConfirmModal from "@/components/ConfirmModal";
import { Plus, X } from "lucide-react";
import type { ContactWithAddressesInsert, Service } from "@/supabase/client";
import {
  formatPhoneNumber,
  isValidPhoneNumber,
  ltrIsolate,
  normalizePhoneNumber,
} from "@/utils/FormatUtils";
import FieldError from "@/components/FieldError";
import EmailSuggestion from "@/components/EmailSuggestion";
import { validateEmailField } from "@/utils/emailValidation";
import {
  useAddressConflicts,
  type AddressConflict,
} from "@/hooks/useAddressConflicts";
import { fill } from "@/utils/fill";

// `tags` is a contacts column not yet present in the generated db_types.ts;
// remove this once ContactWithAddressesInsert includes it (see useContactTags).
type ContactFormValues = ContactWithAddressesInsert & {
  tags?: string[];
  email?: string | null;
  notes?: string | null;
};

/**
 * Opened from a conversation whose address belongs to nobody yet ("Create a
 * new contact" in LinkAddressToContactModal): the address rides in the URL so
 * the new contact is born already linked to the thread.
 */
type NewContactSearch = {
  address?: string;
  service?: string;
  /** Display name to seed the Name field with - an IG profile name, a push name. */
  name?: string;
  /** Instagram @username, so the read-only row shows a handle and not an igsid. */
  username?: string;
};

export const Route = createFileRoute("/_auth/contacts/new")({
  component: ContactNew,
  validateSearch: (search: Record<string, unknown>): NewContactSearch => ({
    address: typeof search.address === "string" ? search.address : undefined,
    service: typeof search.service === "string" ? search.service : undefined,
    name: typeof search.name === "string" ? search.name : undefined,
    username: typeof search.username === "string" ? search.username : undefined,
  }),
});

/** The RPC-shaped address list this form's fields resolve to. */
function buildAddresses(data: ContactFormValues) {
  return [
    ...data.addresses
      .filter((a) => a.address)
      .map((a) => ({
        service: a.service ?? "whatsapp",
        // Only phone-based addresses get normalized: an igsid is an id, not a
        // number, and running it through the phone normalizer would corrupt
        // the routing key.
        address:
          a.service && a.service !== "whatsapp"
            ? a.address!
            : normalizePhoneNumber(a.address!),
      })),
    ...(data.email?.trim()
      ? [{ service: "email", address: data.email.trim().toLowerCase() }]
      : []),
  ];
}

function ContactNew() {
  const { translate: t } = useTranslation();
  const { isTherapy, terms } = useWorkspace();
  const navigate = useNavigate();
  const router = useRouter();
  const isBesideChat = useBoundStore((state) => !!state.ui.activeThreadKey);
  const createContact = useCreateContact();
  const startLead = useStartLead();
  const lead = useNewLead();
  const { conflictsByAddress, checkOnBlur, findConflictBeforeSubmit } =
    useAddressConflicts();
  const [pendingConflict, setPendingConflict] = useState<{
    data: ContactFormValues;
    conflict: AddressConflict;
    start: LeadStart | null;
  } | null>(null);

  // An address handed over from a conversation (see NewContactSearch): a phone
  // seeds the first phone field, an email the Email field, and anything else
  // (Instagram, Facebook) rides along as a read-only row - those addresses are
  // platform ids there is nothing to type into.
  const prefill = Route.useSearch();
  const prefillService = prefill.service as Service | undefined;
  const prefillIsPhone = !prefill.address || prefill.service === "whatsapp";

  const {
    register,
    handleSubmit,
    control,
    watch,
    formState: { isValid, isDirty, errors },
  } = useForm<ContactFormValues>({
    mode: "onTouched",
    defaultValues: {
      name: prefill.name ?? "",
      firstname: "",
      email: prefill.service === "email" ? prefill.address : "",
      addresses:
        prefill.address && !prefillIsPhone
          ? [
              { address: prefill.address, service: prefillService },
              { address: "" },
            ]
          : [
              {
                address:
                  prefillIsPhone && prefill.address
                    ? formatPhoneNumber(prefill.address)
                    : "",
              },
            ],
      tags: [],
    },
  });

  const { fields, append, remove } = useFieldArray({
    control,
    name: "addresses",
  });

  function goToNewContact(contactId: string) {
    navigate({
      to: `/contacts/${contactId}`,
      hash: (prevHash: string | undefined) => prevHash!,
      // Replace rather than push: the contact now exists, so this form is a
      // dead end. The detail page steps back through history, and a pushed
      // entry would bounce the user into an empty "New contact" form instead
      // of the list (or the conversation) they came from.
      replace: true,
    });
  }

  const openLead = (contactId: string, start: LeadStart) =>
    startLead.mutate(
      { contactId, start },
      { onSuccess: () => goToNewContact(contactId) },
    );

  function submit(
    data: ContactFormValues,
    strategy: "skip" | "merge",
    start: LeadStart | null,
  ) {
    createContact.mutate(
      { ...data, strategy },
      {
        onSuccess: ({ action, contact_id }) => {
          setPendingConflict(null);
          if (!contact_id) return;
          if (start && action !== "skipped") openLead(contact_id, start);
          else goToNewContact(contact_id);
        },
      },
    );
  }

  async function onValidSubmit(data: ContactFormValues) {
    const start = lead.collect();
    if (start === undefined) return;
    const conflict = await findConflictBeforeSubmit(buildAddresses(data));
    if (conflict) {
      setPendingConflict({ data, conflict, start });
      return;
    }
    submit(data, "skip", start);
  }

  const emailReg = register("email", {
    validate: validateEmailField,
  });

  return (
    <div className="relative h-full flex flex-col">
      <SectionHeader
        action={
          <HeaderButton
            form="contact-form"
            type="submit"
            invalid={!isValid || !isDirty}
            loading={createContact.isPending || startLead.isPending}
            label={t("Create")}
          />
        }
        title={terms.newPerson}
        onBack={isBesideChat ? () => router.history.back() : undefined}
      />

      <div className="grow min-h-0 flex">
        <SectionBody>
          <form id="contact-form" onSubmit={handleSubmit(onValidSubmit)}>
            <label>
              <div className="label">{t("Name")}</div>
              <input
                type="text"
                className="text"
                placeholder={t("Contact name")}
                {...register("name")}
              />
            </label>

            <label>
              <div className="label">{t("First name")}</div>
              <input
                type="text"
                className="text"
                placeholder={t("Contact first name")}
                {...register("firstname")}
              />
            </label>

            <label>
              <div className="label">{t("Last name")}</div>
              <input
                type="text"
                className="text"
                placeholder={t("Contact last name")}
                {...register("surname")}
              />
            </label>

            <label>
              <div className="label">{t("Email")}</div>
              <input
                type="email"
                className="text"
                placeholder={t("email@example.com")}
                {...emailReg}
                onBlur={(e) => {
                  emailReg.onBlur(e);
                  const value = e.target.value.trim().toLowerCase();
                  if (value && validateEmailField(value) === true) {
                    checkOnBlur("email", value);
                  }
                }}
              />
              <FieldError error={errors.email} />
              <EmailSuggestion value={watch("email")} />
              {watch("email") &&
                conflictsByAddress[watch("email")!.trim().toLowerCase()] && (
                  <ConflictWarning
                    conflict={
                      conflictsByAddress[watch("email")!.trim().toLowerCase()]
                    }
                    t={t}
                  />
                )}
            </label>

            {/* Saved as the contact's first note, which the AI agents read. */}
            <label>
              <div className="label">{t("Notes")}</div>
              <textarea
                className="text"
                rows={3}
                placeholder={
                  isTherapy
                    ? terms.addNote
                    : t("Anything worth knowing about this contact")
                }
                {...register("notes")}
              />
            </label>

            <div>
              <div className="label">{t("Tags")}</div>
              <Controller
                control={control}
                name="tags"
                render={({ field }) => (
                  <ContactTagSelect
                    value={field.value}
                    onChange={field.onChange}
                    onBlur={field.onBlur}
                  />
                )}
              />
            </div>

            {fields.map((field, idx) => {
              // Instagram/Facebook addresses are platform ids, not numbers: show
              // the handle read-only rather than running an igsid through the
              // phone formatter (which turned it into a bogus "+1 05158…").
              if (field.service && field.service !== "whatsapp") {
                return (
                  <label key={field.id}>
                    <div className="label">
                      {field.service === "instagram" ? "Instagram" : "Facebook"}
                    </div>
                    <input
                      type="text"
                      className="text"
                      dir="ltr"
                      value={
                        prefill.username
                          ? `@${prefill.username}`
                          : (field.address ?? "")
                      }
                      readOnly
                    />
                  </label>
                );
              }

              const reg = register(`addresses.${idx}.address`, {
                validate: (value) =>
                  !value || isValidPhoneNumber(value) || "Invalid number",
              });
              const rawValue = watch(`addresses.${idx}.address`);
              const conflict =
                rawValue && isValidPhoneNumber(rawValue)
                  ? conflictsByAddress[normalizePhoneNumber(rawValue)]
                  : undefined;

              return (
                <label key={field.id}>
                  <div className="label">
                    {t("Phone")} {idx + 1}
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="tel"
                      className={`text ${errors.addresses?.[idx]?.address ? "border-destructive" : ""}`}
                      placeholder={t("+972 50 123 4567")}
                      {...reg}
                      onBlur={(e) => {
                        reg.onBlur(e);
                        if (
                          e.target.value &&
                          isValidPhoneNumber(e.target.value)
                        ) {
                          checkOnBlur(
                            "whatsapp",
                            normalizePhoneNumber(e.target.value),
                          );
                        }
                      }}
                    />
                    <button
                      type="button"
                      className="p-[8px] rounded-full hover:bg-muted transition-colors"
                      onClick={() => remove(idx)}
                      title={t("Delete")}
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>
                  <FieldError error={errors.addresses?.[idx]?.address} />
                  {conflict && <ConflictWarning conflict={conflict} t={t} />}
                </label>
              );
            })}

            {/* Add phone number button */}
            <button
              type="button"
              className="bg-secondary text-secondary-foreground hover:bg-secondary/80 px-4 py-2 rounded-full font-medium transition-colors w-fit text-[14px] flex items-center gap-2"
              onClick={() => append({ address: "" })}
            >
              <Plus className="w-4 h-4" />
              {t("Add phone")}
            </button>

            <NewLeadFields
              lead={lead}
              label={isTherapy ? t("Open an inquiry") : t("Add as lead")}
              hint={t("They start in the stage you choose")}
            />

            {createContact.error && (
              <p className="text-destructive text-[13px]">
                {isAssignedToOther(createContact.error)
                  ? t("Already assigned to another team member")
                  : t("Could not save the contact. Please try again.")}
              </p>
            )}
            {createContact.data?.action === "skipped" && (
              <p className="text-destructive text-[13px]">
                {t(
                  "This address now belongs to another contact. Refresh and try again.",
                )}
              </p>
            )}
          </form>
        </SectionBody>
        {isBesideChat && (
          <div className="hidden lg:contents">
            <SidePanel label={t("Messages")} isFlush>
              <ChatPane />
            </SidePanel>
          </div>
        )}
      </div>

      {pendingConflict && (
        <ConfirmModal
          open
          title={t("Merge contacts?")}
          body={
            <>
              <span>
                {ltrIsolate(pendingConflict.conflict.address)}{" "}
                {fillOwner(t, pendingConflict.conflict)}
              </span>
              {pendingConflict.start && (
                <div className="mt-[8px] text-[13px] text-muted-foreground">
                  {t("Anyone already in the process stays in their stage")}
                </div>
              )}
            </>
          }
          confirmLabel={t("Merge")}
          danger
          loading={createContact.isPending}
          onConfirm={() =>
            submit(pendingConflict.data, "merge", pendingConflict.start)
          }
          onCancel={() => setPendingConflict(null)}
        />
      )}

      {startLead.variables && (
        <ConfirmModal
          open={startLead.isError}
          title={t("The details were saved, but the lead was not opened")}
          body={t("Try again, or cancel and add them later from their card.")}
          confirmLabel={t("Try again")}
          danger={false}
          onConfirm={() =>
            openLead(startLead.variables.contactId, startLead.variables.start)
          }
          onCancel={() => goToNewContact(startLead.variables.contactId)}
        />
      )}
    </div>
  );
}

function fillOwner(t: (s: string) => string, conflict: AddressConflict) {
  const owner = conflict.contact_name || t("another contact");
  const count = conflict.conversation_count;
  return count > 0
    ? fill(
        t,
        "belongs to {name}. Merge the two contacts? {n} conversations will move. This cannot be undone.",
        { name: owner, n: count },
      )
    : fill(
        t,
        "belongs to {name}. Merge the two contacts? This cannot be undone.",
        {
          name: owner,
        },
      );
}

function ConflictWarning({
  conflict,
  t,
}: {
  conflict: AddressConflict;
  t: (s: string) => string;
}) {
  return (
    <div className="text-warning-strong text-[11.5px]">
      {t("Already belongs to")}{" "}
      <span dir="ltr">{conflict.contact_name || t("another contact")}</span> -{" "}
      {t("saving will offer to merge the two contacts")}
      {conflict.contact_id && (
        <>
          {" · "}
          <Link
            to="/contacts/$contactId"
            params={{ contactId: conflict.contact_id }}
            className="underline"
          >
            {t("Open their card")}
          </Link>
        </>
      )}
    </div>
  );
}
