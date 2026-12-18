// Entry: wire the terminal, the parse panel and the toolbar.
import { Terminal, PROMPT, render } from "./term";
import type { Prepared } from "./shell";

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
  treeEl.textContent = error ? `minishell: ${error}` : render(p?.tree ?? null);
  treeEl.classList.toggle("err", !!error);
}

const term = new Terminal(screen, input, promptEl, {
  onParsed: showParse,
  onRun: () => { history.replaceState(null, "", location.pathname + location.search); },
});
promptEl.textContent = PROMPT;
const refreshStatus = () => { status.textContent = `$? ${term.shell.state.status}  ·  ${term.shell.state.cwd.replace("/home/guest", "~")}`; };
new MutationObserver(refreshStatus).observe(screen, { childList: true });
refreshStatus();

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
  const name = `minishell-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-")}.txt`;
  if (saver) { saver.save({ filename: name, data: blob }).catch(() => {}); return; }
  const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: name });
  document.body.append(a); a.click(); a.remove();
});
$("[data-reset]").addEventListener("click", () => { term.clear(); term.restart(); banner(); input.focus(); });
const panel = $<HTMLElement>("#parse");
const toggle = $<HTMLButtonElement>("[data-parse]");
const setPanel = (on: boolean) => { panel.hidden = !on; toggle.setAttribute("aria-pressed", String(on)); };
toggle.addEventListener("click", () => { setPanel(Boolean(panel.hidden)); input.focus(); });
setPanel(matchMedia("(min-width: 900px)").matches);
document.querySelectorAll<HTMLButtonElement>("[data-try]").forEach((b) => b.addEventListener("click", () => { term.submit(b.dataset.try!); input.focus(); }));

function banner() {
  term.print("minishell, in your browser. A TypeScript port of a Unix shell written in C.\n", "note");
  term.print("Type help, or try one of the examples. The files live in memory.\n\n", "note");
}

banner();
const run = /#run=([\w-]+)/.exec(location.hash);
if (run) {
  try { for (const l of decode(run[1]).split("\n")) term.submit(l); } catch { note("Could not read the shared commands."); }
}
input.focus();
(globalThis as { minishell?: unknown }).minishell = term; // for tests and the console
