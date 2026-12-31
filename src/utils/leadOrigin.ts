import type { ContactSource } from "@/supabase/client";

/** What a file can say about where someone came from. */
export const IMPORT_SOURCES: ContactSource[] = [
  "facebook_lead",
  "instagram_lead",
  "whatsapp_message",
  "instagram_message",
  "facebook_messenger_message",
  "email_message",
  "api_lead",
  "manual",
];

export const SOURCE_COLUMN = [
  /^(lead[ _]?)?source$|^utm[ _]?source$|^מקור|origen|origem/i,
  /platform|פלטפורמה/i,
];
export const CAMPAIGN_COLUMN = [
  /campaign[ _]?name|שם ה?קמפיין/i,
  /campaign|campa[nñ]a|campagne|campanha|קמפיין/i,
];
export const AD_COLUMN = [
  /^ad[ _]?name$|שם ה?מודעה/i,
  /^ad([ _]?id)?$|^(anuncio|anúncio|publicité)$|מודעה/i,
];

/** The first column that fits, trying the most specific name first. */
export function findColumn(headers: string[], patterns: RegExp[]) {
  for (const pattern of patterns) {
    const i = headers.findIndex((h) => pattern.test(h));
    if (i !== -1) return i;
  }
  return null;
}

const SOURCE_WORDS: [ContactSource, RegExp][] = [
  ["facebook_messenger_message", /(facebook )?messenger|מסנג/i],
  ["facebook_lead", /facebook|\bfb\b|\bmeta\b|פייסבוק|פיסבוק/i],
  ["instagram_lead", /insta|\big\b|אינסטה|אינסטגרם/i],
  ["whatsapp_message", /whats ?app|\bwa\b|ו+[או]*[טצ]סאפ|ו+[או]*צאפ/i],
  ["email_message", /e-?mail|מייל/i],
  ["api_lead", /web ?site|\bweb\b|\bsite\b|landing|\bform\b|אתר|דף נחיתה/i],
];

/** Null when nothing in it is known. Of several, the one written first. */
export function guessSource(value: string): ContactSource | null {
  const exact = IMPORT_SOURCES.find((s) => s === value.trim().toLowerCase());
  if (exact) return exact;

  let best: ContactSource | null = null;
  let bestAt = Infinity;
  for (const [source, words] of SOURCE_WORDS) {
    const at = value.search(words);
    if (at !== -1 && at < bestAt) {
      best = source;
      bestAt = at;
    }
  }
  return best;
}

/** Meta's export writes ids as `c:123`. */
export const stripIdPrefix = (cell: string) =>
  cell.trim().replace(/^[a-z]{1,2}:(?=\d+$)/i, "");

const BUILT_IN =
  /^(lead )?source$|^campaign$|^ad$|^(ה?מקור)( ה?(ליד|הגעה))?$|^ה?קמפיין$|^ה?מודעה$/i;

/** Whether a field an organization is adding is one every lead already has. */
export const isBuiltInField = (label: string) => BUILT_IN.test(label.trim());
