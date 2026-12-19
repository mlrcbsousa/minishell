// The programs in /bin. In the C shell these are real binaries found through
// PATH and started with fork + execve; here each is a small function that
// takes argv and stdin and returns stdout, stderr and an exit code.
import { Fs, FsError, Entry, normalize } from "./fs";

/** What a program can ask of the page: open the viewer, switch theme. */
export interface Ui {
  open(title: string, text: string, path: string | null, edit: boolean): void;
  theme(name?: string): { current: string; names: string[]; ok: boolean };
}
/** tty: stdout is the screen (last stage, no redirection), so colour and the viewer are allowed. */
export interface Ctx { fs: Fs; cwd: string; env: Map<string, string>; tty?: boolean; ui?: Ui; }
export interface Result { out: string; err: string; code: number; }
type Program = (args: string[], stdin: string, ctx: Ctx) => Result;

const ok = (out = ""): Result => ({ out, err: "", code: 0 });
const lines = (s: string) => (s.endsWith("\n") ? s.slice(0, -1) : s).split("\n").filter((_, i, a) => !(a.length === 1 && a[0] === ""));
const joined = (l: string[]) => (l.length ? l.join("\n") + "\n" : "");
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** ls -l date: "Mar 12 16:56" this year, "Mar 12  2022" otherwise, like coreutils. */
function lsDate(t: number) {
  const d = new Date(t), p = (n: number) => String(n).padStart(2, "0");
  const recent = Date.now() - t < 182 * 864e5;
  return `${MONTHS[d.getMonth()]} ${String(d.getDate()).padStart(2)} ${recent ? `${p(d.getHours())}:${p(d.getMinutes())}` : ` ${d.getFullYear()}`}`;
}
/** ANSI colour, only when writing to the screen. */
const paint = (ctx: Ctx, code: string, s: string) => (ctx.tty ? `\x1b[${code}m${s}\x1b[0m` : s);
const colourOf = (e: Entry | undefined) => (e?.kind === "dir" ? "1;34" : e?.exec ? "1;32" : "");
const err = (msg: string, code = 1): Result => ({ out: "", err: msg, code });

/** Split leading -abc flags from operands. "-n 5" style values are read by the program. */
function flags(args: string[], withValue = ""): [Set<string>, Map<string, string>, string[]] {
  const set = new Set<string>(), values = new Map<string, string>(), rest: string[] = [];
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a.startsWith("-") && a.length > 1 && !rest.length && !/^-\d/.test(a)) {
      for (let j = 1; j < a.length; j++) {
        const f = a[j];
        if (withValue.includes(f)) { values.set(f, a.slice(j + 1) || args[++i] || ""); break; }
        set.add(f);
      }
    } else if (/^-\d+$/.test(a) && withValue.includes("n") && !rest.length) values.set("n", a.slice(1));
    else rest.push(a);
  }
  return [set, values, rest];
}

/** Read each operand (or stdin when there are none). Errors go to stderr, like cat. */
function inputs(name: string, files: string[], stdin: string, ctx: Ctx): [string[], string, number] {
  if (!files.length) return [[stdin], "", 0];
  const out: string[] = []; let err = "", code = 0;
  for (const f of files) {
    try { out.push(f === "-" ? stdin : ctx.fs.read(normalize(ctx.cwd, f))); }
    catch (e) { err += `${name}: ${f}: ${(e as Error).message}\n`; code = 1; }
  }
  return [out, err, code];
}

