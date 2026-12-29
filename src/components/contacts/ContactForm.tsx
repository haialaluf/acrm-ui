import { useMemo, useState } from "react";
import { Controller, useFieldArray, useForm, useWatch } from "react-hook-form";
import type {
  Control,
  FieldArrayWithId,
  FieldErrors,
  UseFormRegister,
} from "react-hook-form";
import { Instagram, Mail, MessageCircle, Plus, X } from "lucide-react";
import ConfirmModal from "@/components/ConfirmModal";
import ContactTagSelect from "@/components/ContactTagSelect";
import EmailSuggestion from "@/components/EmailSuggestion";
import FieldError from "@/components/FieldError";
import {
  useAddressConflicts,
  type AddressConflict,
} from "@/hooks/useAddressConflicts";
import { useIntegrations } from "@/hooks/useIntegrations";
import { useTranslation } from "@/hooks/useTranslation";
import { CURRENCY_SYMBOLS, useWorkspace } from "@/hooks/useWorkspace";
import { isAssignedToOther, useUpdateContact } from "@/queries/useContacts";
import { useLeadFlow } from "@/queries/useLeads";
import type {
  ContactWithAddressesRow,
  ContactWithAddressesUpdate,
} from "@/supabase/client";
import { validateEmailField } from "@/utils/emailValidation";
import { fill } from "@/utils/fill";
import {
  formatPhoneNumber,
  isValidPhoneNumber,
  ltrIsolate,
  normalizePhoneNumber,
} from "@/utils/FormatUtils";
import InstagramAddressPicker, {
  type InstagramAddressRow,
} from "./InstagramAddressPicker";

type ContactFormValues = ContactWithAddressesUpdate;

type Channel = "whatsapp" | "instagram" | "email";

const CHANNELS: Channel[] = ["whatsapp", "instagram", "email"];

/** Phones, then Instagram, then email - so a row's index is stable as rows are
 *  added and each channel's group stays contiguous. */
const CHANNEL_ORDER: Record<string, number> = {
  whatsapp: 0,
  instagram: 1,
  email: 2,
};

/** The stored form of an address, per service: phone numbers are normalized to
 *  the routing key, email is lowercased, an igsid is already canonical. */
function storedAddress(service: string | null | undefined, address: string) {
  if (service === "instagram") return address;
  if (service === "email") return address.trim().toLowerCase();
  return normalizePhoneNumber(address);
}

/** The RPC-shaped address list for only the NEW rows this submit would add -
 * addresses already on the contact can never collide with it. */
function buildNewAddresses(
  data: ContactFormValues,
  originalAddresses: Set<string>,
) {
  return (data.addresses ?? [])
    .filter((a) => a.address?.trim())
    .map((a) => ({
      service: a.service ?? "whatsapp",
      address: storedAddress(a.service, a.address!),
    }))
    .filter((a) => !originalAddresses.has(a.address));
}

/** The editable record of one contact, and saving it. Kept apart from the
 *  fields so the Update button can sit outside the form. */
