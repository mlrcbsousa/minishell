// A small in-memory file system, so redirections, cd and the programs in /bin
// have something real to work on. Files in /bin are "executables": their
// content names the program that runs them (see programs.ts).

export type Entry = { kind: "dir"; children: Map<string, Entry> } | { kind: "file"; data: string; exec?: boolean };

export class FsError extends Error {}

export function normalize(cwd: string, path: string): string {
  const parts = (path.startsWith("/") ? path : `${cwd}/${path}`).split("/");
  const out: string[] = [];
  for (const p of parts) {
    if (!p || p === ".") continue;
    if (p === "..") out.pop(); else out.push(p);
  }
  return "/" + out.join("/");
}

export class Fs {
  root: Entry = { kind: "dir", children: new Map() };

  get(path: string): Entry | undefined {
    let e: Entry | undefined = this.root;
    for (const p of path.split("/").filter(Boolean)) {
      if (!e || e.kind !== "dir") return undefined;
      e = e.children.get(p);
    }
    return e;
  }

  private parent(path: string): [Map<string, Entry>, string] {
    const i = path.lastIndexOf("/");
    const dir = this.get(path.slice(0, i) || "/");
    if (!dir) throw new FsError("No such file or directory");
    if (dir.kind !== "dir") throw new FsError("Not a directory");
    return [dir.children, path.slice(i + 1)];
  }

  read(path: string): string {
    const e = this.get(path);
    if (!e) throw new FsError("No such file or directory");
    if (e.kind === "dir") throw new FsError("Is a directory");
    return e.data;
  }

  write(path: string, data: string, append = false): void {
    const [dir, name] = this.parent(path);
    const e = dir.get(name);
    if (e?.kind === "dir") throw new FsError("Is a directory");
    if (e && append) e.data += data; else dir.set(name, { kind: "file", data, exec: e?.exec });
  }

  mkdir(path: string, parents = false): void {
    if (parents) {
      let cur = "";
      for (const p of path.split("/").filter(Boolean)) {
        cur += "/" + p;
        const e = this.get(cur);
        if (!e) this.mkdir(cur);
        else if (e.kind !== "dir") throw new FsError("Not a directory");
      }
      return;
    }
    const [dir, name] = this.parent(path);
    if (dir.has(name)) throw new FsError("File exists");
    dir.set(name, { kind: "dir", children: new Map() });
  }

  remove(path: string, recursive = false): void {
    const [dir, name] = this.parent(path);
    const e = dir.get(name);
    if (!e) throw new FsError("No such file or directory");
    if (e.kind === "dir" && !recursive) throw new FsError("Is a directory");
    dir.delete(name);
  }

  list(path: string): string[] {
    const e = this.get(path);
    if (!e) throw new FsError("No such file or directory");
    if (e.kind !== "dir") return [path.split("/").pop()!];
    return [...e.children.keys()].sort();
  }
}

/** The starting tree: a home directory with a few files to play with. */
export function seed(programs: string[]): Fs {
  const fs = new Fs();
  for (const d of ["/bin", "/home/guest/notes", "/tmp", "/etc"]) fs.mkdir(d, true);
  for (const p of programs) fs.write(`/bin/${p}`, p), ((fs.get(`/bin/${p}`) as { exec?: boolean }).exec = true);
  fs.write("/etc/motd", "Welcome to minishell, running in your browser.\n");
  fs.write("/home/guest/README", [
    "This is a TypeScript port of minishell, a small Unix shell written in C.",
    "The lexer, parser and executor follow the C code; the programs in /bin",
    "and the files you see live in memory and reset when you reload.",
    "",
    "Try:  help | head -n 5     cat fruits | sort | uniq -c",
    "      echo \"$USER is in $PWD\" > who.txt     cat << EOF",
    "",
  ].join("\n"));
  fs.write("/home/guest/fruits", ["banana", "apple", "cherry", "apple", "banana", "apple", "date", ""].join("\n"));
  fs.write("/home/guest/notes/todo.txt", ["write the lexer", "write the parser", "handle signals", "pass the evaluation", ""].join("\n"));
  fs.write("/home/guest/notes/grammar.txt", [
    "<command line>   ::= <command> '|' <command line> | <command>",
    "<command>        ::= <simple command> <redirections> | <simple command>",
    "<simple command> ::= <cmd path> <token list>",
    "",
  ].join("\n"));
  return fs;
}
