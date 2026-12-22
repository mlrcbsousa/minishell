import { expect, test, Page } from "@playwright/test";

// /demo/linux/: the real C shell on Linux, emulated in WebAssembly.
// Skipped when the site was built without the sandbox image.

type Linux = { text(): string; type(s: string): void };
const screen = (page: Page) => page.evaluate(() => (globalThis as unknown as { linux: Linux }).linux.text());
async function type(page: Page, line: string) { await page.evaluate((l) => (globalThis as unknown as { linux: Linux }).linux.type(l + "\n"), line); }

test.beforeEach(async ({ page, request }) => {
  test.skip((await request.get("demo/linux/bzImage", { method: "HEAD" } as never)).status() !== 200, "no sandbox image in this build");
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  (page as unknown as { errors: string[] }).errors = errors;
  await page.goto("demo/linux/");
  await expect(page.locator("html")).toHaveAttribute("data-booted", /\d+/, { timeout: 90_000 });
});
test.afterEach(async ({ page }) => { expect((page as unknown as { errors: string[] }).errors ?? []).toEqual([]); });

test("boots Linux into the real C shell @mobile", async ({ page }) => {
  await expect(page.locator("#boot")).toBeHidden();
  expect(await screen(page)).toContain("This is the real C shell (unix-shell)");
  await type(page, "uname -sm");
  await type(page, "cat fruits | sort | uniq -c | sort -rn | head -n 1");
  await expect.poll(() => screen(page), { timeout: 20_000 }).toMatch(/Linux i686/);
  await expect.poll(() => screen(page), { timeout: 20_000 }).toMatch(/3 apple/);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
});

test("heredocs, exit status and a fresh shell after exit", async ({ page }) => {
  await type(page, "cat << EOF");
  await type(page, "hi $USER");
  await type(page, "EOF");
  await type(page, "ls /nope");
  await type(page, "echo status=$?");
  await expect.poll(() => screen(page), { timeout: 20_000 }).toMatch(/hi guest[\s\S]*status=[12]/);
  await type(page, "exit 3");
  await expect.poll(() => screen(page), { timeout: 20_000 }).toContain("[unix-shell exited with 3]");
});

test("files in /home/guest survive a reload, Wipe files starts fresh @mobile", async ({ page }) => {
  await type(page, "mkdir keep");
  await type(page, "echo still-here > keep/note.txt");
  await expect(page.locator("html")).toHaveAttribute("data-home-saved", /\d+/, { timeout: 30_000 });
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-booted", /\d+/, { timeout: 90_000 });
  await expect.poll(() => screen(page), { timeout: 20_000 }).toContain("Your files from last time are back");
  await type(page, "cat keep/note.txt");
  await expect.poll(() => screen(page), { timeout: 20_000 }).toMatch(/^still-here\s*$/m);
  await page.locator("[data-wipe]").click();
  await expect(page.locator("#boot")).toBeVisible();
  await expect(page.locator("#boot")).toBeHidden({ timeout: 90_000 });
  await type(page, "ls keep");
  await expect.poll(() => screen(page), { timeout: 20_000 }).toMatch(/No such file or directory/);
});
