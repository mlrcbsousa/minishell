import { expect, test } from "@playwright/test";

// Which demo opens: the real C minishell on emulated Linux on computers, the
// TypeScript port on phones. ?port keeps the port (remembered), the Real Linux
// button forgets that, and share links (#run=...) always open the port.

let hasLinux = false;
test.beforeAll(async ({ request }) => {
  hasLinux = (await request.get("demo/linux/bzImage", { method: "HEAD" } as never)).status() === 200;
});
// The Linux page itself is not under test here: don't download the machine.
test.beforeEach(async ({ page }) => { await page.route(/\/demo\/linux\/.+\.(wasm|gz|bin)$|bzImage$/, (r) => r.abort()); });

test("computers open the real Linux, phones the port @mobile", async ({ page }, info) => {
  await page.goto("demo/");
  if (hasLinux && info.project.name === "desktop") await expect(page).toHaveURL(/\/demo\/linux\/$/);
  else { await expect(page).toHaveURL(/\/demo\/$/); await expect(page.locator("#line")).toBeVisible(); }
});

test("?port keeps the port and is remembered; Real Linux forgets it @mobile", async ({ page }) => {
  test.skip(!hasLinux, "no sandbox image in this build");
  await page.goto("demo/?port");
  await expect(page.locator("#line")).toBeVisible();
  await page.goto("demo/");
  await expect(page).toHaveURL(/\/demo\/$/);
  await page.getByRole("link", { name: "Real Linux" }).click();
  await expect(page).toHaveURL(/\/demo\/linux\/$/);
  await page.getByRole("link", { name: "Browser port" }).click();
  await expect(page).toHaveURL(/\/demo\/\?port$/);
  await expect(page.locator("#line")).toBeVisible();
});

test("share links open in the port", async ({ page }) => {
  await page.goto("demo/#run=ZWNobyBoaQ");
  await expect(page.locator("#line")).toBeVisible();
  await expect(page).toHaveURL(/\/demo\/(#.*)?$/);
});
