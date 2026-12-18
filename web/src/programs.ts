// The programs in /bin. In the C shell these are real binaries found through
// PATH and started with fork + execve; here each is a small function that
// takes argv and stdin and returns stdout, stderr and an exit code.
import { Fs, FsError, normalize } from "./fs";

export interface Ctx { fs: Fs; cwd: string; env: Map<string, string>; }
export interface Result { out: string; err: string; code: number; }
type Program = (args: string[], stdin: string, ctx: Ctx) => Result;

const ok = (out = ""): Result => ({ out, err: "", code: 0 });
const lines = (s: string) => (s.endsWith("\n") ? s.slice(0, -1) : s).split("\n").filter((_, i, a) => !(a.length === 1 && a[0] === ""));
const joined = (l: string[]) => (l.length ? l.join("\n") + "\n" : "");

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
      if (f.has("l")) {
        out += names.map((n) => {
          const c = e.kind === "dir" ? ctx.fs.get(normalize(abs, n)) : e;
          const dir = c?.kind === "dir";
          const size = c && c.kind === "file" ? c.data.length : 4096;
          const mode = dir ? "drwxr-xr-x" : c && c.kind === "file" && c.exec ? "-rwxr-xr-x" : "-rw-r--r--";
          return `${mode} 1 guest guest ${String(size).padStart(5)} Dec 18 12:00 ${n}`;
        }).join("\n") + (names.length ? "\n" : "");
      } else out += joined(names);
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
      else out += matched.map(([l, n]) => `${prefix}${f.has("n") ? `${n}:` : ""}${l}\n`).join("");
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
      try { if (!ctx.fs.get(p)) ctx.fs.write(p, ""); } catch (e) { err += `touch: cannot touch '${a}': ${(e as Error).message}\n`; code = 1; }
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
    "Keys: Up/Down history, Tab completes, Ctrl+C cancels, Ctrl+L clears, Ctrl+D exits.",
    "",
  ].join("\n")),
};

export { FsError };
