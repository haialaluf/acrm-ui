import { useMemo, useRef, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import {
  Check,
  Loader2,
  Sparkles,
  TriangleAlert,
  Upload,
  X,
} from "lucide-react";
import ChoiceCard from "@/components/builder/ChoiceCard";
import { Select } from "@/components/builder/Fields";
import StepsHeader from "@/components/builder/StepsHeader";
import SectionBody from "@/components/SectionBody";
import DataTable from "@/components/table/DataTable";
import HeaderButton from "@/components/HeaderButton";
import { Btn } from "@/components/leads/LeadBits";
import ContactTagSelect from "@/components/ContactTagSelect";
import NewLeadFields from "@/components/leads/NewLeadFields";
import { useNewLead } from "@/components/leads/useNewLead";
import { useTranslation } from "@/hooks/useTranslation";
import { useWorkspace } from "@/hooks/useWorkspace";
import { useContacts } from "@/queries/useContacts";
import {
  useImportContacts,
  type ImportContactsResult,
} from "@/queries/useImportContacts";
import {
  EmptyFileError,
  parseContactsFile,
  PREVIEW_ROWS,
  UnsupportedFileError,
  type ParsedFile,
} from "@/utils/parseContactsFile";
import { isValidPhoneNumber, normalizePhoneNumber } from "@/utils/FormatUtils";
import {
  AD_COLUMN,
  CAMPAIGN_COLUMN,
  findColumn,
  SOURCE_COLUMN,
  stripIdPrefix,
} from "@/utils/leadOrigin";
import type { ContactSource } from "@/supabase/client";
import { checkEmail } from "@/utils/emailValidation";
import { fill } from "@/utils/fill";
import Radio from "@/components/bulkSend/Radio";
import ImportOrigin, {
  sourceOf,
  type SourceChoices,
  type SourceFrom,
} from "@/components/contacts/ImportOrigin";
import RemovedBadge from "@/components/contacts/RemovedBadge";

export const Route = createFileRoute("/_auth/contacts/import")({
  component: ImportContacts,
});

type ImportState = "pick" | "uploaded" | "importing" | "done";
type RowStatus = "ok" | "err" | "dup";
const ROW_COLORS: Record<RowStatus, string> = {
  ok: "",
  err: "bg-destructive/6",
  dup: "bg-warning/8",
};
type Mapping = {
  name: number | null;
  firstname: number | null;
  surname: number | null;
  phone: number | null;
  email: number | null;
  tags: number | null;
  campaign: number | null;
  ad: number | null;
};
const NO_MAPPING: Mapping = {
  name: null,
  firstname: null,
  surname: null,
  phone: null,
  email: null,
  tags: null,
  campaign: null,
  ad: null,
};

/** A parsed row resolved against the chosen column mapping. */
type ResolvedRow = {
  status: RowStatus;
  name: string;
  firstname: string;
  surname: string;
  phone: string;
  /** Validated and normalized, or "" when the file's value was unusable. */
  email: string;
  /** True when a value WAS present in the file and we dropped it. */
  emailDropped: boolean;
  /** Per-contact tags parsed from the mapped column (merged with global tags). */
  tags: string[];
  source?: ContactSource;
  campaign: string;
  ad: string;
  /** Existing contact this row duplicates, when status === "dup". */
  existing?: ExistingContact;
};

type ExistingContact = {
  id: string;
  name: string | null;
  tags: string[];
  removed: boolean;
};

const NAME_RE = /^(full[ _]?name|name|nombre|first ?name|nombres?|שם)/i;
const FIRSTNAME_RE =
  /^(first[ _]?name|given[ _]?name|forename|nombre de pila|שם פרטי)/i;
const SURNAME_RE = /surname|apellidos?|last ?name|family ?name|משפחה/i;
const PHONE_RE = /phone|mobile|tel|tel[eé]fono|טלפון|נייד/i;
const EMAIL_RE = /mail|correo|email|אימייל|דואר אלקטרוני/i;
const TAGS_RE = /tags?|etiquetas?|labels?|categor|תגית|תגיות|תווית/i;

/**
 * Meta's Lead Ads export tags typed values with a short prefix - `p:` on
 * `phone_number`, like `l:` on ids. It is not part of the number, and the phone
 * validator (rightly) rejects any letter, so strip it before validating.
 */
function stripPhonePrefix(cell: string): string {
  return cell.trim().replace(/^p:/i, "");
}

function detect(headers: string[], re: RegExp): number | null {
  const i = headers.findIndex((h) => re.test(h));
  return i === -1 ? null : i;
}

/** Split a mapped tags cell (comma / semicolon / newline separated) into tags. */
function parseTags(cell: string): string[] {
  return cell
    .split(/[,;\n]/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function ImportContacts() {
  const { translate: t } = useTranslation();
  const navigate = useNavigate();
  const { data: contacts } = useContacts();
  const importContacts = useImportContacts();
  const { isTherapy } = useWorkspace();
  const lead = useNewLead();

  const [state, setState] = useState<ImportState>("pick");
  const [file, setFile] = useState<ParsedFile | null>(null);
  const [mapping, setMapping] = useState<Mapping>(NO_MAPPING);
  const [sourceFrom, setSourceFrom] = useState<SourceFrom>(null);
  const [sourceChoices, setSourceChoices] = useState<SourceChoices>({});
  const [tags, setTags] = useState<string[]>([]);
  const [strategy, setStrategy] = useState<"skip" | "merge">("skip");
  const [parseError, setParseError] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [result, setResult] = useState<ImportContactsResult | null>(null);
  // Counted when the import starts: once it is over, `counts.dup` also finds
  // the contacts it has just added.
  const [skippedDuplicates, setSkippedDuplicates] = useState(0);

  // Real progress reported by the mutation as each batch resolves.
  const { processed, total } = importContacts.progress;
  const progress = total ? Math.round((processed / total) * 100) : 0;

  // Existing phone numbers (stored normalized in the DB) → contact, for dup checks.
  const existingByPhone = useMemo(() => {
    const map = new Map<string, ExistingContact>();
    for (const contact of contacts ?? []) {
      const tagList = (contact as { tags?: string[] | null }).tags ?? [];
      for (const addr of contact.addresses ?? []) {
        if (addr.address)
          map.set(addr.address, {
            id: contact.id,
            name: contact.name,
            tags: tagList,
            removed: contact.status === "removed",
          });
      }
    }
    return map;
  }, [contacts]);

  // Classify every row against the current mapping (recomputes when the user
  // overrides a column). Required fields: name + phone.
  const rows = useMemo<ResolvedRow[]>(() => {
    if (!file) return [];
    return file.allRows.map((row) => {
      const name = mapping.name != null ? (row[mapping.name] ?? "").trim() : "";
      const firstname =
        mapping.firstname != null ? (row[mapping.firstname] ?? "").trim() : "";
      const surname =
        mapping.surname != null ? (row[mapping.surname] ?? "").trim() : "";
      const phone =
        mapping.phone != null ? stripPhonePrefix(row[mapping.phone] ?? "") : "";
      const rawEmail =
        mapping.email != null ? (row[mapping.email] ?? "").trim() : "";
      // An unusable address does not fail the row - the contact and phone are
      // still perfectly good, and rejecting the lot would lose real people over
      // one bad cell. The email alone is dropped, and counted so the summary can
      // say so rather than silently importing fewer addresses than the file had.
      const emailCheck = checkEmail(rawEmail);
      const email = emailCheck.ok ? (emailCheck.email ?? "") : "";
      const emailDropped = !!rawEmail && !emailCheck.ok;
      const tags =
        mapping.tags != null ? parseTags(row[mapping.tags] ?? "") : [];

      const cellOf = (column: number | null) =>
        column === null ? "" : stripIdPrefix(row[column] ?? "");
      const sourceCell =
        sourceFrom && "column" in sourceFrom ? row[sourceFrom.column] : "";

      const isValid = !!name && !!phone && isValidPhoneNumber(phone);
      const existing = isValid
        ? existingByPhone.get(normalizePhoneNumber(phone))
        : undefined;

      return {
        status: !isValid ? "err" : existing ? "dup" : "ok",
        name,
        firstname,
        surname,
        phone,
        email,
        emailDropped,
        tags,
        source:
          sourceFrom && "all" in sourceFrom
            ? sourceFrom.all
            : sourceCell
              ? sourceOf(sourceCell, sourceChoices)
              : undefined,
        campaign: cellOf(mapping.campaign),
        ad: cellOf(mapping.ad),
        existing,
      };
    });
  }, [file, mapping, existingByPhone, sourceFrom, sourceChoices]);

  // Rows shown in the preview table: error rows first (wherever they appear in
  // the file), then the rest in original order, capped at PREVIEW_ROWS.
  const previewRows = useMemo(() => {
    if (!file) return [];
    return file.allRows
      .map((cells, i) => ({
        cells,
        status: rows[i]?.status ?? "ok",
        existing: rows[i]?.existing,
      }))
      .sort(
        (a, b) => (a.status === "err" ? 0 : 1) - (b.status === "err" ? 0 : 1),
      )
      .slice(0, PREVIEW_ROWS);
  }, [file, rows]);

  const counts = useMemo(() => {
    let ok = 0,
      err = 0,
      dup = 0,
      removed = 0,
      emailDropped = 0;
    for (const r of rows) {
      if (r.status === "ok") ok++;
      else if (r.status === "err") err++;
      else dup++;
      if (r.existing?.removed) removed++;
      // Counted across every status, including rows that will not be imported:
      // it describes the file, not the outcome.
      if (r.emailDropped) emailDropped++;
    }
    return { ok, err, dup, removed, emailDropped, total: rows.length };
  }, [rows]);

  const importableCount =
    strategy === "skip" ? counts.ok : counts.ok + counts.dup;
  const mappingReady = mapping.name != null && mapping.phone != null;

  function resetToPick() {
    setFile(null);
    setTags([]);
    lead.reset();
    setResult(null);
    setParseError(null);
    setImportError(null);
    setMapping(NO_MAPPING);
    setSourceFrom(null);
    setSourceChoices({});
    setState("pick");
  }

  async function handleFile(picked: File | undefined) {
    if (!picked) return;
    setParseError(null);
    try {
      const parsed = await parseContactsFile(picked);
      const campaign = findColumn(parsed.headers, CAMPAIGN_COLUMN);
      const ad = findColumn(parsed.headers, AD_COLUMN);
      const source = findColumn(parsed.headers, SOURCE_COLUMN);
      const rest = parsed.headers.map((h, i) =>
        i === campaign || i === ad ? "" : h,
      );
      setMapping({
        campaign,
        ad,
        name: detect(rest, NAME_RE),
        firstname: detect(parsed.headers, FIRSTNAME_RE),
        surname: detect(parsed.headers, SURNAME_RE),
        phone: detect(parsed.headers, PHONE_RE),
        email: detect(parsed.headers, EMAIL_RE),
        tags: detect(parsed.headers, TAGS_RE),
      });
      setSourceFrom(source === null ? null : { column: source });
      setFile(parsed);
      setState("uploaded");
    } catch (e) {
      if (e instanceof UnsupportedFileError) {
        setParseError(t("Unsupported file format. Use CSV or Excel."));
      } else if (e instanceof EmptyFileError) {
        setParseError(t("The file is empty"));
      } else {
        setParseError(t("Could not read the file"));
      }
    }
  }

  function startImport() {
    const start = lead.collect();
    if (start === undefined) return;

    // Every "ok" row always goes through upsert_contact. A known "dup" row
    // is only sent when strategy is 'merge' - under 'skip' it would just be
    // a wasted round trip guaranteed to come back skipped, so it's excluded
    // client-side, mirroring `importableCount` above.
    const importRows = rows.filter(
      (r) => r.status === "ok" || (r.status === "dup" && strategy === "merge"),
    );

    setState("importing");
    setImportError(null);
    setSkippedDuplicates(strategy === "skip" ? counts.dup : 0);

    importContacts.mutate(
      {
        strategy,
        contacts: importRows.map((r) => ({
          name: r.name || null,
          firstname: r.firstname || null,
          surname: r.surname || null,
          phone: r.phone,
          email: r.email || null,
          tags: r.tags,
          source: r.source ?? null,
          campaign: r.campaign || null,
          ad: r.ad || null,
        })),
        tags,
        lead: start,
      },
      {
        onSuccess: (res) => {
          setResult(res);
          // Let the bar reach 100% before flipping to the done screen.
          setTimeout(() => setState("done"), 350);
        },
        onError: () => {
          setImportError(t("Could not import contacts. Please try again."));
          setState("uploaded");
        },
      },
    );
  }

  const leadLabel = isTherapy ? t("Open inquiries") : t("Add as leads");
  const needsLead =
    !!lead.stage &&
    !lead.isOn &&
    (mapping.campaign !== null || mapping.ad !== null);
  const handledDuplicates =
    strategy === "skip" ? skippedDuplicates : (result?.updated ?? 0);

  return (
    <>
      <StepsHeader
        title={t("Import contacts")}
        steps={[
          { id: "file", label: t("File") },
          { id: "details", label: t("Details") },
          { id: "summary", label: t("Summary") },
        ]}
        current={
          state === "pick"
            ? "file"
            : state === "uploaded"
              ? "details"
              : "summary"
        }
        onDelete={state === "uploaded" ? resetToPick : undefined}
        action={
          state === "uploaded" ? (
            <HeaderButton
              label={fill(t, "Import {n} contacts", { n: importableCount })}
              onClick={startImport}
              invalid={importableCount === 0 || !mappingReady}
            />
          ) : state === "done" ? (
            <>
              <Btn onClick={resetToPick}>{t("Import another file")}</Btn>
              <HeaderButton
                label={t("Done")}
                onClick={() => void navigate({ to: "/contacts" })}
              />
            </>
          ) : undefined
        }
      />

      <SectionBody>
        <div className="flex flex-col gap-[20px] px-[10px] pb-[10px]">
          {/* ─────────── PICK ─────────── */}
          {state === "pick" && (
            <>
              <p>
                {t(
                  "Import a list of contacts from a CSV or Excel file. The system will automatically detect the file structure - name, phone, email and source. All imported contacts will receive the tags you choose.",
                )}
              </p>
              <DropZone onPick={handleFile} t={t} />
              {parseError && (
                <div
                  className="flex items-start gap-2 rounded-xl px-3 py-2 text-[13px]"
                  style={{
                    background: "oklch(from var(--warning) l c h / 0.1)",
                    color: "oklch(from var(--warning) calc(l - 0.27) c h)",
                  }}
                >
                  <TriangleAlert className="w-4 h-4 mt-[1px] shrink-0" />
                  <span>{parseError}</span>
                </div>
              )}
            </>
          )}

          {/* ─────────── UPLOADED ─────────── */}
          {state === "uploaded" && file && (
            <div className="flex flex-col gap-[20px] import-animate-in">
              <FileCard file={file} onRemove={resetToPick} t={t} />

              <ValidationBanner
                counts={counts}
                strategy={strategy}
                importable={importableCount}
                t={t}
              />

              {importError && (
                <div
                  className="flex items-start gap-2 rounded-xl px-3 py-2 text-[13px]"
                  style={{
                    background: "oklch(from var(--destructive) l c h / 0.1)",
                    color: "var(--destructive)",
                  }}
                >
                  <TriangleAlert className="w-4 h-4 mt-[1px] shrink-0" />
                  <span>{importError}</span>
                </div>
              )}

              {/* Preview */}
              <div className="flex flex-col gap-2">
                <div className="flex items-baseline justify-between">
                  <div className="label" style={{ margin: 0 }}>
                    {t("Preview")}
                  </div>
                  <div className="text-[12px] text-muted-foreground">
                    {fill(t, "{n} of {m} rows", {
                      n: previewRows.length,
                      m: file.rows,
                    })}
                  </div>
                </div>
                <DataTable
                  key={file.filename}
                  className="max-h-[260px] rounded-xl border border-border"
                  rows={previewRows}
                  rowKey={(_, i) => i}
                  rowClassName={({ status }) => ROW_COLORS[status]}
                  columns={[
                    {
                      id: "status",
                      width: 44,
                      cell: ({ status, existing }) =>
                        status === "err" ? (
                          <span className="row-tag err">!</span>
                        ) : status === "dup" ? (
                          <span
                            className="row-tag dup"
                            title={
                              fill(t, "Duplicate of {name}", {
                                name: existing?.name || t("existing contact"),
                              }) +
                              (existing?.removed
                                ? ` · ${t("This contact asked to be removed")}`
                                : "")
                            }
                          >
                            ⎘
                          </span>
                        ) : (
                          <span className="row-tag ok">✓</span>
                        ),
                    },
                    ...file.headers.map((header, i) => ({
                      id: String(i),
                      label: (
                        <span
                          className="flex items-center gap-1"
                          title={header}
                        >
                          <span className="truncate">{header}</span>
                          <FieldRoleChip
                            mapping={mapping}
                            sourceColumn={
                              sourceFrom && "column" in sourceFrom
                                ? sourceFrom.column
                                : null
                            }
                            idx={i}
                            t={t}
                          />
                        </span>
                      ),
                      grow: 1,
                      minWidth: previewWidth([
                        header,
                        ...previewRows.map(({ cells }) => cells[i] ?? ""),
                      ]),
                      dir: i === mapping.phone ? ("ltr" as const) : undefined,
                      cell: ({ cells }: { cells: string[] }) =>
                        cells[i] || (
                          <span className="text-muted-foreground">-</span>
                        ),
                    })),
                  ]}
                />
              </div>

              <div className="h-px" style={{ background: "var(--border)" }} />

              {/* Detected fields */}
              <div className="flex flex-col gap-3">
                <div className="flex items-center gap-2">
                  <div className="label" style={{ margin: 0 }}>
                    {t("Automatically detected fields")}
                  </div>
                  <span className="row-tag ok shrink-0 whitespace-nowrap">
                    ✓ AI
                  </span>
                </div>
                <div className="text-[12px] -mt-1 text-muted-foreground">
                  {t(
                    "You can change the mapping if something was detected incorrectly",
                  )}
                </div>
                <div className="grid grid-cols-[100px_1fr] gap-x-3 gap-y-2 items-center">
                  {(
                    [
                      { key: "name", label: t("Name"), required: true },
                      {
                        key: "firstname",
                        label: t("First name"),
                        required: false,
                      },
                      {
                        key: "surname",
                        label: t("Last name"),
                        required: false,
                      },
                      { key: "phone", label: t("Phone"), required: true },
                      { key: "email", label: t("Email"), required: false },
                      { key: "tags", label: t("Tags"), required: false },
                    ] as const
                  ).map((f) => (
                    <FieldMapRow
                      key={f.key}
                      label={f.label}
                      required={f.required}
                      headers={file.headers}
                      value={mapping[f.key]}
                      onChange={(v) =>
                        setMapping((m) => ({ ...m, [f.key]: v }))
                      }
                      noneLabel={t("- None -")}
                    />
                  ))}
                </div>
              </div>

              <div className="h-px" style={{ background: "var(--border)" }} />

              <div className="flex flex-col gap-3">
                <div className="label" style={{ margin: 0 }}>
                  {t("Where they came from")}
                </div>
                <div className="text-[12px] -mt-1 text-muted-foreground">
                  {t("Used in the contact filters and on the dashboard")}
                </div>
                <div className="grid grid-cols-[100px_1fr] gap-x-3 gap-y-2 items-center">
                  <ImportOrigin
                    headers={file.headers}
                    rows={file.allRows}
                    from={sourceFrom}
                    onFrom={(from) => {
                      setSourceFrom(from);
                      setSourceChoices({});
                    }}
                    choices={sourceChoices}
                    onChoices={setSourceChoices}
                  />
                  {lead.stage &&
                    (
                      [
                        { key: "campaign", label: t("Campaign") },
                        { key: "ad", label: t("Ad") },
                      ] as const
                    ).map((f) => (
                      <FieldMapRow
                        key={f.key}
                        label={f.label}
                        required={false}
                        headers={file.headers}
                        value={mapping[f.key]}
                        onChange={(v) =>
                          setMapping((m) => ({ ...m, [f.key]: v }))
                        }
                        noneLabel={t("- None -")}
                      />
                    ))}
                </div>
                {needsLead && (
                  <div className="text-[12px] text-warning-strong">
                    {fill(
                      t,
                      "Campaign and ad are kept on the lead. To save them, turn on “{option}” below.",
                      { option: leadLabel },
                    )}
                  </div>
                )}
              </div>

              <div className="h-px" style={{ background: "var(--border)" }} />

              {/* Tags */}
              <div className="flex flex-col">
                <div className="label">
                  {t("Tags that will be applied to all contacts")}
                </div>
                <ContactTagSelect value={tags} onChange={setTags} />
                <div className="text-[12px] mt-2 text-muted-foreground">
                  {t(
                    "Press Enter or comma to add a tag · you can choose from existing tags",
                  )}
                </div>
              </div>

              {lead.stage && (
                <div className="h-px" style={{ background: "var(--border)" }} />
              )}

              <NewLeadFields
                lead={lead}
                label={leadLabel}
                hint={`${t("They start in the stage you choose")}. ${t("Anyone already in the process stays in their stage")}.`}
              />

              <div className="h-px" style={{ background: "var(--border)" }} />

              {/* Options */}
              <div className="flex flex-col gap-3">
                <div className="label" style={{ margin: 0 }}>
                  {t("Duplicate phone numbers")}
                </div>
                <ChoiceCard
                  isDense
                  icon={<Radio checked={strategy === "skip"} />}
                  title={t("Skip duplicates")}
                  description={t(
                    "Contacts with a phone number that already exists will be skipped",
                  )}
                  isSelected={strategy === "skip"}
                  onClick={() => setStrategy("skip")}
                />
                <ChoiceCard
                  isDense
                  icon={<Radio checked={strategy === "merge"} />}
                  title={t("Merge into existing")}
                  description={t(
                    "Contacts with a phone number that already exists will be merged into the existing contact - filling in blanks, adding the email and the new tags, without overwriting anything",
                  )}
                  isSelected={strategy === "merge"}
                  onClick={() => setStrategy("merge")}
                />
              </div>
            </div>
          )}

          {/* ─────────── IMPORTING ─────────── */}
          {state === "importing" && (
            <div className="flex flex-col gap-5 import-animate-in mt-[40px]">
              <div className="flex flex-col items-center gap-3 text-center">
                <div
                  className="rounded-full p-4"
                  style={{
                    background: "oklch(from var(--primary) l c h / 0.1)",
                  }}
                >
                  <Loader2
                    className="w-8 h-8 animate-spin"
                    style={{ color: "var(--primary)" }}
                  />
                </div>
                <div className="text-[18px]">{t("Importing contacts…")}</div>
                <div className="text-[14px] text-muted-foreground">
                  {fill(t, "{n} of {m}", {
                    n: processed,
                    m: total || importableCount,
                  })}
                </div>
              </div>
              <div className="px-[30px]">
                <div className="progress-track">
                  <div
                    className="progress-fill"
                    style={{ width: `${progress}%` }}
                  />
                </div>
              </div>
            </div>
          )}

          {/* ─────────── DONE ─────────── */}
          {state === "done" && (
            <div className="flex flex-col gap-5 import-animate-in">
              <div className="flex flex-col items-center gap-3 text-center mt-[24px]">
                <div
                  className="rounded-full p-4"
                  style={{
                    background: "oklch(from var(--success) l c h / 0.12)",
                  }}
                >
                  <Check
                    className="w-8 h-8"
                    style={{
                      color: "oklch(from var(--success) calc(l - 0.1) c h)",
                    }}
                    strokeWidth={2.5}
                  />
                </div>
                <div className="text-[20px]">{t("Import completed")}</div>
                <div
                  className="text-[14px] text-muted-foreground leading-relaxed"
                  style={{ maxWidth: 320 }}
                >
                  {result?.added
                    ? fill(t, "{n} new contacts added to your list.", {
                        n: result.added,
                      })
                    : t("No new contacts were added.")}
                </div>
              </div>

              <div
                className="flex flex-col gap-2"
                style={{
                  background: "var(--card)",
                  border: "1px solid var(--border)",
                  borderRadius: 12,
                  padding: 14,
                }}
              >
                <SummaryRow
                  label={t("Added")}
                  accent="ok"
                  value={result?.added ?? 0}
                />
                {(result?.leadsOpened ?? 0) > 0 && (
                  <SummaryRow
                    label={fill(t, "Added to {stage}", {
                      stage: lead.stage?.name ?? "",
                    })}
                    accent="ok"
                    value={result?.leadsOpened ?? 0}
                  />
                )}
                {(result?.leadsFailed ?? 0) > 0 && (
                  <SummaryRow
                    label={t("Saved, but not added to the process")}
                    accent="err"
                    value={result?.leadsFailed ?? 0}
                  />
                )}
                {handledDuplicates > 0 && (
                  <SummaryRow
                    label={
                      strategy === "skip"
                        ? t("Duplicates (skipped)")
                        : t("Duplicates (merged)")
                    }
                    accent="dup"
                    value={handledDuplicates}
                  />
                )}
                {counts.err > 0 && (
                  <SummaryRow
                    label={t("Errors (not imported)")}
                    accent="err"
                    value={counts.err}
                  />
                )}
                {/* A conflict the RPC discovered at write time - not one the
                    file-level dup check already knew about (those are counted
                    above, and under 'skip' never even reach the RPC). A
                    silent skip must never look like success. */}
                {(result?.skipped ?? 0) > 0 && (
                  <SummaryRow
                    label={t("Skipped (address already in use)")}
                    accent="dup"
                    value={result?.skipped ?? 0}
                  />
                )}
                {(result?.taken ?? 0) > 0 && (
                  <SummaryRow
                    label={t("Already assigned to another team member")}
                    accent="dup"
                    value={result?.taken ?? 0}
                  />
                )}
                {(result?.failed ?? 0) > 0 && (
                  <SummaryRow
                    label={t("Failed to import")}
                    accent="err"
                    value={result?.failed ?? 0}
                  />
                )}
                {/* The contact was imported; only the address was dropped. Said
                    out loud because the alternative is importing fewer email
                    addresses than the file contained and nobody noticing until
                    a campaign reaches half the list. */}
                {counts.emailDropped > 0 && (
                  <SummaryRow
                    label={t("Invalid emails (contact kept)")}
                    accent="dup"
                    value={counts.emailDropped}
                  />
                )}
                <div className="flex justify-between items-start text-[14px]">
                  <span className="text-muted-foreground">
                    {t("Tags applied")}
                  </span>
                  {tags.length === 0 ? (
                    <span className="text-muted-foreground">{t("none")}</span>
                  ) : (
                    <div
                      className="flex flex-wrap gap-1 justify-end"
                      style={{ maxWidth: "70%" }}
                    >
                      {tags.map((tag) => (
                        <span
                          key={tag}
                          className="inline-flex items-center rounded bg-secondary text-secondary-foreground px-[6px] py-[2px] text-[12px]"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </SectionBody>
    </>
  );
}

/* ──────────────────────────── sub-components ─────────────────────────────── */

function DropZone({
  onPick,
  t,
}: {
  onPick: (f: File | undefined) => void;
  t: (s: string) => string;
}) {
  const [drag, setDrag] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  return (
    <div
      className={`dropzone ${drag ? "dragging" : ""}`}
      onClick={() => inputRef.current?.click()}
      onDragOver={(e) => {
        e.preventDefault();
        setDrag(true);
      }}
      onDragLeave={() => setDrag(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDrag(false);
        onPick(e.dataTransfer.files?.[0]);
      }}
    >
      <input
        ref={inputRef}
        type="file"
        accept=".csv,.xls,.xlsx,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
        className="hidden"
        onChange={(e) => onPick(e.target.files?.[0])}
      />
      <div className="flex flex-col items-center gap-3">
        <div
          className="rounded-full p-3"
          style={{ background: "oklch(from var(--primary) l c h / 0.1)" }}
        >
          <Upload className="w-7 h-7" style={{ color: "var(--primary)" }} />
        </div>
        <div className="text-[16px]" style={{ color: "var(--foreground)" }}>
          {t("Drag the file here or")}{" "}
          <span
            style={{ color: "var(--primary)", textDecoration: "underline" }}
          >
            {t("select from your computer")}
          </span>
        </div>
        <div className="text-[13px] text-muted-foreground">
          {t("CSV, XLS, XLSX · up to 10MB")}
        </div>
        <div className="flex items-center gap-2 mt-1 text-[12px] text-muted-foreground">
          <Sparkles
            className="w-[14px] h-[14px] shrink-0"
            style={{ color: "var(--primary)" }}
          />
          {t("Automatic column detection - any file format is supported")}
        </div>
      </div>
    </div>
  );
}

function FileCard({
  file,
  onRemove,
  t,
}: {
  file: ParsedFile;
  onRemove: () => void;
  t: (s: string) => string;
}) {
  const isExcel = /\.xlsx?$/i.test(file.filename);
  return (
    <div className="file-card">
      {isExcel ? (
        <img src="/xls.png" alt="" width={40} height={40} />
      ) : (
        <div
          className="rounded-md flex items-center justify-center font-bold text-white text-[12px]"
          style={{ width: 40, height: 40, background: "var(--success)" }}
        >
          CSV
        </div>
      )}
      <div className="grow min-w-0">
        <div
          className="truncate text-[15px]"
          style={{ direction: "ltr", textAlign: "start" }}
        >
          {file.filename}
        </div>
        <div className="text-[12px] text-muted-foreground">
          {file.size} · {file.rows} {t("rows")} · {file.headers.length}{" "}
          {t("columns detected")}
        </div>
      </div>
      <button
        type="button"
        className="p-[8px] rounded-full hover:bg-muted shrink-0"
        onClick={onRemove}
        title={t("Delete")}
      >
        <X className="w-[18px] h-[18px]" />
      </button>
    </div>
  );
}

function ValidationBanner({
  counts,
  strategy,
  importable,
  t,
}: {
  counts: {
    ok: number;
    err: number;
    dup: number;
    removed: number;
    total: number;
  };
  strategy: "skip" | "merge";
  importable: number;
  t: (s: string) => string;
}) {
  if (counts.err === 0 && counts.dup === 0) {
    return (
      <div
        className="flex items-center gap-2 rounded-xl px-3 py-2 text-[13px]"
        style={{
          background: "oklch(from var(--success) l c h / 0.1)",
          color: "oklch(from var(--success) calc(l - 0.2) c h)",
        }}
      >
        <Check className="w-4 h-4 shrink-0" strokeWidth={2.5} />
        <span>
          {fill(t, "Clean file - {n} rows ready to import", {
            n: counts.total,
          })}
        </span>
      </div>
    );
  }
  return (
    <div
      className="rounded-xl px-3 py-3 text-[13px] flex flex-col gap-1"
      style={{
        background: "oklch(from var(--warning) l c h / 0.1)",
        color: "oklch(from var(--warning) calc(l - 0.27) c h)",
      }}
    >
      <div className="flex items-center gap-2">
        <TriangleAlert className="w-4 h-4 shrink-0" strokeWidth={2.5} />
        <span style={{ fontWeight: 500 }}>{t("Issues found in the file")}</span>
      </div>
      <div className="text-[12px] mt-1 text-muted-foreground flex flex-col">
        {counts.err > 0 && (
          <span>
            ·{" "}
            {fill(t, "{n} rows with errors (will not be imported)", {
              n: counts.err,
            })}
          </span>
        )}
        {counts.dup > 0 && (
          <span>
            ·{" "}
            {strategy === "skip"
              ? fill(t, "{n} duplicate phone numbers (will be skipped)", {
                  n: counts.dup,
                })
              : fill(t, "{n} duplicate phone numbers (will be merged)", {
                  n: counts.dup,
                })}
          </span>
        )}
        {counts.removed > 0 && (
          <span className="flex items-center gap-[6px] flex-wrap">
            ·{" "}
            {fill(t, "{n} of them asked to be removed and will stay removed", {
              n: counts.removed,
            })}
            <RemovedBadge />
          </span>
        )}
        <span>
          ·{" "}
          {fill(t, "{n} rows will be imported successfully", { n: importable })}
        </span>
      </div>
    </div>
  );
}

/** Enough for a phone number or an email on one line; longer text wraps. */
function previewWidth(texts: string[]) {
  const longest = Math.max(...texts.map((text) => text.length));
  return Math.min(220, Math.max(110, 28 + longest * 8));
}

function FieldRoleChip({
  mapping,
  sourceColumn,
  idx,
  t,
}: {
  mapping: Mapping;
  sourceColumn: number | null;
  idx: number;
  t: (s: string) => string;
}) {
  let role: string | null = null;
  let color = "";
  if (mapping.name === idx) {
    role = t("Name");
    color = "var(--primary)";
  } else if (mapping.firstname === idx) {
    role = t("First name");
    color = "oklch(0.55 0.14 260)";
  } else if (mapping.surname === idx) {
    role = t("Last name");
    color = "oklch(0.55 0.14 300)";
  } else if (mapping.phone === idx) {
    role = t("Phone");
    color = "oklch(0.55 0.14 220)";
  } else if (mapping.email === idx) {
    role = t("Email");
    color = "oklch(0.6 0.14 150)";
  } else if (mapping.tags === idx) {
    role = t("Tags");
    color = "oklch(0.6 0.13 50)";
  } else if (sourceColumn === idx) {
    role = t("Source");
    color = "oklch(0.55 0.12 190)";
  } else if (mapping.campaign === idx) {
    role = t("Campaign");
    color = "oklch(0.55 0.13 340)";
  } else if (mapping.ad === idx) {
    role = t("Ad");
    color = "oklch(0.55 0.12 20)";
  }
  if (!role) return null;
  return (
    <span
      className="row-tag shrink-0"
      style={{
        background: `oklch(from ${color} l c h / 0.13)`,
        color,
        fontSize: 10,
        padding: "1px 4px",
      }}
    >
      {role}
    </span>
  );
}

function FieldMapRow({
  label,
  required,
  headers,
  value,
  onChange,
  noneLabel,
}: {
  label: string;
  required: boolean;
  headers: string[];
  value: number | null;
  onChange: (v: number | null) => void;
  noneLabel: string;
}) {
  return (
    <>
      <div className="text-[14px]">
        {label}
        {required && <span style={{ color: "var(--destructive)" }}> *</span>}
      </div>
      <Select
        aria-label={label}
        value={value ?? ""}
        onChange={(e) =>
          onChange(e.target.value === "" ? null : Number(e.target.value))
        }
      >
        <option value="">{noneLabel}</option>
        {headers.map((h, i) => (
          <option key={i} value={i}>
            {h}
          </option>
        ))}
      </Select>
    </>
  );
}

function SummaryRow({
  label,
  value,
  accent,
}: {
  label: string;
  value: number;
  accent: "ok" | "err" | "dup";
}) {
  const color =
    accent === "ok"
      ? "oklch(from var(--success) l c h / 1)"
      : accent === "err"
        ? "var(--destructive)"
        : "oklch(from var(--warning) calc(l - 0.15) c h)";
  return (
    <div className="flex justify-between items-center text-[14px]">
      <span className="text-muted-foreground">{label}</span>
      <span style={{ color, fontWeight: 500 }}>{value}</span>
    </div>
  );
}
