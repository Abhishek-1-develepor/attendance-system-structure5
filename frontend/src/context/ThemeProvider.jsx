import { useCallback, useEffect, useMemo, useState } from "react";
import { ThemeContext } from "./ThemeContext";

const THEME_STORAGE_KEY = "attendancehub-theme";
const allowedThemes = new Set(["dark", "light", "system"]);

const safeStorage = () => {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
};

const getStoredTheme = () => {
  const storage = safeStorage();
  const storedTheme = storage?.getItem(THEME_STORAGE_KEY);
  return allowedThemes.has(storedTheme) ? storedTheme : "dark";
};

const getSystemTheme = () => {
  if (typeof window === "undefined" || !window.matchMedia) return "dark";
  return window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
};

export function ThemeProvider({ children }) {
  const [theme, setThemeState] = useState(getStoredTheme);
  const resolvedTheme = theme === "system" ? getSystemTheme() : theme;

  const setTheme = useCallback((nextTheme) => {
    if (!allowedThemes.has(nextTheme)) return;
    const storage = safeStorage();
    storage?.setItem(THEME_STORAGE_KEY, nextTheme);
    setThemeState(nextTheme);
  }, []);

  useEffect(() => {
    const applyTheme = () => {
      const currentTheme = theme === "system" ? getSystemTheme() : theme;
      document.documentElement.dataset.theme = currentTheme;
      document.documentElement.style.colorScheme = currentTheme;
    };

    applyTheme();

    const mediaQuery = typeof window !== "undefined" && window.matchMedia
      ? window.matchMedia("(prefers-color-scheme: light)")
      : null;

    if (!mediaQuery) return undefined;

    const handleThemeChange = () => {
      if (theme === "system") {
        applyTheme();
      }
    };

    mediaQuery.addEventListener?.("change", handleThemeChange);
    return () => mediaQuery.removeEventListener?.("change", handleThemeChange);
  }, [theme]);

  const value = useMemo(() => ({ theme, resolvedTheme, setTheme }), [theme, resolvedTheme, setTheme]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}