export function useContactForm(
  contact: ContactWithAddressesRow | undefined,
  /** Saving merged this contact into another, which is the one left. */
  onMerged: (contactId: string) => void,
) {
  const { isTherapy } = useWorkspace();
  const { data: flow } = useLeadFlow();
  const updateContact = useUpdateContact();
  const { conflictsByAddress, checkOnBlur, findConflictBeforeSubmit } =
    useAddressConflicts(contact?.id);
  const [pendingConflict, setPendingConflict] = useState<{
    data: ContactFormValues;
    conflict: AddressConflict;
  } | null>(null);

  // Track original addresses - phones and Instagram accounts already linked are
  // read-only, and only the rest need a conflict check.
  const originalAddresses = useMemo(
    () => new Set(contact?.addresses.map((a) => a.address) ?? []),
    [contact],
  );

  const formValues = useMemo(
    () =>
      contact && {
        ...contact,
        addresses: [...contact.addresses].sort(
          (a, b) =>
            (CHANNEL_ORDER[a.service ?? "whatsapp"] ?? 0) -
            (CHANNEL_ORDER[b.service ?? "whatsapp"] ?? 0),
        ),
      },
    [contact],
  );

  const {
    register,
    handleSubmit,
    control,
    reset,
    formState: { isDirty, isValid, errors },
  } = useForm<ContactFormValues>({
    mode: "onTouched",
    values: formValues,
  });

  function submit(data: ContactFormValues, strategy: "skip" | "merge") {
    updateContact.mutate(
      {
        ...data,
        extra: isTherapy
          ? data.extra
          : flow?.asks_address
            ? { city: data.extra?.city, street: data.extra?.street }
            : undefined,
        addresses: (data.addresses ?? [])
          .filter((a) => a.address?.trim())
          .map((a) => ({
            ...a,
            address: storedAddress(a.service, a.address!),
          })),
        strategy,
      },
      {
        onSuccess: (result) => {
          setPendingConflict(null);
          // A merge keeps the OLDER contact as the survivor, which is usually
          // the stub the address first arrived on - this contact is then
          // deleted and the route is left pointing at a row that no longer
          // exists (a blank panel, and the address looks like it was never
          // added). Follow the address to the contact that now holds it.
          if (result.contact_id && result.contact_id !== contact?.id) {
            onMerged(result.contact_id);
          }
        },
      },
    );
  }

  async function onValidSubmit(data: ContactFormValues) {
    const conflict = await findConflictBeforeSubmit(
      buildNewAddresses(data, originalAddresses),
    );
    if (conflict) {
      setPendingConflict({ data, conflict });
      return;
    }
    submit(data, "skip");
  }

  return {
    register,
    control,
    errors,
    isDirty,
    isValid,
    reset,
    onSubmit: handleSubmit(onValidSubmit),
    isSaving: updateContact.isPending,
    error: updateContact.error,
    wasSkipped: updateContact.data?.action === "skipped",
    originalAddresses,
    conflictsByAddress,
    checkOnBlur,
    pendingConflict,
    merge: () => pendingConflict && submit(pendingConflict.data, "merge"),
    cancelMerge: () => setPendingConflict(null),
  };
}

