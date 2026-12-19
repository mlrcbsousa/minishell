// A small file system, so redirections, cd and the programs in /bin have
// something real to work on. It lives in memory while the page runs and is
// saved to the browser (store.ts), so files survive a reload. Files in /bin
// are "executables": their content names the program that runs them (see
// programs.ts). Any other file with the exec bit and a #! line runs as a script.

export type Entry =
  | { kind: "dir"; children: Map<string, Entry>; mtime: number }
  | { kind: "file"; data: string; exec?: boolean; mtime: number };

/** JSON form of an entry, for saving. */
export type Saved = { d: Record<string, Saved>; t: number } | { f: string; x?: 1; t: number };

export const now = () => Date.now();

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
  root: Entry = { kind: "dir", children: new Map(), mtime: now() };

  toJSON(e: Entry = this.root): Saved {
    if (e.kind === "file") return e.exec ? { f: e.data, x: 1, t: e.mtime } : { f: e.data, t: e.mtime };
    const d: Record<string, Saved> = {};
    for (const [k, c] of e.children) d[k] = this.toJSON(c);
    return { d, t: e.mtime };
  }

  static fromJSON(s: Saved): Fs {
    const load = (s: Saved): Entry => "f" in s
      ? { kind: "file", data: s.f, exec: !!s.x, mtime: s.t }
      : { kind: "dir", children: new Map(Object.entries(s.d).map(([k, v]) => [k, load(v)])), mtime: s.t };
    const fs = new Fs();
    fs.root = load(s);
    return fs;
  }

  /** Total bytes of file data, for df and the status line. */
  size(e: Entry = this.root): number {
    return e.kind === "file" ? e.data.length : [...e.children.values()].reduce((n, c) => n + this.size(c), 0);
  }

  get(path: string): Entry | undefined {
    let e: Entry | undefined = this.root;
    for (const p of path.split("/").filter(Boolean)) {
      if (!e || e.kind !== "dir") return undefined;
      e = e.children.get(p);
    }
    return e;
  }

  private parent(path: string): [Map<string, Entry>, string, Entry & { kind: "dir" }] {
    const i = path.lastIndexOf("/");
    const dir = this.get(path.slice(0, i) || "/");
    if (!dir) throw new FsError("No such file or directory");
    if (dir.kind !== "dir") throw new FsError("Not a directory");
    return [dir.children, path.slice(i + 1), dir];
  }

  /** Put an entry at path (mv, cp). Replaces a file, refuses a directory. */
  put(path: string, e: Entry): void {
    const [dir, name, parent] = this.parent(path);
    if (!name) throw new FsError("Invalid argument");
    if (dir.get(name)?.kind === "dir") throw new FsError("Is a directory");
    dir.set(name, e);
    parent.mtime = now();
  }

  touch(path: string, t = now()): void {
    const e = this.get(path);
    if (e) e.mtime = t; else this.write(path, "", false, t);
  }

  read(path: string): string {
    const e = this.get(path);
    if (!e) throw new FsError("No such file or directory");
    if (e.kind === "dir") throw new FsError("Is a directory");
    return e.data;
  }

  write(path: string, data: string, append = false, t = now()): void {
    const [dir, name, parent] = this.parent(path);
    const e = dir.get(name);
    if (e?.kind === "dir") throw new FsError("Is a directory");
    if (e && append) { e.data += data; e.mtime = t; return; }
    if (!e) parent.mtime = t;
    dir.set(name, { kind: "file", data, exec: e?.exec, mtime: t });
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
    const [dir, name, parent] = this.parent(path);
    if (dir.has(name)) throw new FsError("File exists");
    dir.set(name, { kind: "dir", children: new Map(), mtime: now() });
    parent.mtime = now();
  }

  remove(path: string, recursive = false): void {
    const [dir, name, parent] = this.parent(path);
    const e = dir.get(name);
    if (!e) throw new FsError("No such file or directory");
    if (e.kind === "dir" && !recursive) throw new FsError("Is a directory");
    dir.delete(name);
    parent.mtime = now();
  }

  list(path: string): string[] {
    const e = this.get(path);
    if (!e) throw new FsError("No such file or directory");
    if (e.kind !== "dir") return [path.split("/").pop()!];
    return [...e.children.keys()].sort();
  }
}

