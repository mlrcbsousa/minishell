// The terminal: a scrolling transcript plus one input line, like readline.
// Up/Down walk the history, Tab completes, Ctrl+C cancels the line,
// Ctrl+L clears, Ctrl+D on an empty line exits. "<<" switches the prompt to
// "> " until the delimiter line, as in src/run_1.c.
import { Shell, Prepared } from "./shell";
import { render } from "./parser";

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

  constructor(private screen: HTMLElement, private input: HTMLInputElement, private promptEl: HTMLElement, private events: TermEvents = {}) {
    input.addEventListener("keydown", (e) => this.key(e));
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

  print(text: string, cls = "") {
    if (!text) return;
    if (text.includes("\x1b[clear]")) { this.clear(); text = text.replaceAll("\x1b[clear]", ""); if (!text) return; }
    const span = document.createElement("span");
    if (cls) span.className = cls;
    span.textContent = text;
    this.screen.insertBefore(span, this.screen.lastElementChild);
    this.transcript += text;
    this.scroll();
  }

  clear() { while (this.screen.children.length > 1) this.screen.firstElementChild!.remove(); }

  private scroll() { this.screen.scrollTop = this.screen.scrollHeight; }

  private echo(line: string) {
    const p = this.promptEl.textContent ?? "";
    this.print(p, "prompt");
    this.print(line + "\n", "cmd");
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
      this.print(`minishell: ${msg}\n`, "err");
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
      this.print(`[minishell exited with status ${r.exit}. Press Enter to start a new one.]\n`, "note");
      this.setPrompt("");
    }
  }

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
      requestAnimationFrame(() => input.setSelectionRange(input.value.length, input.value.length));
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
