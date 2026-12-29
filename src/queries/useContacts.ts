import {
  type QueryClient,
  type QueryKey,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import {
  type ContactAddressRow,
  type ListedContact,
  type ContactWithAddressesInsert,
  type ContactWithAddressesRow,
  type ContactWithAddressesUpdate,
  supabase,
} from "@/supabase/client";
import useBoundStore from "@/stores/useBoundStore";
import { useAssignees } from "@/hooks/useAssignees";
import { threadKey } from "@/utils/ConversationUtils";
import { groupBy, inChunks } from "@/utils/groups";
import { normalizePhoneNumber } from "@/utils/FormatUtils";
import { isAdminRole } from "@/utils/roles";
import type { AddressConflict } from "@/hooks/useAddressConflicts";
import { CONTACT_STALE_TIME } from "./cacheConfig";
import { fetchAllPages, pastKey } from "./fetchAllPages";
import { readList, type ListOptions, type ListSource } from "./readList";
import { useCurrentAgent } from "./useAgents";
import { queryKeys } from "./queryKeys";
import { throwFunctionError } from "./throwFunctionError";
import { updateCachedLeads } from "./useLeads";
import { useCurrentOrganization } from "./useOrganizations";
import { addTherapyNote } from "./useContactNotes";
import { forgetPatientChats } from "@/components/therapy/therapyStore";

/** Ids per request, so a filter on many of them stays within the size limit. */
const CHUNK_SIZE = 200;

const CONTACT_WITH_ADDRESSES = "*, addresses:contacts_addresses(*)";

/** What `ListedContact` holds, except the organization, which is the one asked
 *  for. A field added here is downloaded for every contact of the workspace. */
const CONTACT_LIST_COLUMNS =
  "id, name, firstname, surname, status, tags, source, assigned_to, created_at, archived_at, extra, addresses:contacts_addresses(service, address, status, extra)";

type OrgId = string | null | undefined;

/** How `useInstagramAddresses` (useContactsAddresses.ts) stores a row: the
 *  address plus whoever owns it today. */
type InstagramAddressCacheRow = ContactAddressRow & {
  contact: { id: string; name: string | null; surname: string | null } | null;
};

/**
 * The row a write produced, read back on its own.
 *
 * The mutations below return `upsert_contact`'s report - ids and an action,
 * never the contact - and the server is the only place that knows what was
 * actually stored: it folds names, picks a merge survivor and runs triggers.
 * One row is still far cheaper than the alternative it replaces (see
 * `putContactInCaches`).
 */
async function fetchContactRow(orgId: string, id: string) {
  const { data } = await supabase
    .from("contacts")
    .select(CONTACT_WITH_ADDRESSES)
    .eq("organization_id", orgId)
    .eq("id", id)
    .order("created_at", { referencedTable: "addresses", ascending: true })
    .single()
    .throwOnError();

  return data as ContactWithAddressesRow;
}

/** The addresses these contacts hold, from the list and from the full record of
 *  any that was opened: the list may not have loaded, or may be older. */
function cachedAddresses(
  queryClient: QueryClient,
  orgId: OrgId,
  ids: string[],
) {
  const wanted = new Set(ids);
  const list = queryClient.getQueryData<{ data: ListedContact[] }>(
    queryKeys.contacts.all(orgId),
  );
  const opened = ids.map(
    (id) =>
      queryClient.getQueryData<{ data: ContactWithAddressesRow }>(
        queryKeys.contacts.detail(orgId, id),
      )?.data,
  );
  return new Set(
    [...(list?.data ?? []).filter((c) => wanted.has(c.id)), ...opened].flatMap(
      (contact) => contact?.addresses.map((a) => a.address) ?? [],
    ),
  );
}

/** The owner shown against an address in the Instagram picker's list. */
function setInstagramAddressOwners(
  queryClient: QueryClient,
  orgId: OrgId,
  addresses: string[],
  owner: InstagramAddressCacheRow["contact"],
) {
  if (addresses.length === 0) return;
  const touched = new Set(addresses);

  queryClient.setQueryData<{ data: InstagramAddressCacheRow[] }>(
    queryKeys.contacts.instagramAddresses(orgId),
    (prev) =>
      prev && {
        data: prev.data.map((row) =>
          touched.has(row.address) ? { ...row, contact: owner } : row,
        ),
      },
  );
}

/** Addresses this contact no longer holds. The row behind one may not even
 *  exist any more (`cleanup_unlinked_address_if_empty` deletes an unlinked
 *  address with no conversations), so there is nothing to write in its place -
 *  drop the entry and let whoever needs it next read it back. */
function forgetAddresses(
  queryClient: QueryClient,
  orgId: OrgId,
  addresses: string[],
) {
  for (const address of addresses) {
    // Prefix match: this also covers `byAddress`, which hangs off the same key.
    queryClient.removeQueries({
      queryKey: queryKeys.contacts.addressDetail(orgId, address),
    });
  }
}

/**
 * Write one contact into every cache that holds it, in place of invalidating
 * the org's contact queries.
 *
 * `useContacts` is a full paginated read of every contact in the org, so
 * invalidating it made a one-field save cost a re-download of the whole book -
 * and the sidebar's per-address queries went with it. Nothing here refetches:
 * `row` is the stored truth, and every cache keyed off it is rewritten from
 * that one value.
 *
 * `mergedIds` are contacts `upsert_contact` folded into this one and deleted;
 * their addresses are already part of `row`, but their leads and sessions now
 * point at it, so those are read again.
 */
function putContactInCaches(
  queryClient: QueryClient,
  orgId: OrgId,
  row: ContactWithAddressesRow,
  mergedIds: string[] = [],
) {
  const detailKey = queryKeys.contacts.detail(orgId, row.id);
  const previous = cachedAddresses(queryClient, orgId, [row.id]);

  const live = new Set(row.addresses.map((a) => a.address));
  const dropped = [...previous].filter((address) => !live.has(address));

  queryClient.setQueryData(detailKey, { data: row });
  queryClient.setQueryData(queryKeys.contacts.addresses(orgId, row.id), {
    data: row.addresses,
  });

  const gone = new Set(mergedIds);
  if (gone.size) {
    const moved: QueryKey[] = [
      queryKeys.leads.all(orgId),
      queryKeys.appointments.org(orgId),
      queryKeys.sessionRecordings.all(orgId),
    ];
    for (const queryKey of moved) {
      void queryClient.invalidateQueries({ queryKey });
    }
  }
  queryClient.setQueryData<{ data: ListedContact[] }>(
    queryKeys.contacts.all(orgId),
    (prev) => {
      if (!prev) return prev;
      const kept = prev.data.filter((c) => c.id !== row.id && !gone.has(c.id));
      // Appended rather than inserted in the query's `name` order: every
      // consumer sorts the list for itself (see routes/_auth/contacts/index.tsx),
      // and the next full read puts it back where the server wants it.
      return { data: [...kept, row] };
    },
  );

  for (const id of gone) {
    // Prefix match: the merged contact's addresses/lead/appointments/
    // conversations caches go with its detail.
    queryClient.removeQueries({
      queryKey: queryKeys.contacts.detail(orgId, id),
    });
  }

  for (const address of row.addresses) {
    queryClient.setQueryData(
      queryKeys.contacts.addressDetail(orgId, address.address),
      { data: address },
    );
    queryClient.setQueryData(
      queryKeys.contacts.byAddress(orgId, address.address),
      { data: { ...address, contact: row } },
    );
  }

  forgetAddresses(queryClient, orgId, dropped);
  setInstagramAddressOwners(
    queryClient,
    orgId,
    row.addresses
      .filter((a) => a.service === "instagram")
      .map((a) => a.address),
    { id: row.id, name: row.name, surname: row.surname },
  );
  setInstagramAddressOwners(queryClient, orgId, dropped, null);
}

/** The write above, for a mutation that reports only ids. */
async function putWrittenContactInCaches(
  queryClient: QueryClient,
  orgId: string,
  result: UpsertContactResult,
) {
  if (!result.contact_id) return;

  try {
    const row = await fetchContactRow(orgId, result.contact_id);
    putContactInCaches(queryClient, orgId, row, result.merged_contact_ids);
  } catch {
    // Only the read-back can fail here - the write itself already landed, and
    // the mutation has already reported success. Fall back to the blunt
    // refresh rather than leaving the caches on the pre-write contact.
    void queryClient.invalidateQueries({ queryKey: [orgId, "contacts"] });
    void queryClient.invalidateQueries({
      queryKey: [orgId, "contacts_addresses"],
    });
  }
}

/** The mirror image: contacts that no longer exist leave every cache they were
 *  in, and the addresses they held stop resolving to them. */
// The leads FK only nulls contact_id, so a person's leads must go first or
// they linger in the pipeline with no one attached.
async function deleteContactsWithLeads(orgId: string, ids: string[]) {
  await supabase
    .from("leads")
    .delete()
    .eq("organization_id", orgId)
    .in("contact_id", ids)
    .throwOnError();
  await supabase.from("contacts").delete().in("id", ids).throwOnError();
}

function dropContactsFromCaches(
  queryClient: QueryClient,
  orgId: OrgId,
  ids: string[],
) {
  const gone = new Set(ids);
  void updateCachedLeads(queryClient, orgId, (leads) =>
    leads.filter((l) => !l.contact_id || !gone.has(l.contact_id)),
  );
  void queryClient.invalidateQueries({
    queryKey: queryKeys.apiLeads.recent(orgId),
  });
  const addresses = cachedAddresses(queryClient, orgId, ids);

  for (const id of ids) {
    queryClient.removeQueries({
      queryKey: queryKeys.contacts.detail(orgId, id),
    });
  }
  queryClient.setQueryData<{ data: ListedContact[] }>(
    queryKeys.contacts.all(orgId),
    (list) => list && { data: list.data.filter((c) => !gone.has(c.id)) },
  );

  forgetAddresses(queryClient, orgId, [...addresses]);
  setInstagramAddressOwners(queryClient, orgId, [...addresses], null);
}

/** A member tried to use an address of a contact they do not look after. The
 *  server says nothing else about that contact. */
export const isAssignedToOther = (error: unknown) =>
  (error as Error | null)?.message === "contact_assigned_to_other";

/** One contact-write path for every source - see `public.upsert_contact`. */
export type UpsertContactResult = {
  action: "created" | "updated" | "merged" | "skipped";
  contact_id: string | null;
  merged_contact_ids: string[];
  addresses_linked: { service: string; address: string }[];
  conflicts: AddressConflict[];
};

export function useContactAddress(address: string | null | undefined) {
  const userId = useBoundStore((state) => state.ui.user?.id);
  const orgId = useBoundStore((state) => state.ui.activeOrgId);

  return useQuery({
    queryKey: queryKeys.contacts.addressDetail(orgId, address),
    queryFn: async () =>
      await supabase
        .from("contacts_addresses")
        .select("*")
        .eq("organization_id", orgId!)
        .eq("address", address!)
        .single()
        .throwOnError(),
    enabled: !!userId && !!orgId && !!address,
    select: (data) => data.data,
    // The sidebar mounts one of these per visible row and the header/footer
    // two more; a contact row barely changes between opens, and every write
    // path below invalidates it. Without this each thread switch and every
    // scroll refetches the lot.
    staleTime: CONTACT_STALE_TIME,
  });
}

export function useContactByAddress(address: string | null | undefined) {
  const userId = useBoundStore((state) => state.ui.user?.id);
  const orgId = useBoundStore((state) => state.ui.activeOrgId);

  return useQuery({
    queryKey: queryKeys.contacts.byAddress(orgId, address),
    queryFn: async () =>
      await supabase
        .from("contacts_addresses")
        // The contact's OTHER addresses ride along: a WhatsApp thread needs
        // them to find the Instagram or Messenger row whose profile picture is
        // the best avatar this contact has (see `contactPicture`).
        .select("*, contact:contacts(*, addresses:contacts_addresses(*))")
        .eq("organization_id", orgId!)
        .eq("address", address!)
        .single()
        .throwOnError(),
    enabled: !!userId && !!orgId && !!address,
    select: (data) => data.data.contact as ContactWithAddressesRow | null,
    experimental_prefetchInRender: true,
    staleTime: CONTACT_STALE_TIME,
  });
}

const listedContacts = (orgId: string) =>
  supabase
    .from("contacts")
    .select(CONTACT_LIST_COLUMNS)
    .eq("organization_id", orgId)
    .order("created_at", { referencedTable: "addresses", ascending: true });

const asListed = (orgId: string, contacts: object[]) =>
  contacts.map((contact) => ({
    ...contact,
    organization_id: orgId,
  })) as ListedContact[];

const contactKey = (contact: ListedContact) => contact.id;

/** The order of the database, whatever the language of the browser. */
const NAME_ORDER = new Intl.Collator("en");

const contactSource = (orgId: string): ListSource<ListedContact> => ({
  keyOf: contactKey,

  fetchPage: async (page) => {
    const { data } = await listedContacts(orgId)
      .is("archived_at", null)
      .or(pastKey("id", page))
      .order("id", { ascending: page.ascending })
      .limit(page.limit)
      .throwOnError();
    return asListed(orgId, data);
  },

  fetchLastChange: async () => {
    const changes = await Promise.all(
      (["contacts", "contacts_addresses"] as const).map(async (table) => {
        const { data } = await supabase
          .from(table)
          .select("updated_at")
          .eq("organization_id", orgId)
          .order("updated_at", { ascending: false })
          .limit(1)
          .throwOnError();
        return data[0]?.updated_at ?? "";
      }),
    );
    return changes.sort().at(-1) || null;
  },

  fetchChanges: async (since, cached) => {
    const [changed, addresses] = await Promise.all([
      fetchAllPages(contactKey, async (page) => {
        const { data } = await listedContacts(orgId)
          .gt("updated_at", since)
          .or(pastKey("id", page))
          .order("id", { ascending: page.ascending })
          .limit(page.limit)
          .throwOnError();
        return asListed(orgId, data);
      }),
      fetchAllPages(
        (row: { address: string; contact_id: string | null }) => row.address,
        async (page) => {
          const { data } = await supabase
            .from("contacts_addresses")
            .select("address, contact_id")
            .eq("organization_id", orgId)
            .gt("updated_at", since)
            .or(pastKey("address", page))
            .order("address", { ascending: page.ascending })
            .limit(page.limit)
            .throwOnError();
          return data;
        },
      ),
    ]);

    // An address can change, or move between contacts, without its contacts
    // being written.
    const touched = new Set(addresses.map((a) => a.address));
    const affected = new Set([
      ...addresses.flatMap((a) => a.contact_id ?? []),
      ...cached
        .filter((c) => c.addresses.some((a) => touched.has(a.address)))
        .map(contactKey),
    ]);
    for (const contact of changed) affected.delete(contact.id);
    for (const ids of inChunks([...affected], CHUNK_SIZE)) {
      const { data } = await listedContacts(orgId).in("id", ids).throwOnError();
      changed.push(...asListed(orgId, data));
    }

    return {
      rows: changed.filter((c) => !c.archived_at),
      gone: changed.filter((c) => c.archived_at).map(contactKey),
    };
  },

  isComplete: async (contacts) => {
    const [people, addresses] = await Promise.all([
      supabase
        .from("contacts")
        .select("id", { count: "exact", head: true })
        .eq("organization_id", orgId)
        .is("archived_at", null)
        .throwOnError(),
      supabase
        .from("contacts_addresses")
        .select("address, contact:contacts!inner(id)", {
          count: "exact",
          head: true,
        })
        .eq("organization_id", orgId)
        .is("contact.archived_at", null)
        .throwOnError(),
    ]);
    return (
      people.count === contacts.length &&
      addresses.count ===
        contacts.reduce((n, contact) => n + contact.addresses.length, 0)
    );
  },

  // Pickers show the list in this order. Contacts without a name come last.
  compare: (a, b) =>
    a.name === null || b.name === null
      ? Number(a.name === null) - Number(b.name === null)
      : NAME_ORDER.compare(a.name, b.name),
});

export function useContacts({ load = true }: ListOptions = {}) {
  const userId = useBoundStore((state) => state.ui.user?.id);
  const orgId = useBoundStore((state) => state.ui.activeOrgId);
  const { data: me } = useCurrentAgent();
  const canReadChanges = isAdminRole(me?.extra?.role);
  const queryKey = queryKeys.contacts.all(orgId);

  return useQuery({
    queryKey,
    queryFn: async ({ client, signal }) => ({
      data: await readList(
        `${userId}:contacts:${orgId}`,
        contactSource(orgId!),
        canReadChanges
          ? client.getQueryData<{ data: ListedContact[] }>(queryKey)?.data
          : undefined,
        signal,
      ),
    }),
    enabled: ({ state }) =>
      !!userId && !!orgId && (load || state.data !== undefined),
    select: (data) => data.data,
    staleTime: CONTACT_STALE_TIME,
  });
}

export function useContact(id: string) {
  const userId = useBoundStore((state) => state.ui.user?.id);
  const orgId = useBoundStore((state) => state.ui.activeOrgId);

  return useQuery({
    queryKey: queryKeys.contacts.detail(orgId, id),
    queryFn: async () =>
      await supabase
        .from("contacts")
        .select("*, addresses:contacts_addresses(*)")
        .eq("id", id)
        .order("created_at", { referencedTable: "addresses", ascending: true })
        .single()
        .throwOnError(),
    enabled: !!userId && !!orgId && !!id,
    select: (data) => data.data as ContactWithAddressesRow,
    experimental_prefetchInRender: true,
    staleTime: CONTACT_STALE_TIME,
  });
}

export function useCreateContact() {
  const queryClient = useQueryClient();
  const orgId = useBoundStore((state) => state.ui.activeOrgId);
  const { data: org } = useCurrentOrganization();
  const isTherapy = org?.extra?.workspace_type === "therapy";

  return useMutation({
    mutationFn: async (
      data: ContactWithAddressesInsert & {
        tags?: string[] | null;
        email?: string | null;
        /** Stored as the contact's first note. */
        notes?: string | null;
        // No default, mirroring upsert_contact's own rule: every caller
        // names the strategy explicitly.
        strategy: "skip" | "merge";
      },
    ): Promise<UpsertContactResult> => {
      if (!orgId) throw new Error("No active organization");

      const { addresses, tags, email, strategy, ...contactData } = data;

      // Fold the single email field into the same address list phone/
      // instagram addresses go through, service-tagged so the normalization
      // below skips it (an email is not a phone number).
      const allAddresses = [
        ...addresses,
        ...(email?.trim()
          ? [{ address: email.trim(), service: "email" as const }]
          : []),
      ];

      // Only phone-based (whatsapp) addresses get normalized - instagram ids
      // are igsids and email addresses are addresses, neither are phone
      // numbers; normalizing them would corrupt the routing key.
      const p_addresses = allAddresses
        .filter((a) => Boolean(a.address))
        .map((a) => ({
          service: a.service ?? ("whatsapp" as const),
          address:
            a.service === "instagram" || a.service === "email"
              ? a.address!
              : normalizePhoneNumber(a.address!),
        }))
        .filter(
          (a, i, arr) => arr.findIndex((x) => x.address === a.address) === i,
        );

      const { data: result, error } = await supabase.rpc("upsert_contact", {
        p_organization_id: orgId,
        p_strategy: strategy,
        p_contact: {
          name: contactData.name ?? null,
          firstname: contactData.firstname ?? null,
          surname: contactData.surname ?? null,
          notes: isTherapy ? null : (contactData.notes ?? null),
          tags: tags ?? [],
        },
        p_addresses,
      });

      if (error) throw error;
      const written = result as unknown as UpsertContactResult;
      if (isTherapy && written.contact_id && contactData.notes?.trim()) {
        await addTherapyNote(written.contact_id, contactData.notes);
      }
      return written;
    },
    onSuccess: (result) => {
      if (orgId) void putWrittenContactInCaches(queryClient, orgId, result);
    },
  });
}

export function useUpdateContact() {
  const queryClient = useQueryClient();
  const orgId = useBoundStore((state) => state.ui.activeOrgId);

  return useMutation({
    mutationFn: async (
      data: ContactWithAddressesUpdate & {
        email?: string | null;
        strategy: "skip" | "merge";
      },
    ): Promise<UpsertContactResult> => {
      if (!orgId) throw new Error("No active organization");
      if (!data.id) throw new Error("No contact id");

      const {
        addresses: rawNewAddresses,
        email,
        strategy,
        id,
        ...newContact
      } = data;

      const cached = queryClient.getQueryData<{
        data: ContactWithAddressesRow;
      }>(queryKeys.contacts.detail(orgId, id));
      const oldAddresses = cached?.data?.addresses ?? [];
      const oldAddressesString = oldAddresses.map((a) => a.address);
      // A contact opened by URL can belong to another of the user's orgs than
      // the active one; upsert_contact rejects a contact outside the org it
      // is given, so write against the contact's own org.
      const contactOrgId = cached?.data?.organization_id ?? orgId;

      // Synthesize the single email field into the same addresses list the
      // phone/instagram useFieldArray rows go through, service-tagged so it
      // is never run through normalizePhoneNumber below. Clearing the field
      // (empty string) falls naturally into the toUnlink diff below, same as
      // removing a phone row - no special-casing needed.
      const rawAllAddresses = [
        ...rawNewAddresses,
        ...(email?.trim()
          ? [{ address: email.trim(), service: "email" as const }]
          : []),
      ];

      // Only phone-based (whatsapp) addresses get normalized. Instagram
      // addresses are igsids and email addresses are addresses, neither are
      // phone numbers - normalizing them would corrupt the routing key, so
      // pass them through untouched.
      const newAddresses = rawAllAddresses
        .filter((a) => Boolean(a.address))
        .map((a) => ({
          ...a,
          address:
            a.service === "instagram" || a.service === "email"
              ? a.address!
              : normalizePhoneNumber(a.address!),
        }));

      const newAddressesString = [
        ...new Set(newAddresses.map((a) => a.address) as string[]),
      ];

      // upsert_contact only ever links, so what was removed from the form is
      // unlinked first. The DB deletes an address no conversation refers to.
      const toUnlink = oldAddressesString.filter(
        (a) => !newAddressesString.includes(a),
      );

      if (toUnlink.length > 0) {
        await supabase
          .rpc("unlink_contact_addresses", {
            p_organization_id: contactOrgId,
            p_contact_id: id,
            p_addresses: toUnlink,
          })
          .throwOnError();
      }

      // Additions/changes route through the one write path, which resolves
      // ownership conflicts per `strategy` instead of silently stealing or
      // refusing the address.
      const p_addresses = newAddresses
        .filter((a) => !oldAddressesString.includes(a.address))
        .map((a) => ({
          service: a.service ?? ("whatsapp" as const),
          address: a.address,
        }));

      const { data: result, error } = await supabase.rpc("upsert_contact", {
        p_organization_id: contactOrgId,
        p_strategy: strategy,
        p_contact: {
          name: newContact.name ?? null,
          firstname: newContact.firstname ?? null,
          surname: newContact.surname ?? null,
          ...(newContact.tags !== undefined ? { tags: newContact.tags } : {}),
          ...(newContact.extra ? { extra: newContact.extra } : {}),
        },
        p_addresses,
        p_contact_id: id,
      });

      if (error) throw error;
      const upserted = result as unknown as UpsertContactResult;

      // A merge folds names with `better_name`, which keeps whatever the
      // survivor already had - and the survivor is the OLDER record, so
      // adding an address that arrived on a months-old stub keeps the stub's
      // pushname and drops the name this form is showing. The form's own
      // fields are what the user just pressed Update on, so restate them.
      // Notes and tags are left as the merge folded them: those genuinely
      // combine two records, a name does not.
      if (upserted.action === "merged" && upserted.contact_id) {
        await supabase
          .from("contacts")
          .update({
            name: newContact.name ?? null,
            firstname: newContact.firstname ?? null,
            surname: newContact.surname ?? null,
          })
          .eq("id", upserted.contact_id)
          .throwOnError();
      }

      return upserted;
    },
    onSuccess: (result) => {
      if (orgId) void putWrittenContactInCaches(queryClient, orgId, result);
    },
  });
}

/**
 * Attach one conversation address to an existing contact.
 *
 * The inbox shows a thread with no contact behind it whenever an address was
 * never linked - an Instagram DM from someone new, a WhatsApp number that
 * arrived before the contact existed. This is the "that's actually Nir" move:
 * the address joins the contact instead of the user retyping the person.
 *
 * Goes through `upsert_contact` with `strategy: 'merge'` rather than writing
 * `contacts_addresses.contact_id` directly, so an address that turns out to
 * belong to a second contact folds the two together (conversations included)
 * on the one write path, exactly as the contact form does.
 */
export function useLinkAddressToContact() {
  const queryClient = useQueryClient();
  const orgId = useBoundStore((state) => state.ui.activeOrgId);

  return useMutation({
    mutationFn: async ({
      contactId,
      service,
      address,
      keepName,
    }: {
      contactId: string;
      service: string;
      address: string;
      /**
       * Name to force onto the surviving contact when this call merges two
       * records. `upsert_contact` keeps the OLDER contact as the survivor and
       * `better_name` keeps the survivor's own name, so merging a long-lived
       * "@handle" stub into a person added yesterday would otherwise leave the
       * handle as the merged contact's name - the opposite of what "merge into
       * this contact" means to whoever picked it.
       */
      keepName?: { name: string | null; surname: string | null };
    }): Promise<UpsertContactResult> => {
      if (!orgId) throw new Error("No active organization");

      const { data, error } = await supabase.rpc("upsert_contact", {
        p_organization_id: orgId,
        p_strategy: "merge",
        // Nothing about the contact itself changes - this call exists to link
        // the address, and an empty payload leaves every field as it is
        // (`fold_contact_fields` fills blanks, it never blanks a value).
        p_contact: {},
        p_addresses: [{ service, address }],
        p_contact_id: contactId,
      });

      if (error) throw error;
      const result = data as unknown as UpsertContactResult;

      // Only when the survivor is not the contact the user picked: the merge
      // went the other way round, so restate the intended name.
      if (keepName && result.contact_id && result.contact_id !== contactId) {
        await supabase
          .from("contacts")
          .update({ name: keepName.name, surname: keepName.surname })
          .eq("id", result.contact_id)
          .throwOnError();
      }

      return result;
    },
    onSuccess: (result) => {
      if (orgId) void putWrittenContactInCaches(queryClient, orgId, result);
    },
  });
}

export function useDeleteContact() {
  const queryClient = useQueryClient();
  const orgId = useBoundStore((state) => state.ui.activeOrgId);

  return useMutation({
    mutationFn: async (id: string) => {
      if (!orgId) throw new Error("No active organization");

      await deleteContactsWithLeads(orgId, [id]);
    },
    onSuccess: (_data, id) => {
      dropContactsFromCaches(queryClient, orgId, [id]);
    },
  });
}

export function useDeleteContacts() {
  const queryClient = useQueryClient();
  const orgId = useBoundStore((state) => state.ui.activeOrgId);

  return useMutation({
    mutationFn: async (ids: string[]) => {
      if (!orgId) throw new Error("No active organization");
      if (!ids.length) return;

      for (const part of inChunks(ids, CHUNK_SIZE)) {
        await deleteContactsWithLeads(orgId, part);
      }
    },
    onSuccess: (_data, ids) => {
      dropContactsFromCaches(queryClient, orgId, ids);
    },
    // It can stop part way through.
    onError: () =>
      queryClient.invalidateQueries({ queryKey: [orgId, "contacts"] }),
  });
}

type ContactTags = Pick<ContactWithAddressesRow, "id" | "tags">;

async function writeTags(orgId: string, contacts: ContactTags[]) {
  const byTags = groupBy(contacts, (c) => JSON.stringify(c.tags));
  for (const same of byTags.values()) {
    for (const part of inChunks(same, CHUNK_SIZE)) {
      await supabase
        .from("contacts")
        .update({ tags: part[0].tags })
        .eq("organization_id", orgId)
        .in(
          "id",
          part.map((c) => c.id),
        )
        .throwOnError();
    }
  }
}

function putTagsInCaches(
  queryClient: QueryClient,
  orgId: OrgId,
  contacts: ContactTags[],
) {
  const tagsOf = new Map(contacts.map((c) => [c.id, c.tags]));
  queryClient.setQueryData<{ data: ListedContact[] }>(
    queryKeys.contacts.all(orgId),
    (list) =>
      list && {
        data: list.data.map((c) =>
          tagsOf.has(c.id) ? { ...c, tags: tagsOf.get(c.id)! } : c,
        ),
      },
  );
  for (const { id, tags } of contacts) {
    queryClient.setQueryData<{ data: ContactWithAddressesRow }>(
      queryKeys.contacts.detail(orgId, id),
      (detail) => detail && { data: { ...detail.data, tags } },
    );
  }
}

export type ContactAssignment = Pick<
  ContactWithAddressesRow,
  "id" | "assigned_to"
>;

function putAssigneesInCaches(
  queryClient: QueryClient,
  orgId: OrgId,
  contacts: ContactAssignment[],
) {
  const assigneeOf = new Map(contacts.map((c) => [c.id, c.assigned_to]));
  const assign = <C extends ContactAssignment>(contact: C): C =>
    assigneeOf.has(contact.id)
      ? { ...contact, assigned_to: assigneeOf.get(contact.id)! }
      : contact;

  queryClient.setQueryData<{ data: ListedContact[] }>(
    queryKeys.contacts.all(orgId),
    (list) => list && { data: list.data.map(assign) },
  );
  queryClient.setQueryData<ContactWithAddressesRow[]>(
    queryKeys.contacts.archived(orgId),
    (list) => list?.map(assign),
  );
  for (const { id } of contacts) {
    queryClient.setQueryData<{ data: ContactWithAddressesRow }>(
      queryKeys.contacts.detail(orgId, id),
      (detail) => detail && { data: assign(detail.data) },
    );
  }
  // The chat header reads the contact through its address.
  queryClient.setQueriesData<{
    data: { contact: ContactWithAddressesRow | null };
  }>(
    {
      queryKey: [orgId, "contacts_addresses"],
      predicate: ({ queryKey }) => queryKey[3] === "contact",
    },
    (address) =>
      address?.data?.contact && assigneeOf.has(address.data.contact.id)
        ? {
            data: { ...address.data, contact: assign(address.data.contact) },
          }
        : address,
  );
}

/** Assigns contacts, each to its own `assigned_to`; null follows the
 *  organization's default. A member loses the ones they hand over, so those
 *  leave the screen with their chats. */
export function useAssignContacts() {
  const queryClient = useQueryClient();
  const orgId = useBoundStore((state) => state.ui.activeOrgId);
  const { isAdmin, assigneeOf, me } = useAssignees();

  return useMutation({
    mutationFn: async (contacts: ContactAssignment[]) => {
      if (!orgId) throw new Error("No active organization");

      for (const same of groupBy(contacts, (c) =>
        String(c.assigned_to),
      ).values()) {
        for (const part of inChunks(same, CHUNK_SIZE)) {
          await supabase
            .rpc("assign_contacts", {
              p_organization_id: orgId,
              p_contact_ids: part.map((c) => c.id),
              p_assigned_to: part[0].assigned_to ?? undefined,
            })
            .throwOnError();
        }
      }

      const lost = isAdmin
        ? []
        : contacts.filter((c) => assigneeOf(c.assigned_to)?.id !== me?.id);
      return { lost, hasLost: lost.length > 0 };
    },
    onSuccess: ({ lost }, contacts) => {
      putAssigneesInCaches(queryClient, orgId, contacts);
      if (!lost.length) return;

      const ids = lost.map((c) => c.id);
      removeContactChats(queryClient, orgId, ids);
      if (orgId) forgetPatientChats(orgId, ids);
      dropContactsFromCaches(queryClient, orgId, ids);
    },
    // It can stop part way through.
    onError: () =>
      queryClient.invalidateQueries({ queryKey: [orgId, "contacts"] }),
  });
}

/** Where a customer lives. The rest of `extra` stays as it is. */
export function useSaveHomeAddress() {
  const queryClient = useQueryClient();
  const orgId = useBoundStore((state) => state.ui.activeOrgId);

  return useMutation({
    mutationFn: async ({
      contactId,
      city,
      street,
    }: {
      contactId: string;
      city: string;
      street: string;
    }) => {
      await supabase
        .from("contacts")
        .update({
          extra: { city: city.trim() || null, street: street.trim() || null },
        })
        .eq("id", contactId)
        .throwOnError();
      if (!orgId) return;
      const row = await fetchContactRow(orgId, contactId).catch(() => null);
      if (row) putContactInCaches(queryClient, orgId, row, []);
      else {
        await queryClient.invalidateQueries({ queryKey: [orgId, "contacts"] });
      }
    },
  });
}

/** Takes the chats of contacts out of the inbox, without deleting them. */
function removeContactChats(
  queryClient: QueryClient,
  orgId: OrgId,
  contactIds: string[],
) {
  const gone = new Set(contactIds);
  const addresses = new Set(
    queryClient
      .getQueriesData<{
        data: { address: string; contact: { id: string } | null };
      }>({
        queryKey: [orgId, "contacts_addresses"],
        predicate: ({ queryKey }) => queryKey[3] === "contact",
      })
      .flatMap(([, found]) =>
        found?.data?.contact && gone.has(found.data.contact.id)
          ? found.data.address
          : [],
      ),
  );
  for (const address of cachedAddresses(queryClient, orgId, contactIds)) {
    addresses.add(address);
  }

  const { conversations, removeThread } = useBoundStore.getState().chat;
  const keys = new Set(
    [...conversations.values()].flatMap((c) =>
      c.contact_address && addresses.has(c.contact_address) ? threadKey(c) : [],
    ),
  );
  for (const key of keys) {
    removeThread(key);
    queryClient.removeQueries({
      queryKey: queryKeys.conversations.thread(orgId, key),
    });
  }
  void queryClient.invalidateQueries({
    queryKey: [orgId, "conversations", "page"],
  });
}

/** Adds tags to many contacts and returns what the changed ones had before.
 *  Reads the tags again first: the cached ones can be minutes old, and writing
 *  them back would drop what someone else added. */
export function useAddContactTags() {
  const queryClient = useQueryClient();
  const orgId = useBoundStore((state) => state.ui.activeOrgId);

  return useMutation({
    mutationFn: async ({ ids, tags }: { ids: string[]; tags: string[] }) => {
      const before: ContactTags[] = [];
      for (const part of inChunks(ids, CHUNK_SIZE)) {
        const { data } = await supabase
          .from("contacts")
          .select("id, tags")
          .eq("organization_id", orgId!)
          .in("id", part)
          .throwOnError();
        before.push(
          ...data.filter((c) => tags.some((tag) => !c.tags?.includes(tag))),
        );
      }
      const after = before.map((c) => ({
        id: c.id,
        tags: [...new Set([...(c.tags ?? []), ...tags])],
      }));
      await writeTags(orgId!, after);
      putTagsInCaches(queryClient, orgId, after);
      return before;
    },
    onError: () =>
      queryClient.invalidateQueries({
        queryKey: queryKeys.contacts.all(orgId),
      }),
  });
}

/** Undo for `useAddContactTags`, given what it returned. */
export function useRestoreContactTags() {
  const queryClient = useQueryClient();
  const orgId = useBoundStore((state) => state.ui.activeOrgId);

  return useMutation({
    mutationFn: (before: ContactTags[]) => writeTags(orgId!, before),
    onSuccess: (_data, before) => putTagsInCaches(queryClient, orgId, before),
  });
}

export function useArchivedContacts(enabled: boolean) {
  const orgId = useBoundStore((state) => state.ui.activeOrgId);

  return useQuery({
    queryKey: queryKeys.contacts.archived(orgId),
    queryFn: async () => {
      const { data } = await supabase
        .from("contacts")
        .select("*, addresses:contacts_addresses(*)")
        .eq("organization_id", orgId!)
        .not("archived_at", "is", null)
        .order("name", { ascending: true })
        .throwOnError();
      return data as ContactWithAddressesRow[];
    },
    enabled: enabled && !!orgId,
  });
}

async function invokePatientAction(path: string, method: "POST" | "DELETE") {
  const result = await supabase.functions.invoke(
    `patient-data/patients/${path}`,
    { method },
  );
  if (result.error) await throwFunctionError(result.error);
}

/** A therapy practice's patients are archived rather than deleted, so their
 *  clinical records are kept; patient-data writes it to the audit log. */
export function useArchiveContacts() {
  const queryClient = useQueryClient();
  const orgId = useBoundStore((state) => state.ui.activeOrgId);

  return useMutation({
    mutationFn: async (ids: string[]) => {
      for (const id of ids) await invokePatientAction(`${id}/archive`, "POST");
    },
    // It can stop part way through.
    onError: () =>
      queryClient.invalidateQueries({ queryKey: [orgId, "contacts"] }),
    onSuccess: (_data, ids) => {
      if (orgId) forgetPatientChats(orgId, ids);
      const gone = new Set(ids);
      queryClient.setQueryData<{ data: ListedContact[] }>(
        queryKeys.contacts.all(orgId),
        (list) => list && { data: list.data.filter((c) => !gone.has(c.id)) },
      );
      for (const id of ids) {
        void queryClient.invalidateQueries({
          queryKey: queryKeys.contacts.detail(orgId, id),
          exact: true,
        });
      }
      void queryClient.invalidateQueries({
        queryKey: queryKeys.contacts.archived(orgId),
      });
    },
  });
}

export function useRestoreContacts() {
  const queryClient = useQueryClient();
  const orgId = useBoundStore((state) => state.ui.activeOrgId);

  return useMutation({
    mutationFn: async (ids: string[]) => {
      for (const id of ids) await invokePatientAction(`${id}/restore`, "POST");
    },
    onSuccess: () =>
      queryClient.invalidateQueries({
        queryKey: queryKeys.contacts.all(orgId),
      }),
  });
}

/** Erases the patient everywhere, S3 included. Owner or admin only. */
export function usePermanentlyDeleteContact() {
  const queryClient = useQueryClient();
  const orgId = useBoundStore((state) => state.ui.activeOrgId);

  return useMutation({
    mutationFn: (id: string) => invokePatientAction(id, "DELETE"),
    onSuccess: (_data, id) => {
      if (orgId) forgetPatientChats(orgId, [id]);
      dropContactsFromCaches(queryClient, orgId, [id]);
      void queryClient.invalidateQueries({
        queryKey: queryKeys.contacts.archived(orgId),
      });
    },
  });
}
