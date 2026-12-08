export type Theme = "dark" | "light";

export const THEME_STORAGE_KEY = "nivora-theme";

/**
 * Resolves the effective theme from a persisted value. When nothing valid is
 * stored we fall back to the pre-hydration class (already derived from the
 * system colour scheme), then to dark.
 */
export function resolveStoredTheme(
  stored: string | null,
  prefersLight: boolean
): Theme {
  if (stored === "light" || stored === "dark") return stored;
  return prefersLight ? "light" : "dark";
}

export function nextTheme(current: Theme): Theme {
  return current === "dark" ? "light" : "dark";
}

export const THEME_SCRIPT = `(function(){try{var s=localStorage.getItem('${THEME_STORAGE_KEY}');var t=s==='light'||s==='dark'?s:'light';var r=document.documentElement;r.classList.remove('dark','light');r.classList.add(t);r.style.colorScheme=t;}catch(e){document.documentElement.classList.add('light');}})();`;
