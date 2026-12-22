// The shell: builtins and the executor (src/builtins*.c, src/execute*.c, src/run*.c).
// A line goes lex -> expand -> parse -> execute. Pipeline stages run left to
// right, each reading the previous one's output, as the C version does with
// pipe() + fork() per stage. Builtins inside a pipeline run on a copy of the
// shell state, like a forked child, so `cd /tmp | cat` changes nothing.
import { Fs, FsError, normalize } from "./fs";
import { seed } from "./seed";
import { lex, expand, Token, SyntaxError } from "./lexer";
import { parse, Node, ParseError, Redirect } from "./parser";
import { PROGRAMS, Ctx, Result, Ui } from "./programs";

export interface Prepared { tokens: Token[]; tree: Node | null; heredocs: string[]; }
export interface Output { out: string; err: string; status: number; exit?: number; }

const BUILTINS = ["echo", "cd", "pwd", "export", "unset", "env", "exit"] as const;
type Builtin = (typeof BUILTINS)[number];
const isBuiltin = (s: string): s is Builtin => (BUILTINS as readonly string[]).includes(s);

export interface State { cwd: string; env: Map<string, string>; status: number; }

export class Shell {
  fs: Fs = seed(Object.keys(PROGRAMS));
  state: State = { cwd: "/home/guest", env: new Map(), status: 0 };
  /** Set by the terminal: the viewer and themes. Absent in scripts' output capture. */
  ui?: Ui;

  constructor() { this.reset(); }

  reset() {
    this.fs = seed(Object.keys(PROGRAMS));
    this.state = {
      cwd: "/home/guest",
      status: 0,
      env: new Map([["USER", "guest"], ["HOME", "/home/guest"], ["PATH", "/bin"], ["PWD", "/home/guest"], ["SHLVL", "1"], ["SHELL", "/bin/unix-shell"], ["LANG", "en_US.UTF-8"]]),
    };
  }