export const PROGRAMS: Record<string, Program> = {
  ls(args, _in, ctx) {
    const [f, , paths] = flags(args);
    let out = "", err = "", code = 0;
    const targets = paths.length ? paths : ["."];
    targets.forEach((p, i) => {
      const abs = normalize(ctx.cwd, p);
      const e = ctx.fs.get(abs);
      if (!e) { err += `ls: cannot access '${p}': No such file or directory\n`; code = 2; return; }
      let names = e.kind === "dir" ? [...e.children.keys()].sort() : [p];
      if (!f.has("a")) names = names.filter((n) => !n.startsWith("."));
      else if (e.kind === "dir") names = [".", "..", ...names];
      if (targets.length > 1 && e.kind === "dir") out += `${i ? "\n" : ""}${p}:\n`;
      const entry = (n: string) => (e.kind === "dir" ? ctx.fs.get(normalize(abs, n)) : e);
      const name = (n: string) => { const c = colourOf(entry(n)); return c ? paint(ctx, c, n) : n; };
      if (f.has("l")) {
        out += `total ${names.length * 4}\n` + names.map((n) => {
          const c = entry(n);
          const dir = c?.kind === "dir";
          const size = c && c.kind === "file" ? new TextEncoder().encode(c.data).length : 4096;
          const mode = dir ? "drwxr-xr-x" : c && c.kind === "file" && c.exec ? "-rwxr-xr-x" : "-rw-r--r--";
          const owner = abs.startsWith("/home/guest") ? "guest guest" : "root  root ";
          return `${mode} ${dir ? 2 : 1} ${owner} ${String(size).padStart(5)} ${lsDate(c?.mtime ?? Date.now())} ${name(n)}`;
        }).join("\n") + (names.length ? "\n" : "");
      } else out += ctx.tty && !f.has("1") ? (names.length ? names.map(name).join("  ") + "\n" : "") : joined(names);
    });
    return { out, err, code };
  },
  cat(args, stdin, ctx) {
    const [, , files] = flags(args);
    const [data, err, code] = inputs("cat", files, stdin, ctx);
    return { out: data.join(""), err, code };
  },
  wc(args, stdin, ctx) {
    const [f, , files] = flags(args);
    const [data, err, code] = inputs("wc", files, stdin, ctx);
    const all = !f.has("l") && !f.has("w") && !f.has("c");
    const count = (s: string) => [
      ...(all || f.has("l") ? [s.split("\n").length - 1] : []),
      ...(all || f.has("w") ? [s.split(/\s+/).filter(Boolean).length] : []),
      ...(all || f.has("c") ? [new TextEncoder().encode(s).length] : []),
    ];
    const row = (n: number[], name?: string) => (files.length || n.length > 1 ? n.map((x) => String(x).padStart(7)).join(" ") : String(n[0])) + (name ? ` ${name}` : "");
    let out = data.map((d, i) => row(count(d), files[i])).join("\n") + "\n";
    if (files.length > 1) out += row(count(data.join("")), "total") + "\n";
    return { out, err, code };
  },
  grep(args, stdin, ctx) {
    const [f, , rest] = flags(args);
    const [pattern, ...files] = rest;
    if (pattern === undefined) return { out: "", err: "usage: grep [-icvn] pattern [file ...]\n", code: 2 };
    let re: RegExp;
    try { re = new RegExp(pattern, f.has("i") ? "i" : ""); } catch { return { out: "", err: `grep: invalid pattern '${pattern}'\n`, code: 2 }; }
    const [data, err, code] = inputs("grep", files, stdin, ctx);
    let out = "", hits = 0;
    data.forEach((d, i) => {
      const prefix = files.length > 1 ? `${files[i]}:` : "";
      const matched = lines(d).map((l, n) => [l, n + 1] as const).filter(([l]) => re.test(l) !== f.has("v"));
      hits += matched.length;
      if (f.has("c")) out += `${prefix}${matched.length}\n`;
      else out += matched.map(([l, n]) => {
        const shown = ctx.tty && !f.has("v") ? l.replace(new RegExp(re.source, re.flags + "g"), (m) => (m ? paint(ctx, "1;31", m) : m)) : l;
        return `${prefix ? paint(ctx, "35", prefix) : ""}${f.has("n") ? `${paint(ctx, "32", String(n))}:` : ""}${shown}\n`;
      }).join("");
    });
    return { out, err, code: code || (hits ? 0 : 1) };
  },
  head(args, stdin, ctx) {
    const [, v, files] = flags(args, "n");
    const [data, err, code] = inputs("head", files, stdin, ctx);
    return { out: data.map((d) => joined(lines(d).slice(0, Number(v.get("n") ?? 10)))).join(""), err, code };
  },
  tail(args, stdin, ctx) {
    const [, v, files] = flags(args, "n");
    const n = Number(v.get("n") ?? 10);
    const [data, err, code] = inputs("tail", files, stdin, ctx);
    return { out: data.map((d) => joined(n ? lines(d).slice(-n) : [])).join(""), err, code };
  },
  sort(args, stdin, ctx) {
    const [f, , files] = flags(args);
    const [data, err, code] = inputs("sort", files, stdin, ctx);
    const l = lines(data.join(""));
    l.sort(f.has("n") ? (a, b) => parseFloat(a) - parseFloat(b) || (a < b ? -1 : 1) : (a, b) => (a < b ? -1 : a > b ? 1 : 0));
    if (f.has("r")) l.reverse();
    return { out: joined(f.has("u") ? [...new Set(l)] : l), err, code };
  },
  uniq(args, stdin, ctx) {
    const [f, , files] = flags(args);
    const [data, err, code] = inputs("uniq", files.slice(0, 1), stdin, ctx);
    const groups: [string, number][] = [];
    for (const l of lines(data.join(""))) {
      const g = groups[groups.length - 1];
      if (g && g[0] === l) g[1]++; else groups.push([l, 1]);
    }
    return { out: joined(groups.map(([l, n]) => (f.has("c") ? `${String(n).padStart(7)} ${l}` : l))), err, code };
  },
  tr(args, stdin) {
    const [f, , [a = "", b = ""]] = flags(args);
    const expand = (s: string) => s.replace(/(.)-(.)/g, (_, x: string, y: string) => {
      let r = ""; for (let c = x.charCodeAt(0); c <= y.charCodeAt(0); c++) r += String.fromCharCode(c); return r;
    }).replace(/\\n/g, "\n");
    const from = expand(a), to = expand(b);
    let out = "";
    for (const c of stdin) {
      const i = from.indexOf(c);
      if (i < 0) out += c; else if (!f.has("d")) out += to[Math.min(i, to.length - 1)] ?? "";
    }
    return ok(out);
  },
  rev: (args, stdin, ctx) => {
    const [data, err, code] = inputs("rev", args, stdin, ctx);
    return { out: joined(lines(data.join("")).map((l) => [...l].reverse().join(""))), err, code };
  },
  touch(args, _in, ctx) {
    let err = "", code = 0;
    for (const a of args) {
      const p = normalize(ctx.cwd, a);
      try { ctx.fs.touch(p); } catch (e) { err += `touch: cannot touch '${a}': ${(e as Error).message}\n`; code = 1; }
    }
    return { out: "", err, code };
  },
  mkdir(args, _in, ctx) {
    const [f, , dirs] = flags(args);
    let err = "", code = 0;
    for (const d of dirs) {
      try { ctx.fs.mkdir(normalize(ctx.cwd, d), f.has("p")); } catch (e) { err += `mkdir: cannot create directory '${d}': ${(e as Error).message}\n`; code = 1; }
    }
    return { out: "", err, code };
  },
  rm(args, _in, ctx) {
    const [f, , files] = flags(args);
    let err = "", code = 0;
    for (const a of files) {
      try { ctx.fs.remove(normalize(ctx.cwd, a), f.has("r")); }
      catch (e) { if (!f.has("f")) { err += `rm: cannot remove '${a}': ${(e as Error).message}\n`; code = 1; } }
    }
    return { out: "", err, code };
  },
  printf(args) {
    const [fmt = "", ...rest] = args;
    let i = 0, out = "";
    do {
      out += fmt.replace(/\\n/g, "\n").replace(/\\t/g, "\t").replace(/%([sd%])/g, (_, c: string) => (c === "%" ? "%" : c === "d" ? String(parseInt(rest[i++] ?? "0") || 0) : rest[i++] ?? ""));
    } while (i < rest.length && /%[sd]/.test(fmt));
    return ok(out);
  },
  seq(args) {
    const n = args.map(Number);
    const [from, step, to] = n.length >= 3 ? n : n.length === 2 ? [n[0], 1, n[1]] : [1, 1, n[0] ?? 1];
    const out: number[] = [];
    for (let x = from; step > 0 ? x <= to : x >= to; x += step) { out.push(x); if (out.length > 10000) break; }
    return ok(joined(out.map(String)));
  },
  cp(args, _in, ctx) {
    const [f, , paths] = flags(args);
    if (paths.length < 2) return err("cp: missing destination file operand\n");
    const dest = paths.pop()!;
    const dAbs = normalize(ctx.cwd, dest);
    const dIsDir = ctx.fs.get(dAbs)?.kind === "dir";
    if (paths.length > 1 && !dIsDir) return err(`cp: target '${dest}' is not a directory\n`);
    let e = "", code = 0;
    const clone = (x: Entry): Entry => x.kind === "file" ? { ...x, mtime: Date.now() } : { kind: "dir", mtime: Date.now(), children: new Map([...x.children].map(([k, v]) => [k, clone(v)])) };
    for (const src of paths) {
      const s = ctx.fs.get(normalize(ctx.cwd, src));
      if (!s) { e += `cp: cannot stat '${src}': No such file or directory\n`; code = 1; continue; }
      if (s.kind === "dir" && !f.has("r") && !f.has("R")) { e += `cp: -r not specified; omitting directory '${src}'\n`; code = 1; continue; }
      try { ctx.fs.put(dIsDir ? normalize(dAbs, src.split("/").filter(Boolean).pop()!) : dAbs, clone(s)); }
      catch (x) { e += `cp: cannot create '${dest}': ${(x as Error).message}\n`; code = 1; }
    }
    return { out: "", err: e, code };
  },
  mv(args, _in, ctx) {
    const [, , paths] = flags(args);
    if (paths.length < 2) return err("mv: missing destination file operand\n");
    const dest = paths.pop()!;
    const dAbs = normalize(ctx.cwd, dest);
    const dIsDir = ctx.fs.get(dAbs)?.kind === "dir";
    let e = "", code = 0;
    for (const src of paths) {
      const sAbs = normalize(ctx.cwd, src);
      const s = ctx.fs.get(sAbs);
      if (!s) { e += `mv: cannot stat '${src}': No such file or directory\n`; code = 1; continue; }
      const to = dIsDir ? normalize(dAbs, sAbs.split("/").pop()!) : dAbs;
      if (to === sAbs) continue;
      if (to.startsWith(sAbs + "/")) { e += `mv: cannot move '${src}' to a subdirectory of itself\n`; code = 1; continue; }
      try { ctx.fs.put(to, s); ctx.fs.remove(sAbs, true); }
      catch (x) { e += `mv: cannot move '${src}': ${(x as Error).message}\n`; code = 1; }
    }
    return { out: "", err: e, code };
  },
  chmod(args, _in, ctx) {
    const [mode, ...files] = args;
    if (!mode || !files.length) return err("usage: chmod +x|-x|755|644 file ...\n");
    const on = /^\+x$|^[ugoa]*\+x$|^[0-7]*[1357][0-7]*$/.test(mode), off = /^-x$|^[ugoa]*-x$|^[0-7]*[0246][0246]$/.test(mode);
    if (!on && !off) return err(`chmod: invalid mode: '${mode}'\n`);
    let e = "", code = 0;
    for (const f of files) {
      const x = ctx.fs.get(normalize(ctx.cwd, f));
      if (!x) { e += `chmod: cannot access '${f}': No such file or directory\n`; code = 1; continue; }
      if (x.kind === "file") { x.exec = on; x.mtime = Date.now(); }
    }
    return { out: "", err: e, code };
  },
  tree(args, _in, ctx) {
    const [, , [p = "."]] = flags(args);
    const root = ctx.fs.get(normalize(ctx.cwd, p));
    if (!root || root.kind !== "dir") return err(`${p} [error opening dir]\n`, 2);
    let dirs = 0, files = 0;
    const walk = (e: Entry & { kind: "dir" }, pad: string): string => {
      const names = [...e.children.keys()].filter((n) => !n.startsWith(".")).sort();
      return names.map((n, i) => {
        const c = e.children.get(n)!, last = i === names.length - 1;
        if (c.kind === "dir") dirs++; else files++;
        const line = `${pad}${last ? "└── " : "├── "}${colourOf(c) ? paint(ctx, colourOf(c), n) : n}\n`;
        return line + (c.kind === "dir" ? walk(c, pad + (last ? "    " : "│   ")) : "");
      }).join("");
    };
    const body = walk(root, "");
    return ok(`${paint(ctx, "1;34", p)}\n${body}\n${dirs} director${dirs === 1 ? "y" : "ies"}, ${files} file${files === 1 ? "" : "s"}\n`);
  },
  df(_a, _i, ctx) {
    const used = Math.ceil(ctx.fs.size() / 1024), total = 5 * 1024;
    return ok(`Filesystem     1K-blocks  Used Available Use% Mounted on\nbrowser            ${total}  ${String(used).padStart(4)}      ${String(total - used).padStart(4)}  ${String(Math.round((used / total) * 100)).padStart(2)}% /\n`);
  },
  less(args, stdin, ctx) { return view("less", args, stdin, ctx, false); },
  view(args, stdin, ctx) { return view("view", args, stdin, ctx, false); },
  edit(args, stdin, ctx) { return view("edit", args, stdin, ctx, true); },
  nano(args, stdin, ctx) { return view("nano", args, stdin, ctx, true); },
  theme(args, _in, ctx) {
    if (!ctx.ui) return err("theme: no screen\n");
    const want = args[0] === "list" ? undefined : args[0];
    const r = ctx.ui.theme(want);
    if (want && !r.ok) return err(`theme: unknown theme '${want}'. Try: ${r.names.join(" ")}\n`);
    if (want) return ok();
    return ok(r.names.map((n) => (n === r.current ? `* ${paint(ctx, "1;32", n)}` : `  ${n}`)).join("\n") + "\n");
  },
  true: () => ok(),
  false: () => ({ out: "", err: "", code: 1 }),
  whoami: (_a, _i, ctx) => ok(`${ctx.env.get("USER") ?? "guest"}\n`),
  uname: (args) => ok(args.includes("-a") ? "Browser minishell 1.0 TypeScript wasm-free x86_64\n" : "Browser\n"),
  date: () => ok(new Date().toString() + "\n"),
  sleep: () => ok(),
  clear: () => ok("\x1b[clear]"),
  help: () => ok([
    "minishell builtins (run inside the shell, as in the C version):",
    "  echo [-n] [arg ...]    cd [dir]    pwd    export [NAME=value ...]",
    "  unset NAME ...         env         exit [n]",
    "",
    "Syntax:",
    "  cmd | cmd              pipe stdout into the next command",
    "  < file  > file  >> file  << DELIM    redirections (after the command)",
    "  'single' \"double $VAR\" $? $NAME      quoting and expansion",
    "",
    "Programs in /bin: " + Object.keys(PROGRAMS).sort().join(" "),
    "",
    "Files: less FILE to read, edit FILE to change, chmod +x FILE then ./FILE runs a #! script.",
    "Looks: theme list, theme NAME. Your files are saved in this browser; Reset wipes them.",
    "",
    "Keys: Up/Down history, Tab completes, Ctrl+C cancels, Ctrl+L clears, Ctrl+D exits.",
    "",
  ].join("\n")),
};

