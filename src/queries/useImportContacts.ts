import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase, type ContactSource, type Json } from "@/supabase/client";
import useBoundStore from "@/stores/useBoundStore";
import { normalizePhoneNumber } from "@/utils/FormatUtils";
import { queryKeys } from "./queryKeys";
import { isAssignedToOther, type UpsertContactResult } from "./useContacts";
import type { LeadStart } from "./useLeads";

/** A single row already resolved against the chosen column mapping. */
export type ImportContactInput = {
  name: string | null;
  firstname: string | null;
  surname: string | null;
  /** Raw phone string from the file; normalized to E.164 on insert. */
  phone: string;
  email: string | null;
  /** Per-contact tags from the mapped column; unioned with the global tags. */
  tags: string[];
  source: ContactSource | null;
  campaign: string | null;
  ad: string | null;
};

export type ImportContactsArgs = {
  /** No default - every upsert_contact caller names it explicitly. */
  strategy: "skip" | "merge";
  contacts: ImportContactInput[];
  /** Tags applied to every imported / merged contact. */
  tags: string[];
  /** Null leaves everyone out of the process. */
  lead: LeadStart | null;
};

export type ImportContactsResult = {
  added: number;
  /** Rows that resolved onto an existing contact (merged or field-updated). */
  updated: number;
  /** Rows declined because `strategy` was 'skip' and the address collided. */
  skipped: number;
  /** Rows declined because the contact is another team member's. */
  taken: number;
  /** Rows whose `upsert_contact` call itself failed (network/validation). */
  failed: number;
  leadsOpened: number;
  /** People who were saved, but whose lead was not. */
  leadsFailed: number;
};

/** Live progress, updated as each individual row resolves. */
export type ImportProgress = {
  processed: number;
  total: number;
};

/** Max simultaneous `upsert_contact` calls in flight - bounded so a large
 * file never opens hundreds/thousands of concurrent connections, while still
 * keeping meaningful throughput (unlike a fully serial loop). */
const CONCURRENCY = 8;

/**
 * Run `items` through `worker` with at most `CONCURRENCY` in flight at once,
 * calling `onEach` as each individual item resolves (not per-batch) so
 * progress ticks smoothly rather than jumping in chunks.
 */
async function runPool<T, R>(
  items: T[],
  worker: (item: T) => Promise<R>,
  onEach: (result: R) => void,
): Promise<void> {
  let cursor = 0;

  async function runNext(): Promise<void> {
    while (cursor < items.length) {
      const i = cursor++;
      const result = await worker(items[i]);
      onEach(result);
    }
  }

  const workers = Array.from(
    { length: Math.min(CONCURRENCY, items.length) },
    () => runNext(),
  );
  await Promise.all(workers);
}

/**
 * Holds a row back until earlier rows with one of its addresses are saved.
 * Saved together, both would try to create the same contact and one would fail.
 */
function takeTurns() {
  const lastByAddress = new Map<string, Promise<unknown>>();

  return <R>(addresses: string[], save: () => Promise<R>): Promise<R> => {
    const earlier = addresses.flatMap((a) => lastByAddress.get(a) ?? []);
    const saved = Promise.all(earlier).then(save);
    for (const a of addresses) lastByAddress.set(a, saved);
    return saved;
  };
}

/** Leaves someone who already has a lead in their stage, and only fills in a
 *  campaign or an ad that is missing there. */
async function importLead(
  orgId: string,
  contactId: string,
  { toStage, fields, next }: LeadStart,
  { source, campaign, ad }: ImportContactInput,
): Promise<"opened" | undefined> {
  const { data } = await supabase
    .from("leads")
    .select("leadgen_id, campaign_id, ad_id")
    .eq("organization_id", orgId)
    .eq("contact_id", contactId)
    .is("merged_into", null)
    .not("pipeline", "is", null)
    .order("created_time", { ascending: false })
    .limit(1)
    .throwOnError();
  const [current] = data;

  if (current) {
    const missing = {
      ...(campaign && !current.campaign_id && { campaign_id: campaign }),
      ...(ad && !current.ad_id && { ad_id: ad }),
    };
    if (Object.keys(missing).length) {
      await supabase
        .from("leads")
        .update(missing)
        .eq("organization_id", orgId)
        .eq("leadgen_id", current.leadgen_id)
        .throwOnError();
    }
    return undefined;
  }

  await supabase
    .rpc("import_lead", {
      p_organization_id: orgId,
      p_contact_id: contactId,
      p_stage: toStage,
      p_fields: (fields ?? {}) as Json,
      p_next: (next ?? undefined) as Json,
      p_source: source ?? undefined,
      p_campaign: campaign ?? undefined,
      p_ad: ad ?? undefined,
    })
    .throwOnError();
  return "opened";
}

