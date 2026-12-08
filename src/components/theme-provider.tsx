"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import {
  THEME_STORAGE_KEY,
  nextTheme,
  resolveStoredTheme,
  type Theme,
} from "@/lib/theme";

interface ThemeContextValue {
  theme: Theme;
  setTheme: (theme: Theme) => void;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

function applyTheme(theme: Theme) {
  const root = document.documentElement;
  root.classList.remove("dark", "light");
  root.classList.add(theme);
  root.style.colorScheme = theme;
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<Theme>("light");

  useEffect(() => {
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
    const hasStoredTheme = stored === "light" || stored === "dark";
    const initial = resolveStoredTheme(
      stored,
      document.documentElement.classList.contains("light")
    );
    setThemeState(initial);
    applyTheme(initial);

    // Adopt the persisted account preference only when this browser has no local choice.
    if (hasStoredTheme) return;

    let active = true;
    fetch("/api/v1/settings/preferences")
      .then((response) => response.json())
      .then((payload) => {
        if (!active || !payload?.ok) return;
        const remote = payload.data?.preferences?.theme;
        if (remote === "light" || remote === "dark") {
          setThemeState(remote);
          applyTheme(remote);
          window.localStorage.setItem(THEME_STORAGE_KEY, remote);
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  const setTheme = useCallback((next: Theme) => {
    setThemeState(next);
    applyTheme(next);
    window.localStorage.setItem(THEME_STORAGE_KEY, next);
    fetch("/api/v1/settings/preferences", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ theme: next }),
    }).catch(() => undefined);
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme(nextTheme(theme));
  }, [setTheme, theme]);

  return (
    <ThemeContext.Provider value={{ theme, setTheme, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error("useTheme must be used within a ThemeProvider");
  }
  return context;
}
