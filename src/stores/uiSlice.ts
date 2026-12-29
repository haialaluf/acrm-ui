import type { StateCreator } from "zustand";
import type { User } from "@supabase/supabase-js";
import type { AppState } from "./useBoundStore";
import type { ColumnWidths } from "@/components/table/fitColumns";
import dayjs from "dayjs";
import type {
  ConversationRow,
  MessageRow,
  TemplateData,
} from "@/supabase/client";

export function isArchived(conv: ConversationRow, msg?: MessageRow) {
  const archivedTimestamp: string | null | undefined = conv.extra?.archived;

  return +new Date(archivedTimestamp || 0) > +new Date(msg?.timestamp || 0);
}

export const Filters = {
  ALL: "todas",
  UNREAD: "pendientes",
  H24: "24h",
  ARCHIVED: "archivadas",
} as const;

export type Filters = (typeof Filters)[keyof typeof Filters];

export const filters: {
  [key in Filters]: (conv: ConversationRow, msg?: MessageRow) => boolean;
} = {
  todas: (conv, msg) => !isArchived(conv, msg),
  pendientes: (conv, msg) =>
    !isArchived(conv, msg) &&
    (msg?.direction === "incoming" || !!conv.extra?.handoff),
  "24h": (conv, msg) =>
    !isArchived(conv, msg) &&
    dayjs(msg?.timestamp || 0).isAfter(dayjs().subtract(1, "day")),
  archivadas: (conv, msg) => isArchived(conv, msg),
} as const;

export type TemplateDraft = {
  template: TemplateData;
  bodyVarValues: string[];
  headVarValues: string[];
};

export type Language = "es" | "en" | "pt" | "fr" | "he";

export const SUPPORTED_LANGUAGES: Language[] = ["es", "en", "pt", "fr", "he"];

/**
 * Each language named in itself, never translated - a picker is read by
 * someone who does not yet have the interface in a language they know, so
 * "Español" is findable where "Spanish" is not.
 *
 * Shared by the interface-language menu and the organization's transcription
 * language, which is why it lives here rather than inline in either: the two
 * lists are the same set (what the CRM ships translations for) and drifting
 * apart would offer a language on one screen and not the other.
 */
export const LANGUAGE_LABELS: Record<Language, string> = {
  es: "Español",
  en: "English",
  pt: "Português",
  fr: "Français",
  he: "עברית",
};

const RTL_LANGUAGES: Language[] = ["he"];

export function isRtl(lang: Language): boolean {
  return RTL_LANGUAGES.includes(lang);
}

export function detectDefaultLanguage(): Language {
  const candidates =
    typeof navigator !== "undefined"
      ? [...(navigator.languages ?? []), navigator.language].filter(Boolean)
      : [];

  for (const tag of candidates) {
    const base = tag.toLowerCase().split("-")[0] as Language;
    if (SUPPORTED_LANGUAGES.includes(base)) return base;
  }

  return "en";
}

export type UIState = {
  templatePicker: boolean;
  templateDrafts: Map<string, TemplateDraft>;
  activeOrgId: string | null;
  /** Thread key of the open conversation - see `threadKey`. */
  activeThreadKey: string | null;
  /** The chat Messages was left on, reopened on the way back. */
  messagesThreadKey: string | null;
  /** `null` until chosen: the side menu then follows the screen width. */
  menuCollapsed: boolean | null;
  /** An open contact card takes most of the screen, beside a narrow list. */
  isCardWide: boolean;
  user: User | null;
  sendAsContact: boolean;
  filter: keyof typeof filters;
  searchPattern: string;
  tagsFilter: string[];
  /** The calendar looked at last, which the calendars page opens on. */
  calendarId: string | null;
  /** The column widths the user dragged, by table. */
  columnWidths: Record<string, ColumnWidths>;
  isLoading: boolean;
  language: Language;
};