type RowOutcome =
  | { action: string; lead?: "opened" | "failed" }
  | { error: "taken" | "failed" };

/**
 * Bulk-import contacts from a parsed file through `upsert_contact` - the same
 * one write path every other contact-creating surface uses, so a duplicate
 * phone number is resolved by `strategy` instead of silently stealing the
 * address or creating an orphaned second contact.
 *
 * `p_contact_id` is always omitted (even for a client-detected duplicate):
 * `upsert_contact` discovers the address collision itself and, per
 * `strategy`, either skips the write or merges into the existing contact -
 * so a client-known dup and an RPC-discovered one are resolved identically,
 * without a separate "updates" batch.
 */
export function useImportContacts() {
  const queryClient = useQueryClient();
  const orgId = useBoundStore((state) => state.ui.activeOrgId);
  const [progress, setProgress] = useState<ImportProgress>({
    processed: 0,
    total: 0,
  });

  const mutation = useMutation({
    mutationFn: async ({
      strategy,
      contacts,
      tags,
      lead,
    }: ImportContactsArgs): Promise<ImportContactsResult> => {
      if (!orgId) throw new Error("No active organization");

      setProgress({ processed: 0, total: contacts.length });

      const result: ImportContactsResult = {
        added: 0,
        updated: 0,
        skipped: 0,
        taken: 0,
        failed: 0,
        leadsOpened: 0,
        leadsFailed: 0,
      };

      // The same person can be in the file twice.
      const started = new Set<string>();

      async function openLead(
        contactId: string | null,
        row: ImportContactInput,
      ) {
        if (!lead || !contactId || started.has(contactId)) return;
        started.add(contactId);
        try {
          return await importLead(orgId!, contactId, lead, row);
        } catch {
          return "failed";
        }
      }

      const inTurn = takeTurns();

      async function saveRow(
        c: ImportContactInput,
        p_addresses: { service: string; address: string }[],
      ): Promise<RowOutcome> {
        try {
          const contactTags = [...new Set([...tags, ...c.tags])];
          const { data, error } = await supabase.rpc("upsert_contact", {
            p_organization_id: orgId!,
            p_strategy: strategy,
            p_contact: {
              name: c.name,
              firstname: c.firstname,
              surname: c.surname,
              tags: contactTags,
            },
            p_addresses,
          });

          if (error) throw error;
          const { action, contact_id } = data as unknown as UpsertContactResult;
          if (action === "skipped") return { action };

          // Set after the contact exists: created with its source, an old lead
          // would start the automations meant for new leads from there.
          if (c.source && contact_id) {
            await supabase
              .from("contacts")
              .update({ source: c.source })
              .eq("organization_id", orgId!)
              .eq("id", contact_id)
              .eq("source", "manual")
              .throwOnError();
          }
          return { action, lead: await openLead(contact_id, c) };
        } catch (error) {
          // A single row's failure (network blip, RPC validation error)
          // must not abort the rest of the file - count it and move on.
          return { error: isAssignedToOther(error) ? "taken" : "failed" };
        }
      }

      await runPool<ImportContactInput, RowOutcome>(
        contacts,
        (c) => {
          const p_addresses = [
            {
              service: "whatsapp",
              address: normalizePhoneNumber(c.phone),
            },
            ...(c.email ? [{ service: "email", address: c.email }] : []),
          ];

          return inTurn(
            p_addresses.map((a) => a.address),
            () => saveRow(c, p_addresses),
          );
        },
        (outcome) => {
          if ("error" in outcome) result[outcome.error]++;
          else if (outcome.action === "skipped") result.skipped++;
          else if (outcome.action === "created") result.added++;
          else result.updated++; // 'updated' or 'merged'

          if ("lead" in outcome) {
            if (outcome.lead === "opened") result.leadsOpened++;
            if (outcome.lead === "failed") result.leadsFailed++;
          }

          setProgress((p) => ({ ...p, processed: p.processed + 1 }));
        },
      );

      return result;
    },
    // Rows are written one at a time, so a partial failure still leaves
    // earlier rows committed - invalidate on both outcomes so a retry (and
    // its duplicate detection) never works off a stale contacts cache.
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: [orgId, "contacts"] });
      void queryClient.invalidateQueries({
        queryKey: [orgId, "contacts_addresses"],
      });
      void queryClient.invalidateQueries({
        queryKey: queryKeys.leads.pipeline(orgId),
      });
    },
  });

  return { ...mutation, progress };
}
