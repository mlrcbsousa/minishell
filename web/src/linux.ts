// /demo/linux/: a PC emulated in WebAssembly (v86) boots a tiny Linux whose
// init starts the real C minishell on the serial port. xterm.js is the
// terminal. Everything is static files; nothing runs on a server.
import { V86 } from "v86";
import { Terminal } from "@xterm/xterm";
import { FitAddon } from "@xterm/addon-fit";

// /home/guest is kept in IndexedDB between visits: the guest sends a tarball
// (uuencode -m text) on the second serial port whenever its files change,
// and gets the last one back at boot. See sandbox/inside.sh.
const DB = "minishell-linux", STORE = "kv", KEY = "home.v1";
function idb<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest): Promise<T> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open(DB, 1);
    open.onupgradeneeded = () => open.result.createObjectStore(STORE);
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const req = fn(open.result.transaction(STORE, mode).objectStore(STORE));
      req.onsuccess = () => { resolve(req.result as T); open.result.close(); };
      req.onerror = () => { reject(req.error); open.result.close(); };
    };
  });
}
const loadHome = () => idb<{ text: string; at: number } | undefined>("readonly", (s) => s.get(KEY)).catch(() => undefined);
const saveHome = (text: string) => idb("readwrite", (s) => s.put({ text, at: Date.now() }, KEY));
const wipeHome = () => idb("readwrite", (s) => s.delete(KEY)).catch(() => {});

const $ = <T extends HTMLElement>(s: string) => document.querySelector(s) as T;
const status = $<HTMLElement>("[data-status]");
const boot = $<HTMLElement>("#boot"), progress = $<HTMLProgressElement>("[data-progress]"), detail = $<HTMLElement>("[data-boot-detail]");

function palette() {
  const cs = getComputedStyle(document.documentElement), v = (k: string) => cs.getPropertyValue(`--${k}`).trim();
  return {
    background: v("bg"), foreground: v("fg"), cursor: v("accent"), selectionBackground: v("border"),
    black: v("faint"), red: v("a-red"), green: v("a-green"), yellow: v("a-yellow"), blue: v("a-blue"), magenta: v("a-magenta"), cyan: v("a-cyan"), white: v("fg"),
    brightBlack: v("muted-fg"), brightRed: v("a-red"), brightGreen: v("a-green"), brightYellow: v("a-yellow"), brightBlue: v("a-blue"), brightMagenta: v("a-magenta"), brightCyan: v("a-cyan"), brightWhite: v("fg"),
  };
}

const coarse = matchMedia("(pointer: coarse)").matches;
const term = new Terminal({ fontFamily: getComputedStyle(document.documentElement).getPropertyValue("--mono"), fontSize: coarse ? 15 : 14, theme: palette(), cursorBlink: true, convertEol: false, scrollback: 5000 });
const fit = new FitAddon();
term.loadAddon(fit);
term.open($("#term"));
fit.fit();
addEventListener("resize", () => fit.fit());
// Measure again once the web font is in, or the columns are computed for the fallback font.
const fontsReady = document.fonts.ready.then(() => { term.options.fontFamily = getComputedStyle(document.documentElement).getPropertyValue("--mono"); fit.fit(); });

let emu: V86 | null = null;
let shown = "";
const started = performance.now();

document.addEventListener("themechange", () => { term.options.theme = palette(); });

function start() {
  fit.fit();
  boot.hidden = false;
  progress.removeAttribute("value");
  term.reset();
  shown = "";
  const { cols, rows } = term;
  emu = new V86({
    wasm_path: "./v86.wasm",
    memory_size: 96 * 1024 * 1024,
    vga_memory_size: 2 * 1024 * 1024,
    bios: { url: "./seabios.bin" },
    vga_bios: { url: "./vgabios.bin" },
    bzimage: { url: "./bzImage" },
    initrd: { url: "./initrd.gz" },
    cmdline: `console=ttyS0 quiet loglevel=0 tsc=reliable mitigations=off random.trust_cpu=on cols=${cols} rows=${rows}`,
    autostart: true,
    disable_keyboard: true,
    disable_mouse: true,
    disable_speaker: true,
    uart1: true,
  });
  // Second serial port: the file sync channel.
  let line = "", block: string[] | null = null;
  emu.add_listener("serial1-output-byte", (b: number) => {
    if (b !== 10) { line += String.fromCharCode(b); return; }
    const l = line.replace(/\r$/, ""); line = "";
    if (l === "HELLO") {
      // "END" after the data: the guest's sed reads one line ahead of the end marker.
      void loadHome().then(async (saved) => {
        const data = new TextEncoder().encode((saved ? saved.text : "NONE\n") + "END\n");
        for (let i = 0; i < data.length && emu; i += 1024) { emu.serial_send_bytes(1, data.subarray(i, i + 1024)); await new Promise((r) => setTimeout(r, 5)); }
      });
    } else if (l.startsWith("begin-base64")) block = [l];
    else if (block) {
      block.push(l);
      if (l === "====") {
        const text = block.join("\n") + "\n"; block = null;
        if (text.length < 8e6) void saveHome(text).then(() => {
          document.documentElement.dataset.homeSaved = String(Date.now());
          status.textContent = `Files saved in this browser at ${new Date().toLocaleTimeString()} (${(text.length / 1024).toFixed(0)} KB)`;
        });
      }
    }
  });
  emu.add_listener("download-progress", (e: { file_name: string; loaded: number; total: number }) => {
    if (e.total) { progress.max = e.total; progress.value = e.loaded; }
    detail.textContent = `Downloading ${e.file_name.split("/").pop()} ${(e.loaded / 1e6).toFixed(1)} MB`;
  });
  emu.add_listener("emulator-ready", () => { detail.textContent = "Booting Linux…"; progress.removeAttribute("value"); });
  // Batch serial bytes into one write per frame; xterm decodes UTF-8 itself.
  let pending: number[] = [], queued = false;
  emu.add_listener("serial0-output-byte", (b: number) => {
    pending.push(b);
    if (!queued) { queued = true; requestAnimationFrame(() => {
      const bytes = Uint8Array.from(pending); pending = []; queued = false;
      term.write(bytes);
      shown += new TextDecoder().decode(bytes);
      if (!boot.hidden && /\$ $/.test(shown)) {
        boot.hidden = true;
        document.documentElement.dataset.booted = String(Math.round(performance.now() - started));
        term.focus();
      }
      if (shown.length > 20000) shown = shown.slice(-10000);
    }); }
  });
}

term.onData((d) => emu?.serial0_send(d));
document.querySelectorAll<HTMLButtonElement>("[data-key]").forEach((b) => b.addEventListener("click", () => { emu?.serial0_send(b.dataset.key!); term.focus(); }));
$("[data-wipe]").addEventListener("click", async () => { await wipeHome(); await emu?.destroy(); emu = null; status.textContent = "Files wiped: a brand new machine."; start(); });
$("[data-restart]").addEventListener("click", async () => { await emu?.destroy(); emu = null; start(); });

void fontsReady.then(start, start);
// For tests and the console: read the screen, type a line.
(globalThis as { linux?: unknown }).linux = {
  text: () => { const b = term.buffer.active; let s = ""; for (let i = 0; i < b.length; i++) s += (b.getLine(i)?.translateToString(true) ?? "") + "\n"; return s; },
  type: (s: string) => emu?.serial0_send(s),
};
