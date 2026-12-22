// The terminal: a scrolling transcript plus one input line, like readline.
// Up/Down walk the history, Tab completes, Ctrl+C cancels the line,
// Ctrl+L clears, Ctrl+D on an empty line exits. "<<" switches the prompt to
// "> " until the delimiter line, as in src/run_1.c.
import { Shell, Prepared } from "./shell";
import { render } from "./parser";
import { shellLine, toNodes } from "./highlight";

// ANSI SGR colours that programs print (ls, grep, tree) -> CSS classes.
const SGR: Record<string, string> = { "1": "a-bold", "31": "a-red", "32": "a-green", "33": "a-yellow", "34": "a-blue", "35": "a-magenta", "36": "a-cyan" };

export const PROMPT = "~$ ";

export interface TermEvents { onParsed?(line: string, p: Prepared | null, error?: string): void; onRun?(line: string): void; }

export class Terminal {
  readonly shell = new Shell();
  readonly history: string[] = [];
  transcript = "";
  private hIndex = 0;
  private draft = "";
  private heredoc: { p: Prepared; line: string; bodies: string[]; current: string[] } | null = null;
  private exited = false;

  private hl: HTMLElement;

  constructor(private screen: HTMLElement, private input: HTMLInputElement, private promptEl: HTMLElement, private events: TermEvents = {}) {
    // Live colouring: a layer behind the input shows the same text in colour;
    // the input's own text is transparent, its caret and selection stay.
    this.hl = input.parentElement!.querySelector<HTMLElement>(".hl")!;
    const sync = () => this.paintInput();
    input.addEventListener("input", sync);
    input.addEventListener("scroll", () => { this.hl.scrollLeft = input.scrollLeft; });
    input.addEventListener("keyup", () => { this.hl.scrollLeft = input.scrollLeft; });
    input.addEventListener("keydown", (e) => { this.key(e); queueMicrotask(sync); });
    input.addEventListener("paste", (e) => {
      const text = e.clipboardData?.getData("text") ?? "";
      if (!text.includes("\n")) return;
      e.preventDefault();
      const lines = (input.value + text).split(/\r?\n/);
      input.value = lines.pop() ?? "";
      for (const l of lines) this.submit(l);
    });
    screen.addEventListener("click", () => { if (!getSelection()?.toString()) input.focus(); });
  }

  paintInput() {
    const v = this.input.value;
    this.hl.replaceChildren(...toNodes(this.heredoc ? [["", v]] : shellLine(v, (w) => this.shell.isCommand(w))), document.createTextNode(" "));
    this.hl.scrollLeft = this.input.scrollLeft;
  }

