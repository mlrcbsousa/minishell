import { expect, test, Page } from "@playwright/test";

// What makes the terminal feel like a real machine: files that survive a
// reload, a viewer and editor, scripts, colours and themes. Every test starts
// with an empty browser profile (Playwright gives each test a new context).

async function run(page: Page, ...lines: string[]) {
  const input = page.locator("#line");
  for (const l of lines) { await input.fill(l); await input.press("Enter"); }
}
const screen = (page: Page) => page.locator("#screen");
/** Wait for the debounced save, then reload. */
async function reload(page: Page) {
  const before = await page.evaluate(() => document.documentElement.dataset.saved ?? "0");
  await expect.poll(() => page.evaluate(() => document.documentElement.dataset.saved ?? "0")).not.toBe(before);
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-ready", "1");
}

test.beforeEach(async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => { if (m.type() === "error" && !/fonts\.(googleapis|gstatic)/.test(m.text())) errors.push(m.text()); });
  (page as unknown as { errors: string[] }).errors = errors;
  await page.goto("demo/");
  await expect(page.locator("html")).toHaveAttribute("data-ready", "1");
});
test.afterEach(async ({ page }) => { expect((page as unknown as { errors: string[] }).errors).toEqual([]); });

test("files, cwd, variables and history survive a reload @mobile", async ({ page }) => {
  await run(page, "mkdir -p work/logs", "cd work", "echo kept > logs/a.txt", "export COLOR=teal");
  await reload(page);
  await expect(screen(page)).toContainText("Last login:");
  await run(page, "pwd", "cat logs/a.txt", "echo $COLOR");
  await expect(screen(page)).toContainText("/home/guest/work");
  await expect(screen(page)).toContainText(/^kept$/m);
  await expect(screen(page)).toContainText(/^teal$/m);
  await page.locator("#line").press("ArrowUp");
  await expect(page.locator("#line")).toHaveValue("echo $COLOR");
});

test("Reset puts the files back and the reset sticks", async ({ page }) => {
  await run(page, "echo gone > temp.txt");
  await reload(page);
  await page.locator("[data-reset]").click();
  await run(page, "ls");
  await expect(screen(page)).not.toContainText("temp.txt");
  await reload(page);
  await run(page, "cat temp.txt");
  await expect(screen(page)).toContainText("cat: temp.txt: No such file or directory");
});

test("a shared link replays on fresh files and never touches yours", async ({ page, context }) => {
  await run(page, "echo mine > mine.txt");
  const replay = Buffer.from("echo theirs > theirs.txt\nls").toString("base64").replace(/=+$/, "");
  const other = await context.newPage();
  await other.goto(`demo/#run=${replay}`);
  await expect(other.locator("#screen")).toContainText("theirs.txt");
  await expect(other.locator("#screen")).not.toContainText("mine.txt");
  await expect(other.locator("[data-status]")).toContainText("not saved");
  await other.close();
  await reload(page);
  await run(page, "ls");
  await expect(screen(page)).toContainText("mine.txt");
  await expect(screen(page)).not.toContainText("theirs.txt");
});

test("the shell's own C sources are there, without the school header", async ({ page }) => {
  await run(page, "ls projects/minishell/src | wc -l", "grep -c lexer_state projects/minishell/src/lexer.c", "head -n 3 projects/minishell/src/lexer.c");
  await expect(screen(page)).toContainText(/^(2\d|3\d)$/m);
  await expect(screen(page)).toContainText('#include "minishell.h"');
  const all = await page.evaluate(() => JSON.stringify((globalThis as { minishell?: { shell: { fs: { toJSON(): unknown } } } }).minishell!.shell.fs.toJSON()));
  expect(all).not.toMatch(/student|42\.fr|:::/);
});

test("less opens a coloured viewer, q closes it @mobile", async ({ page }) => {
  await run(page, "less projects/minishell/src/lexer.c");
  const v = page.locator("#viewer");
  await expect(v).toBeVisible();
  await expect(v.locator("[data-v-title]")).toHaveText("projects/minishell/src/lexer.c");
  await expect(v.locator("[data-v-code] .sy-kw").first()).toBeVisible();
  await expect(v.locator("[data-v-code] .sy-pre").first()).toHaveText('#include "minishell.h"');
  await expect(v.locator("[data-v-gutter]")).toContainText("1\n2\n3");
  const box = await v.boundingBox(), vp = page.viewportSize()!;
  if (vp.width < 700) expect(box!.width).toBeGreaterThanOrEqual(vp.width - 1);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
  await page.keyboard.press("q");
  await expect(v).toBeHidden();
  await expect(page.locator("#line")).toBeFocused();
  // Piped, less behaves like cat, as it does without a terminal.
  await run(page, "less fruits | wc -l");
  await expect(screen(page)).toContainText(/^7$/m);
  await expect(v).toBeHidden();
});

