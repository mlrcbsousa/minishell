// Per-repo settings. Everything else in website/ is the shared docs template
// (templates/docs-fumadocs in the pipeline repo); keep repo-specific values here.
export const site = {
  name: "unix-shell",
  repo: "mlrcbsousa/unix-shell",
  branch: "main",
  // label shown as ~/<path> in the header, lowercase like the design system
  path: "unix-shell",
  description: "A small Unix shell in C: a lexer, a recursive-descent parser and an executor with pipes, redirections, heredocs and builtins.",
  // GitHub Pages project path; overridden by DOCS_BASE_PATH (empty for a custom domain)
  basePath: process.env.DOCS_BASE_PATH ?? "/unix-shell",
  // the browser demo lives at <basePath>/demo/ (web/dist copied in by scripts/sync.mjs)
  demo: true,
  portfolio: "https://manuel.software/projects/unix-shell",
  // public URL of the site (for absolute link-preview URLs); no trailing slash
  url: process.env.SITE_URL ?? "https://mlrcbsousa.github.io/unix-shell",
  // 1200×630 link-preview card, rendered by web/scripts/og.mjs into docs/assets/
  ogImage: "assets/og.jpg",
  ogAlt: "unix-shell: a Unix shell, token by token",
};
