import {
  createContext,
  useContext,
  useLayoutEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import {
  useCurrentOrganization,
  useOrganizations,
} from "@/queries/useOrganizations";
import useBoundStore from "@/stores/useBoundStore";
import { DEFAULT_THEME, findTheme, type ThemeId } from "@/themes/registry";

const STORAGE_KEY = "theme";
const DARK_QUERY = "(prefers-color-scheme: dark)";

type ThemeContextValue = {
  theme: ThemeId;
  isDark: boolean;
  /** Color fills what it marks (see `fill` in the registry). */
  isSolid: boolean;
  /** Shows a theme before it is saved; `null` goes back to the saved one. */
  setPreview: (theme: ThemeId | null) => void;
};

const ThemeContext = createContext<ThemeContextValue>({
  theme: DEFAULT_THEME,
  isDark: false,
  isSolid: false,
  setPreview: () => {},
});

function readRememberedTheme(): ThemeId {
  try {
    return findTheme(localStorage.getItem(STORAGE_KEY))?.id ?? DEFAULT_THEME;
  } catch {
    return DEFAULT_THEME;
  }
}

function rememberTheme(theme: ThemeId) {
  try {
    localStorage.setItem(STORAGE_KEY, theme);
  } catch {
    /* private mode */
  }
}

function paintTheme(theme: ThemeId, isDark: boolean) {
  const root = document.documentElement;
  root.dataset.theme = theme;
  root.dataset.fill = findTheme(theme)?.fill;
  root.classList.toggle("dark", isDark);

  const background = getComputedStyle(root).getPropertyValue("--background");
  document
    .querySelectorAll('meta[name="theme-color"]')
    .forEach((meta) => meta.setAttribute("content", background.trim()));
}

/** Before React has the organization, so the page never opens in one theme and
 *  turns into another. */
export function paintRememberedTheme() {
  paintTheme(readRememberedTheme(), window.matchMedia(DARK_QUERY).matches);
}

function useSavedTheme(): ThemeId {
  const activeOrgId = useBoundStore((state) => state.ui.activeOrgId);
  const { data: current } = useCurrentOrganization();
  const { data: organizations } = useOrganizations();
  const org = current ?? organizations?.find((o) => o.id === activeOrgId);

  if (!org) return readRememberedTheme();
  return findTheme(org.extra?.theme)?.id ?? DEFAULT_THEME;
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const saved = useSavedTheme();
  const [preview, setPreview] = useState<ThemeId | null>(null);
  const isDark = useMediaQuery(DARK_QUERY);
  const theme = preview ?? saved;

  useLayoutEffect(() => rememberTheme(saved), [saved]);
  useLayoutEffect(() => paintTheme(theme, isDark), [theme, isDark]);

  const value = useMemo(
    () => ({
      theme,
      isDark,
      isSolid: findTheme(theme)?.fill === "solid",
      setPreview,
    }),
    [theme, isDark],
  );

  return (
    <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
  );
}

export const useTheme = () => useContext(ThemeContext);