export type UIActions = {
  toggle: (component: keyof UIState, value?: boolean) => void;
  setActiveOrg: (id: string | null) => void;
  setActiveThread: (key: string | null) => void;
  setMessagesThread: (key: string | null) => void;
  setMenuCollapsed: (collapsed: boolean) => void;
  setCardWide: (isCardWide: boolean) => void;
  setUser: (user: User | null) => void;
  setSendAsContact: (sendAsContact: boolean) => void;
  setFilter: (filter: keyof typeof filters) => void;
  setSearchPattern: (searchPattern: string) => void;
  setTagsFilter: (tagsFilter: string[]) => void;
  setCalendarId: (id: string) => void;
  setColumnWidths: (tableId: string, widths: ColumnWidths) => void;
  setTemplateDraft: (convId: string, draft: TemplateDraft | null) => void;
  setLanguage: (lang: Language) => void;
};

export type UISlice = UIState & UIActions;

// @ts-expect-error partializing the slice creator's state type
export const createUISlice: StateCreator<Partial<AppState>> = (
  set: (
    partial:
      | AppState
      | Partial<AppState>
      | ((state: AppState) => AppState | Partial<AppState>),
    replace?: boolean,
  ) => void,
) => ({
  templatePicker: false,
  templateDrafts: new Map(),
  activeOrgId: null,
  activeThreadKey: null,
  messagesThreadKey: null,
  menuCollapsed: null,
  isCardWide: false,
  user: null,
  sendAsContact: false,
  filter: "todas" as keyof typeof filters,
  searchPattern: "",
  tagsFilter: [],
  calendarId: null,
  columnWidths: {},
  isLoading: false,
  language: detectDefaultLanguage(),
  toggle: (component: keyof UIState, value?: boolean) =>
    set((state) => ({
      ui: {
        ...state.ui,
        [component]: value ?? !state.ui[component],
      },
    })),
  setActiveOrg: (activeOrgId: string | null) =>
    set((state) => ({
      ui: {
        ...state.ui,
        activeOrgId,
      },
    })),
  setActiveThread: (activeThreadKey: string | null) =>
    set((state) => ({
      ui: {
        ...state.ui,
        activeThreadKey,
      },
    })),
  setMessagesThread: (messagesThreadKey: string | null) =>
    set((state) => ({ ui: { ...state.ui, messagesThreadKey } })),
  setMenuCollapsed: (menuCollapsed: boolean) =>
    set((state) => ({ ui: { ...state.ui, menuCollapsed } })),
  setCardWide: (isCardWide: boolean) =>
    set((state) => ({ ui: { ...state.ui, isCardWide } })),
  setUser: (user: User | null) =>
    set((state) => ({
      ui: {
        ...state.ui,
        user,
      },
    })),
  setSendAsContact: (sendAsContact: boolean) =>
    set((state) => ({
      ui: {
        ...state.ui,
        sendAsContact,
      },
    })),
  setFilter: (filter: keyof typeof filters) =>
    set((state) => ({
      ui: {
        ...state.ui,
        filter,
      },
    })),
  setSearchPattern: (searchPattern: string) =>
    set((state) => ({
      ui: {
        ...state.ui,
        searchPattern,
      },
    })),
  setTagsFilter: (tagsFilter: string[]) =>
    set((state) => ({
      ui: {
        ...state.ui,
        tagsFilter,
      },
    })),
  setCalendarId: (calendarId: string) =>
    set((state) => ({ ui: { ...state.ui, calendarId } })),
  setColumnWidths: (tableId: string, widths: ColumnWidths) =>
    set((state) => ({
      ui: {
        ...state.ui,
        columnWidths: { ...state.ui.columnWidths, [tableId]: widths },
      },
    })),
  setTemplateDraft: (convId: string, draft: TemplateDraft | null) =>
    set((state) => {
      const templateDrafts = new Map(state.ui.templateDrafts);
      if (draft) {
        templateDrafts.set(convId, draft);
      } else {
        templateDrafts.delete(convId);
      }
      return { ui: { ...state.ui, templateDrafts } };
    }),
  setLanguage: (language: Language) =>
    set((state) => ({
      ui: { ...state.ui, language },
    })),
});
