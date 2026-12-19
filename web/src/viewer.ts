// The text viewer and editor behind `less`, `view` and `edit`: a full-screen
// dialog with line numbers and syntax colours. Edit switches to a textarea;
// Save writes back to the file system. q or Esc closes in view mode,
// Ctrl+S saves in edit mode.
import { highlightFile, toNodes } from "./highlight";

export interface ViewerHost {
  isCommand(w: string): boolean;
  save(path: string, text: string): void;
  closed(): void;
}

export class Viewer {
  private dlg = document.querySelector<HTMLDialogElement>("#viewer")!;
  private title = this.dlg.querySelector<HTMLElement>("[data-v-title]")!;
  private info = this.dlg.querySelector<HTMLElement>("[data-v-info]")!;
  private gutter = this.dlg.querySelector<HTMLElement>("[data-v-gutter]")!;
  private code = this.dlg.querySelector<HTMLElement>("[data-v-code]")!;
  private area = this.dlg.querySelector<HTMLTextAreaElement>("[data-v-area]")!;
  private editBtn = this.dlg.querySelector<HTMLButtonElement>("[data-v-edit]")!;
  private saveBtn = this.dlg.querySelector<HTMLButtonElement>("[data-v-save]")!;
  private wrapBtn = this.dlg.querySelector<HTMLButtonElement>("[data-v-wrap]")!;
  private path: string | null = null;
  private name = "";
  private text = "";
  private editing = false;
  private dirty = false;

  constructor(private host: ViewerHost) {
    this.dlg.querySelector("[data-v-close]")!.addEventListener("click", () => this.close());
    this.editBtn.addEventListener("click", () => this.setEditing(!this.editing));
    this.saveBtn.addEventListener("click", () => this.save());
    this.wrapBtn.addEventListener("click", () => {
      const on = !this.dlg.classList.contains("wrap");
      this.dlg.classList.toggle("wrap", on);
      this.wrapBtn.setAttribute("aria-pressed", String(on));
    });
    this.area.addEventListener("input", () => { this.dirty = this.area.value !== this.text; this.status(); });
    this.dlg.addEventListener("cancel", (e) => { e.preventDefault(); this.close(); });
    this.dlg.addEventListener("keydown", (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s" && this.editing) { e.preventDefault(); this.save(); }
      else if (!this.editing && (e.key === "q" || e.key === "Escape")) { e.preventDefault(); this.close(); }
    });
  }

  get isOpen() { return this.dlg.open; }

  open(name: string, text: string, path: string | null, edit: boolean) {
    this.name = name; this.text = text; this.path = path; this.dirty = false;
    this.title.textContent = name;
    this.editBtn.hidden = !path || path.startsWith("/bin/");
    this.render();
    if (!this.dlg.open) this.dlg.showModal();
    this.setEditing(edit && !!path);
  }

  private render() {
    const n = this.text.split("\n").length - (this.text.endsWith("\n") ? 1 : 0);
    this.gutter.textContent = Array.from({ length: Math.max(n, 1) }, (_, i) => i + 1).join("\n");
    this.code.replaceChildren(...toNodes(highlightFile(this.name, this.text, this.host.isCommand)));
    this.status();
  }

  private status() {
    const n = this.text.split("\n").length - (this.text.endsWith("\n") ? 1 : 0);
    const bytes = new TextEncoder().encode(this.editing ? this.area.value : this.text).length;
    this.info.textContent = `${this.editing ? (this.dirty ? "modified · " : "editing · ") : ""}${n} line${n === 1 ? "" : "s"} · ${bytes} bytes`;
    this.saveBtn.disabled = !this.dirty;
  }

  private setEditing(on: boolean) {
    this.editing = on;
    this.dlg.classList.toggle("editing", on);
    this.editBtn.setAttribute("aria-pressed", String(on));
    this.editBtn.textContent = on ? "View" : "Edit";
    this.saveBtn.hidden = !on;
    if (on) { this.area.value = this.text; this.dirty = false; this.area.focus(); this.area.setSelectionRange(0, 0); this.area.scrollTop = 0; }
    else { if (this.dirty) this.save(); this.render(); (this.dlg.querySelector("[data-v-scroll]") as HTMLElement).focus(); }
    this.status();
  }

  private save() {
    if (!this.path || !this.dirty) return;
    this.text = this.area.value;
    this.host.save(this.path, this.text);
    this.dirty = false;
    this.status();
  }

  close() {
    if (this.editing && this.dirty) this.save(); // never lose typing: closing saves, like most phone editors
    this.dlg.close();
    this.host.closed();
  }
}