  /** Lex, expand and parse one line. Throws SyntaxError or ParseError. */
  prepare(line: string): Prepared {
    const raw = lex(line);
    const tokens: Token[] = [];
    for (const t of raw) {
      if (t.type !== "word") { tokens.push(t); continue; }
      const prev = tokens[tokens.length - 1];
      // Heredoc delimiters are not expanded (bash keeps them literal too).
      const data = prev?.type === "<<" ? t.data.replace(/['"]/g, "") : expand(t.data, this.state.env, this.state.status);
      if (data !== null) tokens.push({ type: "word", data });
    }
    const tree = parse(tokens);
    const heredocs: string[] = [];
    const walk = (n: Node | null) => {
      if (!n) return;
      if (n.type === "pipe") { walk(n.left); walk(n.right); }
      else if (n.type === "redirect") { if (n.op === "<<") heredocs.push(n.target); walk(n.next); }
    };
    walk(tree);
    return { tokens, tree, heredocs };
  }

  /** Run a prepared line. heredocBodies are the lines typed for each << in order. */
  execute(p: Prepared, heredocBodies: string[] = [], stdin = "", tty = true): Output {
    if (!p.tree) return { out: "", err: "", status: this.state.status };
    const bodies = heredocBodies.map((b) => this.expandHeredoc(b));
    const res: Output = { out: "", err: "", status: 0 };
    const stages: Node[] = [];
    for (let n: Node = p.tree; ; n = n.right) {
      if (n.type !== "pipe") { stages.push(n); break; }
      stages.push(n.left);
    }
    let input = stdin;
    stages.forEach((stage, i) => {
      const forked = stages.length > 1;
      const state = forked ? { ...this.state, env: new Map(this.state.env) } : this.state;
      const r = this.runCommand(stage, input, state, bodies, tty && i === stages.length - 1);
      res.err += r.err;
      if (i === stages.length - 1) { res.out = r.out; res.status = r.code; if (r.exit !== undefined && !forked) res.exit = r.exit; }
      input = r.out;
    });
    this.state.status = res.status;
    return res;
  }

  private expandHeredoc(body: string): string {
    return body.replace(/\$(\?|[A-Za-z_][A-Za-z0-9_]*)/g, (_, name: string) => (name === "?" ? String(this.state.status) : this.state.env.get(name) ?? ""));
  }

  private runCommand(node: Node, stdin: string, state: State, heredocs: string[], last: boolean): Result & { exit?: number } {
    // Collect redirections (execute_redirect_command): inputs and outputs, in order.
    const redirects: { op: Redirect; target: string }[] = [];
    let cmd: Node | null = node;
    if (node.type === "redirect") {
      cmd = node.command;
      for (let r: Node | null = node; r && r.type === "redirect"; r = r.next) redirects.push({ op: r.op, target: r.target });
    }
    if (!cmd || cmd.type !== "command") return { out: "", err: "", code: 0 };
    let input = stdin, outFile: { path: string; append: boolean } | null = null;
    for (const r of redirects) {
      const path = normalize(state.cwd, r.target);
      try {
        if (r.op === "<") input = this.fs.read(path);
        else if (r.op === "<<") input = heredocs.shift() ?? "";
        else {
          if (r.op === ">" || !this.fs.get(path)) this.fs.write(path, "");
          else this.fs.read(path);
          outFile = { path, append: true };
        }
      } catch (e) {
        return { out: "", err: `unix-shell: ${r.target}: ${(e as Error).message}\n`, code: 1 };
      }
    }
    const r = this.spawn(cmd.path, cmd.args, input, state, last && !outFile);
    if (outFile) {
      try { this.fs.write(outFile.path, r.out, true); } catch (e) { return { out: "", err: `unix-shell: ${outFile.path}: ${(e as Error).message}\n`, code: 1 }; }
      return { ...r, out: "" };
    }
    return r;
  }

  private spawn(path: string, args: string[], stdin: string, state: State, tty: boolean): Result & { exit?: number } {
    if (isBuiltin(path)) return this.builtin(path, args, state);
    const ctx: Ctx = { fs: this.fs, cwd: state.cwd, env: state.env, tty, ui: this.ui };
    const exec = (file: string) => {
      const e = this.fs.get(file);
      if (!e) return null;
      if (e.kind === "dir") return { out: "", err: `unix-shell: ${path}: is a directory\n`, code: 126 };
      if (!e.exec) return { out: "", err: `unix-shell: ${path}: Permission denied\n`, code: 126 };
      if (e.data.startsWith("#!")) return this.script(e.data, stdin, state);
      if (!PROGRAMS[e.data]) return { out: "", err: `unix-shell: ${path}: cannot execute binary file\n`, code: 126 };
      return PROGRAMS[e.data](args, stdin, ctx);
    };
    if (path.includes("/")) return exec(normalize(state.cwd, path)) ?? { out: "", err: `unix-shell: ${path}: No such file or directory\n`, code: 127 };
    // binary_paths.c: try each PATH entry in order.
    for (const dir of (state.env.get("PATH") ?? "").split(":").filter(Boolean)) {
      const r = exec(normalize(state.cwd, `${dir}/${path}`));
      if (r) return r;
    }
    return { out: "", err: `unix-shell: ${path}: command not found\n`, code: 127 };
  }

  private builtin(name: Builtin, args: string[], state: State): Result & { exit?: number } {
    const env = state.env;
    switch (name) {
      case "echo": {
        let i = 0;
        while (args[i] && /^-n+$/.test(args[i])) i++;
        return { out: args.slice(i).join(" ") + (i ? "" : "\n"), err: "", code: 0 };
      }
      case "cd": {
        const target = args[0] ?? env.get("HOME");
        if (target === undefined) return { out: "", err: "unix-shell: cd: HOME not set\n", code: 1 };
        const path = normalize(state.cwd, target);
        const e = this.fs.get(path);
        if (!e) return { out: "", err: `unix-shell: cd: ${target}: No such file or directory\n`, code: 1 };
        if (e.kind !== "dir") return { out: "", err: `unix-shell: cd: ${target}: Not a directory\n`, code: 1 };
        env.set("OLDPWD", state.cwd);
        state.cwd = path;
        env.set("PWD", path);
        return { out: "", err: "", code: 0 };
      }
      case "pwd": return { out: state.cwd + "\n", err: "", code: 0 };
      case "env": return { out: [...env].map(([k, v]) => `${k}=${v}\n`).join(""), err: "", code: 0 };
      case "export": {
        if (!args.length) return { out: [...env].sort().map(([k, v]) => `declare -x ${k}="${v}"\n`).join(""), err: "", code: 0 };
        let err = "", code = 0;
        for (const a of args) {
          const [k, ...v] = a.split("=");
          if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(k)) { err += `unix-shell: export: \`${a}': not a valid identifier\n`; code = 1; }
          else if (v.length) env.set(k, v.join("="));
        }
        return { out: "", err, code };
      }
      case "unset": {
        let err = "", code = 0;
        for (const a of args) {
          if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(a)) { err += `unix-shell: unset: \`${a}': not a valid identifier\n`; code = 1; }
          else env.delete(a);
        }
        return { out: "", err, code };
      }
      case "exit": {
        if (args[0] !== undefined && !/^[+-]?\d+$/.test(args[0])) return { out: "", err: `exit\nunix-shell: exit: ${args[0]}: numeric argument required\n`, code: 255, exit: 255 };
        if (args.length > 1) return { out: "", err: "exit\nunix-shell: exit: too many arguments\n", code: 1 };
        const code = args[0] === undefined ? state.status : ((Number(args[0]) % 256) + 256) % 256;
        return { out: "", err: "exit\n", code, exit: code };
      }
    }
  }

