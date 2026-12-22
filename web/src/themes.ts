// Theme names; the colours live in index.template.html as CSS variables.
// "system" follows the OS light/dark setting. The pick is kept in localStorage
// and applied by an inline script before first paint.
export const THEMES = ["system", "light", "dark", "solarized", "phosphor", "amber", "contrast"] as const;
const KEY = "unix-shell.theme";

export function currentTheme(): string { return document.documentElement.dataset.theme ?? "system"; }

export function setTheme(name: string): boolean {
  if (!(THEMES as readonly string[]).includes(name)) return false;
  if (name === "system") delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = name;
  try { localStorage.setItem(KEY, name); } catch { /* private mode: still applies for this visit */ }
  // Browser chrome colour follows the terminal background.
  const bg = getComputedStyle(document.documentElement).getPropertyValue("--bg").trim();
  document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]').forEach((m) => {
    if (name === "system") m.content = m.media.includes("dark") ? "#0a0a0b" : "#f4f4f1"; else m.content = bg;
  });
  document.dispatchEvent(new CustomEvent("themechange", { detail: name }));
  return true;
}