export default function ContactForm({
  id,
  form,
  className,
  onSubmit = form.onSubmit,
}: {
  id: string;
  form: ReturnType<typeof useContactForm>;
  className?: string;
  onSubmit?: (event: React.FormEvent) => void;
}) {
  const { translate: t } = useTranslation();
  const { isTherapy, currency } = useWorkspace();
  const { connected } = useIntegrations();
  const { data: flow } = useLeadFlow();
  const [channel, setChannel] = useState<Channel>("whatsapp");
  const [pickingInstagram, setPickingInstagram] = useState(false);
  const {
    register,
    control,
    errors,
    originalAddresses,
    conflictsByAddress,
    checkOnBlur,
    pendingConflict,
  } = form;

  const { fields, append, insert, remove } = useFieldArray({
    control,
    name: "addresses",
  });

  // Rows are numbered within their own channel, so a contact with two numbers
  // and two accounts reads "Phone 1, Phone 2, Account 1, Account 2" rather
  // than being numbered by position in one flat list.
  const numbering = new Map<string, number>();
  const counts: Record<Channel, number> = {
    whatsapp: 0,
    instagram: 0,
    email: 0,
  };
  for (const field of fields) {
    const service = (field.service ?? "whatsapp") as Channel;
    if (!(service in counts)) continue;
    counts[service] += 1;
    numbering.set(field.id, counts[service]);
  }

  /** Insert a blank row at the end of its channel's group, so adding a phone
   *  never lands it below the Instagram or email rows. */
  function addRow(service: Channel) {
    let at = fields.length;
    for (let i = fields.length - 1; i >= 0; i--) {
      if ((fields[i].service ?? "whatsapp") === service) {
        at = i + 1;
        break;
      }
      if (
        (CHANNEL_ORDER[fields[i].service ?? "whatsapp"] ?? 0) <
        CHANNEL_ORDER[service]
      ) {
        at = i + 1;
        break;
      }
      at = i;
    }
    insert(at, { address: "", service });
  }

  function pickInstagram(row: InstagramAddressRow) {
    setPickingInstagram(false);
    append({
      address: row.address,
      service: "instagram",
      // Carried so the row renders as @username right away - the picker read
      // it from the same `contacts_addresses` row the form is about to link.
      extra: row.extra,
    });
    // The same ownership pre-check the phone and email fields run on blur: an
    // igsid another contact already owns has to warn here, not at submit.
    void checkOnBlur("instagram", row.address);
  }

  const channelRows = fields
    .map((field, idx) => ({ field, idx }))
    .filter(({ field }) => (field.service ?? "whatsapp") === channel);

  return (
    <>
      <form id={id} className={className} onSubmit={(e) => void onSubmit(e)}>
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

        {isTherapy && (
          <>
            <div className="grid grid-cols-2 gap-[18px]">
              <label>
                <div className="label">{t("Date of birth")}</div>
                <input
                  type="date"
                  className="text"
                  {...register("extra.date_of_birth")}
                />
              </label>
              <label>
                <div className="label">
                  {t("Price per session")} ({CURRENCY_SYMBOLS[currency]})
                </div>
                <input
                  type="number"
                  min={0}
                  step="any"
                  className="text"
                  placeholder="0"
                  {...register("extra.session_price", {
                    setValueAs: (value) =>
                      value === "" || value === null ? null : Number(value),
                  })}
                />
              </label>
            </div>
            <label>
              <div className="label">{t("Emergency contact")}</div>
              <input
                type="text"
                className="text"
                placeholder={t("Name, relation and phone")}
                {...register("extra.emergency_contact")}
              />
            </label>
          </>
        )}

        {flow?.asks_address && (
          <div className="grid grid-cols-2 gap-[18px]">
            <label>
              <div className="label">{t("City")}</div>
              <input type="text" className="text" {...register("extra.city")} />
            </label>
            <label>
              <div className="label">{t("Street and house number")}</div>
              <input
                type="text"
                className="text"
                {...register("extra.street")}
              />
            </label>
          </div>
        )}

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

        <div>
          <div className="label">{t("Channels")}</div>

          {/* One channel at a time. The count on each chip is what keeps
                    an empty channel visible without opening it. Below md the
                    three named chips overflow the panel, so only the open one
                    keeps its name there - the icon and the count carry the
                    other two, and the row still fits without scrolling. */}
          <div className="flex gap-[8px] mb-[18px]">
            {CHANNELS.map((key) => {
              const label =
                key === "whatsapp"
                  ? "WhatsApp"
                  : key === "instagram"
                    ? "Instagram"
                    : t("Email");
              return (
                <button
                  key={key}
                  type="button"
                  title={label}
                  aria-label={label}
                  aria-pressed={channel === key}
                  className={
                    "text-[14px] text-nowrap px-[12px] py-[6px] rounded-full flex items-center gap-[6px] " +
                    (channel === key
                      ? "text-foreground bg-primary/10 border border-primary"
                      : "text-foreground bg-background hover:bg-accent border border-border")
                  }
                  onClick={() => setChannel(key)}
                >
                  {key === "whatsapp" ? (
                    <MessageCircle className="w-[15px] h-[15px] text-[#25D366]" />
                  ) : key === "instagram" ? (
                    <Instagram className="w-[15px] h-[15px] text-[#E1306C]" />
                  ) : (
                    <Mail className="w-[15px] h-[15px] text-blue-500" />
                  )}
                  <span className={channel === key ? "" : "hidden md:inline"}>
                    {label}
                  </span>
                  <span className="text-[12px] text-muted-foreground">
                    {counts[key]}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-col gap-[12px]">
            {channelRows.map(({ field, idx }, position) => (
              <div key={field.id}>
                {position > 0 && <div className="h-px bg-border mb-[12px]" />}
                <AddressRow
                  channel={channel}
                  number={numbering.get(field.id) ?? 1}
                  field={field}
                  idx={idx}
                  isExisting={originalAddresses.has(field.address ?? "")}
                  register={register}
                  control={control}
                  errors={errors}
                  conflictsByAddress={conflictsByAddress}
                  checkOnBlur={checkOnBlur}
                  onRemove={() => remove(idx)}
                  t={t}
                />
              </div>
            ))}

            {/* Instagram is a picker rather than a text field: its
                      addresses are igsids we can only learn from an inbound
                      message (see InstagramAddressPicker), so there is nothing
                      meaningful to type. */}
            {channel === "instagram" ? (
              connected.instagram && (
                <AddButton
                  icon={<Instagram className="w-4 h-4" />}
                  label={t("Add Instagram")}
                  onClick={() => setPickingInstagram(true)}
                />
              )
            ) : (
              <AddButton
                icon={<Plus className="w-4 h-4" />}
                label={channel === "email" ? t("Add email") : t("Add phone")}
                onClick={() => addRow(channel)}
              />
            )}
          </div>
        </div>
        {form.error && (
          <p className="text-destructive text-[13px]">
            {isAssignedToOther(form.error)
              ? t("Already assigned to another team member")
              : t("Could not save the contact. Please try again.")}
          </p>
        )}
        {form.wasSkipped && (
          <p className="text-destructive text-[13px]">
            {t(
              "This address now belongs to another contact. Refresh and try again.",
            )}
          </p>
        )}
      </form>

      <InstagramAddressPicker
        open={pickingInstagram}
        excluded={new Set(fields.map((field) => field.address ?? ""))}
        onPick={pickInstagram}
        onCancel={() => setPickingInstagram(false)}
      />

      {pendingConflict && (
        <ConfirmModal
          open
          title={t("Merge contacts?")}
          body={
            <span>
              {ltrIsolate(pendingConflict.conflict.address)}{" "}
              {fillOwner(t, pendingConflict.conflict)}
            </span>
          }
          confirmLabel={t("Merge")}
          danger
          loading={form.isSaving}
          onConfirm={form.merge}
          onCancel={form.cancelMerge}
        />
      )}
    </>
  );
}

/**
 * One address, rendered by the rules of its own channel.
 *
 * The three differ in what can be edited, not just in how they look: a phone
 * already linked is read-only (removing and re-adding is the only way to
 * change the routing key), an Instagram row is always read-only because its
 * address is an igsid nobody can type, and an email stays editable so a typo
 * can be corrected in place - the update diffs addresses, so editing one
 * unlinks the old and links the new.
 */
function AddressRow({
  channel,
  number,
  field,
  idx,
  isExisting,
  register,
  control,
  errors,
  conflictsByAddress,
  checkOnBlur,
  onRemove,
  t,
}: {
  channel: Channel;
  number: number;
  field: FieldArrayWithId<ContactFormValues, "addresses", "id">;
  idx: number;
  isExisting: boolean;
  register: UseFormRegister<ContactFormValues>;
  control: Control<ContactFormValues>;
  errors: FieldErrors<ContactFormValues>;
  conflictsByAddress: Record<string, AddressConflict>;
  checkOnBlur: (service: string, address: string) => void;
  onRemove: () => void;
  t: (s: string) => string;
}) {
  const raw = useWatch({ control, name: `addresses.${idx}.address` });

  const extra = field.extra as
    | { synced?: { action?: string }; username?: string }
    | undefined;
  // A synced address is owned by the phone's contact book, not by this form:
  // `manage_contact_on_address_sync` restores the link on any UPDATE that nulls
  // contact_id, so a delete here would silently come back on the next refetch.
  // Point the user at the one place the removal actually sticks instead of
  // offering an X that does nothing.
  const isSynced = extra?.synced?.action === "add";
  const label =
    channel === "whatsapp"
      ? `${t("Phone")} ${number}`
      : channel === "instagram"
        ? `${t("Account")} ${number}`
        : `${t("Email")} ${number}`;

  const removeButton = (
    <button
      type="button"
      className="p-[8px] rounded-full hover:bg-muted transition-colors shrink-0"
      onClick={onRemove}
      title={t("Delete")}
    >
      <X className="w-5 h-5" />
    </button>
  );

  if (channel === "instagram") {
    const conflict = isExisting
      ? undefined
      : conflictsByAddress[field.address ?? ""];

    return (
      <label>
        <div className="flex items-center gap-[6px] mb-[5px]">
          <div className="label mb-0 grow">{label}</div>
          {isSynced && <Chip>{t("Synced")}</Chip>}
        </div>
        <div className="flex items-center gap-2">
          <input
            type="text"
            className="text"
            dir="ltr"
            value={
              extra?.username ? `@${extra.username}` : (field.address ?? "")
            }
            readOnly
          />
          {!isSynced && removeButton}
        </div>
        {conflict && <ConflictWarning conflict={conflict} t={t} />}
      </label>
    );
  }

  if (channel === "email") {
    const reg = register(`addresses.${idx}.address`, {
      validate: (value) => !value || validateEmailField(value),
    });
    const normalized = raw?.trim().toLowerCase() ?? "";
    const conflict =
      normalized && !isExisting ? conflictsByAddress[normalized] : undefined;
    // Set by SES on a hard bounce or a complaint against this exact mailbox.
    // Shown rather than hidden: sending skips an inactive row silently, and
    // an address that looks fine but is never used is the confusing case.
    const isBounced = field.status === "inactive";

    return (
      <label>
        <div className="flex items-center gap-[6px] mb-[5px]">
          <div className="label mb-0 grow">{label}</div>
          {isBounced && <Chip tone="destructive">{t("Bounced")}</Chip>}
        </div>
        <div className="flex items-center gap-2">
          <input
            type="email"
            className={`text ${errors.addresses?.[idx]?.address ? "border-destructive" : ""} ${isBounced ? "text-muted-foreground" : ""}`}
            placeholder={t("email@example.com")}
            {...reg}
            onBlur={(e) => {
              void reg.onBlur(e);
              const value = e.target.value.trim().toLowerCase();
              if (value && validateEmailField(value) === true && !isExisting) {
                checkOnBlur("email", value);
              }
            }}
          />
          {removeButton}
        </div>
        <FieldError error={errors.addresses?.[idx]?.address} />
        <EmailSuggestion value={raw} />
        {conflict && <ConflictWarning conflict={conflict} t={t} />}
      </label>
    );
  }

  // A saved number is shown, never edited - so it must NOT be registered.
  // `register` with a rule but no element attached leaves react-hook-form
  // validating a field that can never show an error: the address is stored
  // digits-only ("46762945584"), which `isValidPhoneNumber` rejects because it
  // parses neither as international nor against DEFAULT_COUNTRY, so `isValid`
  // went false and the Update button died with nothing on screen to explain
  // it. Israeli numbers happened to survive the DEFAULT_COUNTRY retry, which
  // is why this only ever showed up on foreign numbers.
  if (isExisting) {
    return (
      <label>
        <div className="flex items-center gap-[6px] mb-[5px]">
          <div className="label mb-0 grow">{label}</div>
          {isSynced && <Chip>{t("Synced")}</Chip>}
        </div>
        <div className="flex items-center gap-2">
          <input
            type="tel"
            className="text"
            value={formatPhoneNumber(field.address || "")}
            readOnly
          />
          {!isSynced && removeButton}
        </div>
        {isSynced && (
          <div className="text-muted-foreground text-[11.5px] mt-[3px]">
            {t(
              "This number comes from your phone's contacts - remove it there to remove it here",
            )}
          </div>
        )}
      </label>
    );
  }

  const reg = register(`addresses.${idx}.address`, {
    validate: (value) =>
      !value || isValidPhoneNumber(value) || "Invalid number",
  });
  const conflict =
    raw && isValidPhoneNumber(raw)
      ? conflictsByAddress[normalizePhoneNumber(raw)]
      : undefined;

  return (
    <label>
      <div className="flex items-center gap-[6px] mb-[5px]">
        <div className="label mb-0 grow">{label}</div>
        {isSynced && <Chip>{t("Synced")}</Chip>}
      </div>
      <div className="flex items-center gap-2">
        <input
          type="tel"
          className={`text ${errors.addresses?.[idx]?.address ? "border-destructive" : ""}`}
          placeholder={t("+972 50 123 4567")}
          {...reg}
          onBlur={(e) => {
            void reg.onBlur(e);
            if (e.target.value && isValidPhoneNumber(e.target.value)) {
              checkOnBlur("whatsapp", normalizePhoneNumber(e.target.value));
            }
          }}
        />
        {!isSynced && removeButton}
      </div>
      {isSynced && (
        <div className="text-muted-foreground text-[11.5px] mt-[3px]">
          {t(
            "This number comes from your phone's contacts - remove it there to remove it here",
          )}
        </div>
      )}
      <FieldError error={errors.addresses?.[idx]?.address} />
      {conflict && <ConflictWarning conflict={conflict} t={t} />}
    </label>
  );
}

function Chip({
  children,
  tone,
}: {
  children: React.ReactNode;
  tone?: "destructive";
}) {
  return (
    <span
      className={
        "text-[11px] rounded-full px-[8px] py-[2px] shrink-0 " +
        (tone === "destructive"
          ? "bg-destructive/12 text-destructive"
          : "bg-accent text-accent-foreground")
      }
    >
      {children}
    </span>
  );
}

function AddButton({
  icon,
  label,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className="bg-secondary text-secondary-foreground hover:bg-secondary/80 px-[13px] py-[6px] rounded-full font-medium transition-colors w-fit text-[13px] flex items-center gap-2 mt-[4px]"
      onClick={onClick}
    >
      {icon}
      {label}
    </button>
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
    </div>
  );
}