test("edit writes a file, and it survives a reload", async ({ page }) => {
  await run(page, "edit notes/plan.md");
  const v = page.locator("#viewer");
  await expect(v.locator("[data-v-area]")).toBeFocused();
  await v.locator("[data-v-area]").fill("# Plan\n\nship it\n");
  await page.keyboard.press("Control+s");
  await expect(v.locator("[data-v-info]")).toContainText("3 lines");
  await v.locator("[data-v-close]").click();
  await reload(page);
  await run(page, "cat notes/plan.md");
  await expect(screen(page)).toContainText("ship it");
  await run(page, "edit /bin/ls");
  await expect(screen(page)).toContainText("edit: /bin/ls: Read-only file system");
});

test("scripts run with chmod +x, like a real shell", async ({ page }) => {
  await run(page, "./scripts/hello.sh");
  await expect(screen(page)).toContainText("hello, guest");
  await run(page, "printf '#!/bin/minishell\\necho from a script\\n' > s.sh", "./s.sh");
  await expect(screen(page)).toContainText("minishell: ./s.sh: Permission denied");
  await run(page, "chmod +x s.sh", "./s.sh", "echo $?");
  await expect(screen(page)).toContainText(/^from a script$/m);
  await run(page, "ls -l s.sh", "cp s.sh t.sh", "mv t.sh u.sh", "ls");
  await expect(screen(page)).toContainText(/-rwxr-xr-x 1 guest guest\s+\d+ \w{3} [ \d]\d \d\d:\d\d s\.sh/);
  await expect(screen(page)).toContainText("u.sh");
});

test("the prompt colours commands as you type, output has ls colours", async ({ page }) => {
  const input = page.locator("#line"), hl = page.locator(".input .hl");
  await input.fill('ech "$HOME" | grep -v x > out');
  await expect(hl.locator(".sy-bad")).toHaveText("ech");
  await expect(hl.locator(".sy-var")).toHaveText("$HOME");
  await expect(hl.locator(".sy-op")).toHaveText("|");
  await expect(hl.locator(".sy-flag")).toHaveText("-v");
  await expect(hl.locator(".sy-path")).toHaveText("out");
  await input.fill("echo");
  await expect(hl.locator(".sy-cmd")).toHaveText("echo");
  await run(page, "ls");
  await expect(screen(page).locator(".a-blue", { hasText: "notes" }).first()).toBeVisible();
  await run(page, "ls scripts");
  await expect(screen(page).locator(".a-green", { hasText: "hello.sh" })).toBeVisible();
  await run(page, "ls | cat");
  expect(await page.evaluate(() => (globalThis as { minishell?: { transcript: string } }).minishell!.transcript)).not.toContain("\x1b");
});

const lum = (hex: string) => {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
const ratio = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

test("every theme keeps text readable (4.5:1), and the pick survives a reload @mobile", async ({ page }) => {
  const names = await page.locator("[data-theme-pick] option").evaluateAll((o) => o.map((x) => (x as HTMLOptionElement).value));
  expect(names).toEqual(["system", "light", "dark", "solarized", "phosphor", "amber", "contrast"]);
  for (const name of names) {
    await page.locator("[data-theme-pick]").selectOption(name);
    const vars = await page.evaluate(() => {
      const cs = getComputedStyle(document.documentElement);
      const keys = ["fg", "muted-fg", "faint", "accent", "err", ...["cmd", "bad", "str", "var", "op", "path", "flag", "com", "kw", "pre", "num", "fn"].map((k) => `sy-${k}`), ...["red", "green", "yellow", "blue", "magenta", "cyan"].map((k) => `a-${k}`)];
      return { bg: cs.getPropertyValue("--bg").trim(), text: keys.map((k) => [k, cs.getPropertyValue(`--${k}`).trim()]) };
    });
    for (const [k, v] of vars.text) expect(ratio(v, vars.bg), `${name} --${k} ${v} on ${vars.bg}`).toBeGreaterThanOrEqual(4.5);
  }
  await run(page, "theme amber");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "amber");
  await expect(page.locator("[data-theme-pick]")).toHaveValue("amber");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "amber");
  await run(page, "theme nope");
  await expect(screen(page)).toContainText("theme: unknown theme 'nope'");
});
