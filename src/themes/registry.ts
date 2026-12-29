import type { AppTheme } from "@/supabase/types/extra_types";

export type ThemeId = AppTheme;

export const DEFAULT_THEME: ThemeId = "classic";

/**
 * To add a theme: copy `bold.css` under a new `data-theme` name, import it in
 * `index.css`, list it here, add its id to `AppTheme` here and in the API, and run `npm run themes:check`.
 */
export const THEMES: {
  id: ThemeId;
  /** English; translated where shown. */
  name: string;
  description: string;
  /** How far color goes: a tint of what it marks, or all of it (`solid:` in
   *  class names). */
  fill: "soft" | "solid";
  /** `--primary` as a hex: antd derives its shades from it, which it cannot do
   *  from a CSS variable. */
  antdPrimary: { light: string; dark: string };
}[] = [
  {
    id: "classic",
    name: "Classic colors",
    description: "Soft, light greens.",
    fill: "soft",
    antdPrimary: { light: "#0ea053", dark: "#46b86e" },
  },
  {
    id: "bold",
    name: "Bold colors",
    description: "Strong colors and darker text. Easier to read.",
    fill: "solid",
    antdPrimary: { light: "#007e43", dark: "#4bdba0" },
  },
];

export const findTheme = (id: string | null | undefined) =>
  THEMES.find((theme) => theme.id === id);
