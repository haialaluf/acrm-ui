# Claude Code Instructions

## UI

Read the README.md.

## API

Read the [Acrm API README](../acrm-api/README.md) for project context,
architecture, deployment, and **local development workflow** (database schema
changes, migrations, type generation).

## Code style — comments

The codebase currently has far too many comments; it is out of control and hard
to read. When writing or editing code:

- **Avoid comments.** Write code that explains itself through clear naming and
  structure instead.
- Add a comment **only when it is really needed** — a non-obvious "why", a
  workaround, a gotcha, a spec reference. Never comment on **what** the code
  plainly does.
- When you touch a file and see an existing comment that adds nothing, **delete
  it.** Leave the code cleaner than you found it.
- Do **not** remove comments that carry real meaning: `// @ui-divergence: …`
  tags, license headers, `eslint-disable`/`ts-expect-error` justifications, or
  TODO/FIXME notes.

## Key Conventions

- **Schema files** live in `../acrm-api/supabase/schemas/` — always edit
  these, never create tables directly via SQL queries or write migration files
  by hand.
- **`db_types.ts`** is auto-generated. Never edit manually. See "Syncing types"
  below.
- **Hand-written shared types** (message/status/extra/template types, e.g.
  `OrganizationExtra`, `MediaTypes`, `IncomingMessage`) are **mirrored** from
  the API's `_shared/types/*` into `src/supabase/types/*`. See "Syncing types"
  below.

## React Query — staleTime & invalidation

Queries in `src/queries/*` opt into a shared `staleTime` from
`src/queries/cacheConfig.ts` (`CONTACT_STALE_TIME`, `CONFIG_STALE_TIME`,
`STATIC_STALE_TIME`, `BILLING_STALE_TIME`, `REPORT_STALE_TIME`) so lists like the conversations
sidebar don't refetch on every render, scroll or window focus.

**The rule:** if a read has a non-zero `staleTime`, every `create` / `update` /
`delete` mutation that can change what it returns **must** `invalidateQueries`
its key. Prefer invalidating the shared **key prefix** (e.g. `[orgId,
"contacts"]` and `[orgId, "contacts_addresses"]`) over a single exact key, so a
row that appears under several queries is covered. `contacts` /
`contacts_addresses` get no realtime — a missed invalidation there shows stale
data for minutes.

When adding a query, either leave it at the default (stale immediately) or set a
`staleTime` **and** wire up its invalidations in the same change.

## Syncing types (API → UI)

The UI mirrors the API's types but cannot use them verbatim — it uses
extensionless imports, omits server-only deps and webhook/endpoint types it
never ingests, and intentionally diverges on a few fields. So a re-sync is
**paste → fix imports/prune → re-apply divergences**, never a blind copy.

- **`src/supabase/db_types.ts`** (DB-generated): the source of truth is the live
  DB. Regenerate in the API repo, then copy here — **but ensure the `billing`
  schema is included** (a bare `gen types` can default to public-only and
  silently drop it, breaking `useBilling`). When unsure, prefer the API repo's
  checked-in `_shared/db_types.ts` only if it carries `billing`; otherwise keep
  the existing copy. IG/feature work that only touches `extra` JSON columns
  needs no regen.
- **`src/supabase/types/*`** mirror `../acrm-api/supabase/functions/_shared/types/*`:
  - Each intentional difference is tagged inline with `// @ui-divergence: …`.
    Preserve these across a paste — do **not** let an API paste overwrite them.
  - Pure UI-only additions (no API counterpart) live in `types/ui_types.ts`,
    which is never overwritten by a paste.
  - `types/database_types.ts` is UI-bespoke (typed `Database` wrapper, strict
    agent rows) — not mirrored.
- **Run `npm run types:sync-check`** (`scripts/check-type-sync.sh`) to list
  every `@ui-divergence` tag and show a normalized diff of each mirrored file vs
  the API source — this is how you find drift and the exact lines to re-apply
  after a paste.
- After any sync: `npm run build` (tsc) + `npm run lint` must stay green.