/** less/view/edit: open the viewer when on the screen, else behave like cat. */
function view(name: string, args: string[], stdin: string, ctx: Ctx, edit: boolean): Result {
  const [, , files] = flags(args);
  const file = files[0];
  if (!ctx.tty || !ctx.ui) {
    if (edit) return err(`${name}: standard output is not a terminal\n`);
    const [data, e, code] = inputs(name, files, stdin, ctx);
    return { out: data.join(""), err: e, code };
  }
  if (!file) {
    if (edit || !stdin) return err(`${name}: missing filename ("${name} FILE")\n`);
    ctx.ui.open("(standard input)", stdin, null, false);
    return ok();
  }
  const path = normalize(ctx.cwd, file);
  const e = ctx.fs.get(path);
  if (e?.kind === "dir") return err(`${name}: ${file}: Is a directory\n`);
  if (!e && !edit) return err(`${name}: ${file}: No such file or directory\n`);
  if (edit && path.startsWith("/bin/")) return err(`${name}: ${file}: Read-only file system\n`);
  if (edit && !e) { try { ctx.fs.write(path, ""); } catch (x) { return err(`${name}: ${file}: ${(x as Error).message}\n`); } }
  ctx.ui.open(file, e?.kind === "file" ? e.data : "", path, edit);
  return ok();
}

export { FsError };
