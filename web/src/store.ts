// Saves the session in this browser: files, cwd, environment, history and
// the time of the last visit. IndexedDB holds it (no size worries for the
// sources); localStorage is the fallback when IndexedDB is unavailable
// (some private modes). The key is versioned so a format change starts fresh.
import { Fs, Saved } from "./fs";

export interface Session { v: 1; fs: Saved; cwd: string; env: [string, string][]; history: string[]; status: number; lastLogin: number; }

const KEY = "unix-shell.session.v1";
const DB = "unix-shell", STORE = "kv";

function db(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idb<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest): Promise<T> {
  const d = await db();
  return new Promise((resolve, reject) => {
    const req = fn(d.transaction(STORE, mode).objectStore(STORE));
    req.onsuccess = () => { resolve(req.result as T); d.close(); };
    req.onerror = () => { reject(req.error); d.close(); };
  });
}

export async function load(): Promise<Session | null> {
  try { const s = await idb<Session | undefined>("readonly", (st) => st.get(KEY)); if (s?.v === 1) return s; }
  catch { /* fall back */ }
  try { const s = JSON.parse(localStorage.getItem(KEY) ?? "null"); return s?.v === 1 ? s : null; } catch { return null; }
}

export async function save(s: Session): Promise<void> {
  try { await idb("readwrite", (st) => st.put(s, KEY)); return; } catch { /* fall back */ }
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* full or blocked: keep running in memory */ }
}

export async function wipe(): Promise<void> {
  try { await idb("readwrite", (st) => st.delete(KEY)); } catch { /* ignore */ }
  try { localStorage.removeItem(KEY); } catch { /* ignore */ }
}

export { Fs };
