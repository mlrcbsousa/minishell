// Entry: wire the terminal, the parse panel and the toolbar.
import { Terminal, PROMPT, render } from "./term";
import type { Prepared } from "./shell";
import { Fs } from "./fs";
import { load, save, wipe, Session } from "./store";
import { Viewer } from "./viewer";
import { THEMES, currentTheme, setTheme } from "./themes";

const $ = <T extends HTMLElement>(sel: string) => document.querySelector(sel) as T;
const screen = $<HTMLElement>("#screen"), input = $<HTMLInputElement>("#line"), promptEl = $<HTMLElement>("#prompt");
const tokensEl = $<HTMLElement>("[data-tokens]"), treeEl = $<HTMLElement>("[data-tree]"), lineEl = $<HTMLElement>("[data-line]");
const status = $<HTMLElement>("[data-status]");

function showParse(line: string, p: Prepared | null, error?: string) {
  lineEl.textContent = line || " ";
  tokensEl.replaceChildren(...(p?.tokens ?? []).map((t) => {
    const s = document.createElement("span");
    s.className = t.type === "word" ? "tok" : "tok op";
    s.textContent = t.data === "" ? '""' : t.data;
    s.title = t.type === "word" ? "word (after expansion and quote removal)" : `operator ${t.type}`;
    return s;
  }));
  treeEl.textContent = error ? `unix-shell: ${error}` : render(p?.tree ?? null);
  treeEl.classList.toggle("err", !!error);
}

const term = new Terminal(screen, input, promptEl, {
  onParsed: showParse,
  onRun: () => { history.replaceState(null, "", location.pathname + location.search); },
});
promptEl.textContent = PROMPT;
// Persistence: after any output (so after every command), save the session.
// A shared link replays into a throwaway session and never saves over yours.
const shared = /#run=([\w-]+)/.exec(location.hash);
let persist = !shared;
let lastLogin = Date.now();
let saveTimer = 0;
function snapshot(): Session {
  const s = term.shell.state;
  return { v: 1, fs: term.shell.fs.toJSON(), cwd: s.cwd, env: [...s.env], history: term.history.slice(-500), status: s.status, lastLogin };
}
function scheduleSave() {
  if (!persist) return;
  clearTimeout(saveTimer);
  document.documentElement.dataset.saved = "pending"; // tests wait for "yes" before reloading
  saveTimer = window.setTimeout(() => {
    const snap = snapshot();
    save(snap).then(() => { if (document.documentElement.dataset.saved === "pending" && !saveTimer) document.documentElement.dataset.saved = "yes"; });
    saveTimer = 0;
  }, 150);
}
addEventListener("pagehide", () => { if (persist) { clearTimeout(saveTimer); void save(snapshot()); } });

const refreshStatus = () => {
  const kb = (term.shell.fs.size() / 1024).toFixed(0);
  status.textContent = `$? ${term.shell.state.status}  ·  ${term.shell.state.cwd.replace("/home/guest", "~")}  ·  ${persist ? `${kb} KB saved in this browser` : "shared session, not saved"}`;
};
new MutationObserver(() => { refreshStatus(); scheduleSave(); }).observe(screen, { childList: true });

// The viewer behind less / view / edit.
const viewer = new Viewer({
  isCommand: (w) => term.shell.isCommand(w),
  save: (path, text) => { term.shell.fs.write(path, text); scheduleSave(); refreshStatus(); note(`Saved ${path.replace("/home/guest", "~")}`); },
  closed: () => input.focus(),
});
// Themes: the picker in the header and the `theme` command share one setter.
const pick = $<HTMLSelectElement>("[data-theme-pick]");
pick.replaceChildren(...THEMES.map((n) => Object.assign(document.createElement("option"), { value: n, textContent: n === "system" ? "theme: system" : n })));
pick.value = currentTheme();
pick.addEventListener("change", () => { setTheme(pick.value); input.focus(); });
document.addEventListener("themechange", () => { pick.value = currentTheme(); });
term.shell.ui = {
  open: (title, text, path, edit) => viewer.open(title, text, path, edit),
  theme: (name) => ({ ok: name === undefined ? true : setTheme(name), current: currentTheme(), names: [...THEMES] }),
};

