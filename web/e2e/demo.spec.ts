import { expect, test, Page } from "@playwright/test";

// The browser terminal: type commands, check what the shell prints and how
// the parse view shows the line. Runs against the built site and the live one.

async function run(page: Page, ...lines: string[]) {
  const input = page.locator("#line");
  for (const l of lines) { await input.fill(l); await input.press("Enter"); }
}
const screen = (page: Page) => page.locator("#screen");

test.beforeEach(async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => { if (m.type() === "error" && !/fonts\.(googleapis|gstatic)/.test(m.text())) errors.push(m.text()); });
  await page.goto("demo/");
  await expect(page.locator("#line")).toBeFocused();
  (page as unknown as { errors: string[] }).errors = errors;
});
test.afterEach(async ({ page }) => { expect((page as unknown as { errors: string[] }).errors).toEqual([]); });

test("runs builtins and programs", async ({ page }) => {
  await run(page, "echo hello world", "pwd", "ls");
  await expect(screen(page)).toContainText("hello world");
  await expect(screen(page)).toContainText("/home/guest");
  await expect(screen(page)).toContainText("fruits");
});

test("pipes, redirections and heredocs", async ({ page }) => {
  await run(page, "cat fruits | sort | uniq -c | sort -rn | head -n 1");
  await expect(screen(page)).toContainText(/3 apple/);
  await run(page, "echo one > f", "echo two >> f", "cat < f | wc -l");
  await expect(screen(page)).toContainText(/^2$/m);
  await run(page, "cat << END", "hi $USER", "END");
  await expect(screen(page)).toContainText("hi guest");
});

test("quotes, variables and exit status", async ({ page }) => {
  await run(page, "export X=42", `echo '$X' "$X" a"b"'c'`, "nosuchcmd", "echo $?");
  await expect(screen(page)).toContainText("$X 42 abc");
  await expect(screen(page)).toContainText("minishell: nosuchcmd: command not found");
  await expect(screen(page)).toContainText(/^127$/m);
});

test("parse view shows tokens and the syntax tree", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await run(page, "cat < in | grep x > out");
  await expect(page.locator("[data-tokens] .tok")).toHaveCount(8);
  await expect(page.locator("[data-tree]")).toContainText("PIPE");
  await expect(page.locator("[data-tree]")).toContainText("REDIRECT_IN in");
  await expect(page.locator("[data-tree]")).toContainText("REDIRECT_OUT out");
  await run(page, "echo hi |");
  await expect(page.locator("[data-tree]")).toContainText("syntax error near unexpected token `|'");
});

test("history, completion and Ctrl+C", async ({ page }) => {
  const input = page.locator("#line");
  await run(page, "echo first");
  await input.press("ArrowUp");
  await expect(input).toHaveValue("echo first");
  await input.fill("cat fru");
  await input.press("Tab");
  await expect(input).toHaveValue("cat fruits ");
  await input.press("Control+c");
  await expect(input).toHaveValue("");
  await expect(screen(page)).toContainText("cat fruits ^C");
});

test("exit ends the shell, Enter starts a new one", async ({ page }) => {
  await run(page, "exit 7");
  await expect(screen(page)).toContainText("exited with status 7");
  await run(page, "");
  await run(page, "echo $?");
  await expect(screen(page)).toContainText(/^0$/m);
});

test("share link replays the commands", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]).catch(() => {});
  await run(page, "echo shared > s.txt", "cat s.txt");
  await page.locator("[data-share]").click();
  const url = page.url();
  expect(url).toContain("#run=");
  const other = await context.newPage();
  await other.goto(url);
  await expect(other.locator("#screen")).toContainText("shared");
});

test("version stamp matches version.json @mobile", async ({ page, request }) => {
  const v = await (await request.get("demo/version.json")).json();
  await expect(page.locator("[data-version]")).toHaveText(v.version);
  if (process.env.EXPECT_SHA) expect(v.sha).toBe(process.env.EXPECT_SHA);
  await run(page, "echo works on small screens");
  await expect(screen(page)).toContainText("works on small screens");
});

// iOS Safari zooms into a focused field whose font is under 16px and leaves the
// page zoomed and shifted sideways. Every field must be at least 16px on phones.
test("form fields are 16px or larger, so iOS does not zoom on focus @mobile", async ({ page }, info) => {
  test.skip(info.project.name !== "mobile", "phones only");
  await page.goto("demo/");
  const small = await page.locator("input:not([type=range]):not([type=checkbox]), select, textarea").evaluateAll((els) =>
    els.filter((e) => (e as HTMLElement).offsetParent !== null || e.id === "line")
      .map((e) => [e.id || e.tagName, parseFloat(getComputedStyle(e).fontSize)] as const)
      .filter(([, px]) => px < 16));
  expect(small).toEqual([]);
});