  /**
   * Run a #! script, as execve would start a new unix-shell on it: a child
   * shell with a copy of the environment and the same files. Each line runs
   * in turn; stdin goes to the first command that reads it. Heredocs are not
   * supported inside scripts.
   */
  private depth = 0;
  private script(text: string, stdin: string, state: State): Result {
    if (this.depth > 8) return { out: "", err: "unix-shell: script nesting too deep\n", code: 126 };
    const child = Object.create(Shell.prototype) as Shell;
    child.fs = this.fs;
    child.depth = this.depth + 1;
    child.state = { cwd: state.cwd, env: new Map(state.env), status: 0 };
    child.state.env.set("SHLVL", String(Number(state.env.get("SHLVL") ?? "1") + 1));
    let out = "", err = "", input = stdin;
    for (const line of text.split("\n").slice(1)) {
      if (!line.trim() || line.trimStart().startsWith("#")) continue;
      try {
        const p = child.prepare(line);
        if (p.heredocs.length) { err += "unix-shell: here-documents are not supported in scripts\n"; child.state.status = 1; continue; }
        const r = child.execute(p, [], input, false);
        if (p.tree) input = "";
        out += r.out; err += r.err;
        if (r.exit !== undefined) return { out, err, code: r.exit };
      } catch (e) { err += `unix-shell: ${(e as Error).message}\n`; child.state.status = 2; }
    }
    return { out, err, code: child.state.status };
  }

  /** Would this word run something? (builtin, program on PATH, or an executable path) */
  isCommand(word: string): boolean {
    if (!word) return false;
    if (isBuiltin(word)) return true;
    const ok = (p: string) => { const e = this.fs.get(p); return e?.kind === "file" && !!e.exec; };
    if (word.includes("/")) return ok(normalize(this.state.cwd, word));
    return (this.state.env.get("PATH") ?? "").split(":").filter(Boolean).some((d) => ok(normalize(this.state.cwd, `${d}/${word}`)));
  }

  /** Names for Tab completion: builtins, programs on PATH, then files in the cwd. */
  complete(word: string, first: boolean): string[] {
    const slash = word.lastIndexOf("/");
    const dir = slash >= 0 ? word.slice(0, slash + 1) : "";
    const base = word.slice(slash + 1);
    let names: string[] = [];
    if (first && slash < 0) names = [...BUILTINS, ...Object.keys(PROGRAMS)];
    const e = this.fs.get(normalize(this.state.cwd, dir || "."));
    if (e?.kind === "dir") names.push(...[...e.children].map(([n, c]) => n + (c.kind === "dir" ? "/" : "")));
    return [...new Set(names)].filter((n) => n.startsWith(base) && (base.startsWith(".") || !n.startsWith("."))).sort().map((n) => dir + n);
  }
}

export { SyntaxError, ParseError, FsError };