// Share: the commands typed so far go into the URL hash; opening it replays them.
const encode = (lines: string[]) => btoa(unescape(encodeURIComponent(lines.join("\n")))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const decode = (s: string) => decodeURIComponent(escape(atob(s.replace(/-/g, "+").replace(/_/g, "/"))));

function note(text: string) {
  const n = $<HTMLElement>("[data-note]");
  n.textContent = text; n.hidden = false;
  clearTimeout((note as { t?: number }).t);
  (note as { t?: number }).t = window.setTimeout(() => { n.hidden = true; }, 2500);
}

$("[data-share]").addEventListener("click", async () => {
  const url = `${location.origin}${location.pathname}#run=${encode(term.history)}`;
  history.replaceState(null, "", url);
  try { await navigator.clipboard.writeText(url); note("Link copied: it replays your commands."); }
  catch { note("Link is in the address bar."); }
});

type Saver = { save(r: { filename: string; data: Blob }): Promise<unknown> };
let saver: Saver | null = null;
const host = (globalThis as { claude?: { use?(n: string): Promise<unknown> } }).claude;
host?.use?.("downloads").then((d) => { saver = d as Saver | null; }).catch(() => {});
$("[data-save]").addEventListener("click", () => {
  const blob = new Blob([term.transcript], { type: "text/plain" });
  const name = `unix-shell-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-")}.txt`;
  if (saver) { saver.save({ filename: name, data: blob }).catch(() => {}); return; }
  const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: name });
  document.body.append(a); a.click(); a.remove();
});
$("[data-reset]").addEventListener("click", async () => {
  await wipe();
  term.clear(); term.restart(); term.loadHistory([]);
  persist = true; lastLogin = Date.now();
  history.replaceState(null, "", location.pathname + location.search);
  banner(null); scheduleSave(); input.focus();
});
const panel = $<HTMLElement>("#parse");
const toggle = $<HTMLButtonElement>("[data-parse]");
const setPanel = (on: boolean) => { panel.hidden = !on; toggle.setAttribute("aria-pressed", String(on)); };
toggle.addEventListener("click", () => { setPanel(Boolean(panel.hidden)); input.focus(); });
setPanel(matchMedia("(min-width: 900px)").matches);
document.querySelectorAll<HTMLButtonElement>("[data-try]").forEach((b) => b.addEventListener("click", () => { term.submit(b.dataset.try!); input.focus(); }));

function banner(previous: number | null) {
  if (previous) term.print(`Last login: ${new Date(previous).toString().slice(0, 24)} on ttys001\n`, "note");
  term.print("unix-shell, in your browser. A TypeScript port of a Unix shell written in C.\n", "note");
  term.print(persist
    ? "Type help, or try one of the examples. Your files are saved in this browser; Reset wipes them.\n\n"
    : "This is a shared session: it replays someone's commands on fresh files and is not saved. Open the demo without the link to get back to your own files.\n\n", "note");
}

async function start() {
  const saved = persist ? await load() : null;
  if (saved) {
    try {
      term.shell.fs = Fs.fromJSON(saved.fs);
      term.shell.state = { cwd: saved.cwd, env: new Map(saved.env), status: saved.status };
      term.loadHistory(saved.history);
    } catch { term.shell.reset(); }
  }
  banner(saved?.lastLogin ?? null);
  lastLogin = Date.now();
  if (shared) {
    try { for (const l of decode(shared[1]).split("\n")) term.submit(l); } catch { note("Could not read the shared commands."); }
  }
  refreshStatus();
  term.paintInput();
  document.documentElement.dataset.ready = "1";
  input.focus();
}
void start();
(globalThis as { unixShell?: unknown }).unixShell = term; // for tests and the console
