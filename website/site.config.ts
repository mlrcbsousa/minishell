// Per-repo settings. Everything else in website/ is the shared template from
// 42-pipeline (templates/docs-fumadocs); keep repo-specific values here.
export const site = {
  name: "minishell",
  repo: "mlrcbsousa/minishell",
  branch: "main",
  // label shown as ~/<path> in the header, lowercase like the design system
  path: "minishell",
  description: "A small Unix shell in C: a lexer, a recursive-descent parser and an executor with pipes, redirections, heredocs and builtins.",
  // GitHub Pages project path; overridden by DOCS_BASE_PATH (empty for a custom domain)
  basePath: process.env.DOCS_BASE_PATH ?? "/minishell",
  // the browser demo lives at <basePath>/demo/ (web/dist copied in by scripts/sync.mjs)
  demo: true,
  portfolio: "https://manuel.software/projects/minishell",
  // public URL of the site (for absolute link-preview URLs); no trailing slash
  url: process.env.SITE_URL ?? "https://mlrcbsousa.github.io/minishell",
  // 1200×630 link-preview card, rendered by web/scripts/og.mjs into docs/assets/
  ogImage: "assets/og.jpg",
  ogAlt: "minishell: a Unix shell, token by token",
};