  print(text: string, cls = "") {
    if (!text) return;
    if (text.includes("\x1b[clear]")) { this.clear(); text = text.replaceAll("\x1b[clear]", ""); if (!text) return; }
    const frag = document.createDocumentFragment();
    let classes: string[] = [];
    let plain = "";
    for (const [i, part] of text.split(/\x1b\[([\d;]*)m/).entries()) {
      if (i % 2) { classes = part === "0" || part === "" ? [] : [...classes, ...part.split(";").map((c) => SGR[c]).filter(Boolean)]; continue; }
      if (!part) continue;
      const span = document.createElement("span");
      span.className = [cls, ...classes].filter(Boolean).join(" ");
      span.textContent = part;
      frag.append(span);
      plain += part;
    }
    this.screen.insertBefore(frag, this.screen.lastElementChild);
    this.transcript += plain;
    this.scroll();
  }

  private printNodes(nodes: Node[], text: string, cls: string) {
    const span = document.createElement("span");
    span.className = cls;
    span.append(...nodes);
    this.screen.insertBefore(span, this.screen.lastElementChild);
    this.transcript += text;
    this.scroll();
  }

  clear() { while (this.screen.children.length > 1) this.screen.firstElementChild!.remove(); }

  private scroll() { this.screen.scrollTop = this.screen.scrollHeight; }

  private echo(line: string) {
    const p = this.promptEl.textContent ?? "";
    this.print(p, "prompt");
    if (this.heredoc) { this.print(line + "\n", "cmd"); return; }
    this.printNodes([...toNodes(shellLine(line, (w) => this.shell.isCommand(w))), document.createTextNode("\n")], line + "\n", "cmd");
  }

  /** Run one line as if typed. */
  submit(line: string) {
    if (this.exited) { this.restart(); return; }
    this.echo(line);
    if (this.heredoc) {
      const h = this.heredoc;
      if (line === h.p.heredocs[h.bodies.length]) {
        h.bodies.push(h.current.map((l) => l + "\n").join(""));
        h.current = [];
        if (h.bodies.length === h.p.heredocs.length) { this.heredoc = null; this.setPrompt(PROMPT); this.run(h.p, h.bodies); }
      } else h.current.push(line);
      return;
    }
    if (line.trim()) { if (this.history[this.history.length - 1] !== line) this.history.push(line); this.events.onRun?.(line); }
    this.hIndex = this.history.length;
    let p: Prepared;
    try { p = this.shell.prepare(line); }
    catch (e) {
      const msg = (e as Error).message;
      this.print(`unix-shell: ${msg}\n`, "err");
      this.shell.state.status = 258; // the C parser returns 258 on a syntax error
      this.events.onParsed?.(line, null, msg);
      return;
    }
    this.events.onParsed?.(line, p);
    if (p.heredocs.length) { this.heredoc = { p, line, bodies: [], current: [] }; this.setPrompt("> "); return; }
    this.run(p, []);
  }

  private run(p: Prepared, bodies: string[]) {
    const r = this.shell.execute(p, bodies);
    this.print(r.out);
    if (r.err) this.print(r.err, "err");
    if (r.exit !== undefined) {
      this.exited = true;
      this.print(`[unix-shell exited with status ${r.exit}. Press Enter to start a new one.]\n`, "note");
      this.setPrompt("");
    }
  }

  /** Restore saved history (Up arrow walks it). */
  loadHistory(lines: string[]) { this.history.splice(0, this.history.length, ...lines.slice(-500)); this.hIndex = this.history.length; }

  restart() {
    this.exited = false;
    this.heredoc = null;
    this.shell.reset();
    this.setPrompt(PROMPT);
    this.print("\n");
  }

  private setPrompt(p: string) { this.promptEl.textContent = p; }

  private key(e: KeyboardEvent) {
    const input = this.input;
    if (e.key === "Enter") { e.preventDefault(); const v = input.value; input.value = ""; this.submit(v); return; }
    if (e.ctrlKey && e.key.toLowerCase() === "c") {
      if (input.selectionStart !== input.selectionEnd) return; // let copy work
      e.preventDefault();
      this.print((this.promptEl.textContent ?? "") + input.value + "^C\n", "cmd");
      input.value = "";
      if (this.heredoc) { this.heredoc = null; this.setPrompt(PROMPT); }
      this.shell.state.status = 130;
      return;
    }
    if (e.ctrlKey && e.key.toLowerCase() === "l") { e.preventDefault(); this.clear(); return; }
    if (e.ctrlKey && e.key.toLowerCase() === "d") {
      e.preventDefault();
      if (input.value) return;
      if (this.heredoc) { this.submit(this.heredoc.p.heredocs[this.heredoc.bodies.length]); return; }
      this.submit("exit");
      return;
    }
    if (e.key === "ArrowUp" || e.key === "ArrowDown") {
      e.preventDefault();
      if (this.hIndex === this.history.length) this.draft = input.value;
      this.hIndex = Math.max(0, Math.min(this.history.length, this.hIndex + (e.key === "ArrowUp" ? -1 : 1)));
      input.value = this.hIndex === this.history.length ? this.draft : this.history[this.hIndex];
      // Caret to the end now, not in a later frame: a deferred move could land after
      // the next keystroke or select-all and put typed text in the wrong place.
      input.setSelectionRange(input.value.length, input.value.length);
      return;
    }
    if (e.key === "Tab") {
      e.preventDefault();
      const before = input.value.slice(0, input.selectionStart ?? input.value.length);
      const m = /(\S*)$/.exec(before)!;
      const first = !/\S\s/.test(before.trimStart()) && !/[|]\s*\S*$/.test(before) ? true : /\|\s*\S*$/.test(before);
      const options = this.shell.complete(m[1], first);
      if (!options.length) return;
      let common = options[0];
      for (const o of options) while (!o.startsWith(common)) common = common.slice(0, -1);
      if (options.length === 1 && !common.endsWith("/")) common += " ";
      if (common.length > m[1].length) {
        input.value = before.slice(0, before.length - m[1].length) + common + input.value.slice(before.length);
      } else if (options.length > 1) {
        this.print((this.promptEl.textContent ?? "") + input.value + "\n", "cmd");
        this.print(options.join("  ") + "\n");
      }
    }
  }
}

export { render };
