import type {
  ContactWithAddressesRow,
  EmailTemplateVariable,
  Json,
  TemplateData,
} from "@/supabase/client";
import {
  contactField,
  countVars,
  FIELD_OPTIONS,
  type EmailVarOverrides,
  type VarValue,
} from "./types";

type SentMedia = { link?: string; filename?: string };

type SentParam = {
  type: string;
  text?: string;
  image?: SentMedia;
  video?: SentMedia;
  document?: SentMedia;
};

export type SentTemplate = {
  name?: string;
  language?: { code?: string };
  components?: { type: string; parameters?: SentParam[] }[];
  email_template_id?: string;
  variables?: EmailTemplateVariable[];
};

export type SentSample = {
  contact: ContactWithAddressesRow;
  data: SentTemplate;
};

export function sentTemplateData(content: Json): SentTemplate | null {
  const c = content as { kind?: string; data?: SentTemplate } | null;
  return c?.kind === "template" && c.data ? c.data : null;
}

function sentParams(data: SentTemplate, type: "header" | "body") {
  return data.components?.find((c) => c.type === type)?.parameters ?? [];
}

/**
 * Only the resolved text was stored, so a contact-field binding is recovered by
 * checking which field reproduces the sent value for every sampled recipient.
 * A value no field explains was static text.
 */
export function inferWhatsAppVars(
  template: TemplateData,
  samples: SentSample[],
): Record<string, VarValue> {
  const head = template.components.find((c) => c.type === "HEADER");
  const body = template.components.find((c) => c.type === "BODY");
  const scopes = [
    { scope: "head", type: "header", n: countVars(head?.text) },
    { scope: "body", type: "body", n: countVars(body?.text) },
  ] as const;

  const vars: Record<string, VarValue> = {};
  for (const { scope, type, n } of scopes) {
    for (let i = 1; i <= n; i++) {
      const sent = samples.map((s) => ({
        contact: s.contact,
        value: sentParams(s.data, type)[i - 1]?.text ?? "",
      }));
      const field = sent.some((s) => s.value)
        ? FIELD_OPTIONS.find((f) =>
            sent.every((s) => contactField(s.contact, f.id) === s.value),
          )
        : undefined;
      vars[`${scope}.${i}`] = field
        ? { mode: "field", field: field.id }
        : { mode: "static", static: sent[0]?.value ?? "" };
    }
  }
  return vars;
}

export function sentHeaderMedia(
  data: SentTemplate,
): { url: string; name: string } | null {
  const param = sentParams(data, "header")[0];
  const media = param?.image ?? param?.video ?? param?.document;
  if (!media?.link) return null;
  const lastSegment = media.link.split("?")[0].split("/").pop() ?? "";
  let name = media.filename || lastSegment;
  try {
    name = decodeURIComponent(name);
  } catch {
    // Keep the raw segment when it is not valid percent-encoding.
  }
  return { url: media.link, name };
}

export function sentEmailOverrides(data: SentTemplate): EmailVarOverrides {
  return Object.fromEntries(
    (data.variables ?? []).map((v) => [v.n, v.fallback]),
  );
}
