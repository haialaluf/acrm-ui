import { useMemo } from "react";
import { Select } from "@/components/builder/Fields";
import { useTranslation } from "@/hooks/useTranslation";
import { useSourceLabel } from "@/queries/useContactSources";
import type { ContactSource } from "@/supabase/client";
import { fill } from "@/utils/fill";
import { guessSource, IMPORT_SOURCES } from "@/utils/leadOrigin";

/** One source for the whole file, a column that says it, or null. */
export type SourceFrom = { column: number } | { all: ContactSource } | null;
/** What the user chose for a value in the file, over what was recognized. */
export type SourceChoices = Record<string, ContactSource>;

export const sourceOf = (value: string, choices: SourceChoices) =>
  choices[value] ?? guessSource(value) ?? "manual";

export default function ImportOrigin({
  headers,
  rows,
  from,
  onFrom,
  choices,
  onChoices,
}: {
  headers: string[];
  rows: string[][];
  from: SourceFrom;
  onFrom: (from: SourceFrom) => void;
  choices: SourceChoices;
  onChoices: (choices: SourceChoices) => void;
}) {
  const { translate: t } = useTranslation();
  const sourceLabel = useSourceLabel();
  const column = from && "column" in from ? from.column : null;

  const values = useMemo(() => {
    if (column === null) return [];
    const counts = new Map<string, number>();
    for (const row of rows) {
      const value = row[column];
      if (value) counts.set(value, (counts.get(value) ?? 0) + 1);
    }
    return [...counts]
      .map(([value, count]) => ({
        value,
        count,
        isKnown: guessSource(value) !== null,
      }))
      .sort(
        (a, b) => Number(a.isKnown) - Number(b.isKnown) || b.count - a.count,
      );
  }, [rows, column]);
  const unknown = values.filter((v) => !v.isKnown && !choices[v.value]).length;

  const options = IMPORT_SOURCES.map((source) => (
    <option key={source} value={source}>
      {sourceLabel(source)}
    </option>
  ));

  return (
    <>
      <div className="text-[14px]">{t("Source")}</div>
      <Select
        aria-label={t("Source")}
        value={
          column !== null
            ? `column:${column}`
            : from && "all" in from
              ? from.all
              : ""
        }
        onChange={({ target: { value } }) =>
          onFrom(
            value.startsWith("column:")
              ? { column: Number(value.slice(7)) }
              : value
                ? { all: value as ContactSource }
                : null,
          )
        }
      >
        <option value="">{t("- None -")}</option>
        <optgroup label={t("From a column in the file")}>
          {headers.map((header, i) => (
            <option key={i} value={`column:${i}`}>
              {header}
            </option>
          ))}
        </optgroup>
        <optgroup label={t("The same for everyone")}>{options}</optgroup>
      </Select>

      {values.length > 0 && (
        <div className="col-span-2 rounded-[12px] border border-border bg-background">
          <div className="p-[12px] text-[12px] text-muted-foreground">
            {t("Check what each value in the file means")}
            {unknown > 0 && (
              <span className="block text-warning-strong">
                {fill(
                  t,
                  "Not recognized: {n}. Choose a source, or leave as is.",
                  { n: unknown },
                )}
              </span>
            )}
          </div>
          <div className="max-h-[280px] overflow-y-auto border-t border-border">
            {values.map(({ value, count }) => (
              <div
                key={value}
                className="grid grid-cols-2 max-md:grid-cols-[minmax(0,1fr)_190px] items-center gap-[12px] px-[12px] py-[7px]"
              >
                <div className="flex items-baseline gap-[6px] min-w-0 text-[14px]">
                  <span className="truncate" dir="auto" title={value}>
                    {value}
                  </span>
                  <span className="shrink-0 text-[12px] text-muted-foreground">
                    {count}
                  </span>
                </div>
                <Select
                  isDense
                  aria-label={`${t("Source")}: ${value}`}
                  value={sourceOf(value, choices)}
                  onChange={(e) =>
                    onChoices({
                      ...choices,
                      [value]: e.target.value as ContactSource,
                    })
                  }
                >
                  {options}
                </Select>
              </div>
            ))}
          </div>
        </div>
      )}
    </>
  );
}
