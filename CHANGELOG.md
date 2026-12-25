# Changelog

## 2.9.0 — 2026-12-25

- Made automatic disk backups opt-in by defaulting `BACKUP_CRON` to `off` (manual `npm run backup` remains unchanged).
- Added bounded in-memory static asset caching (`src/server/http/staticCache.ts`) with `ETag` (`304 Not Modified`) and pre-compressed Brotli/Gzip negotiation to eliminate repeated disk reads.
- Replaced `react-icons` with exact inline Feather SVG components (`src/client/components/Icons.tsx`), keeping every icon pixel-for-pixel identical while trimming bundle size and dependencies.
- Updated `README.md` concisely with current features (`X-Slug`, password E2EE, `/edit/:id`, `/diff`, `/api/health`, `/api/openapi.json`, opt-in `BACKUP_CRON`).

## 2.8.0 — 2026-12-25

- Extended native light-theme CSS variables across `/dashboard`, `/login`, `/setup`, modals, notifications, and Markdown preview (`.cb-md`) while keeping dark mode pixel-for-pixel identical.
- Reduced the initial `/` JS bundle by lazy-loading `DashboardShell` and dynamically importing the Markdown renderer only when Preview is opened.
- Preserved E2EE mode and `#k=` link key (with a fresh random IV) when editing encrypted pastes in place, and blocked editing raw ciphertext without unlocking first.
- Added 1-click browser reveal confirmation for `1 read` (`burn-after-read`) pastes (`confirmBurn=0`) to prevent accidental destruction by messaging app WebViews/prefetches; `curl /raw/:id` stays direct.
- Upgraded GitHub Actions workflows to Node 24 native tags (`checkout@v7`, `setup-node@v7`, `upload-artifact@v7`, `download-artifact@v8`, `upload-pages-artifact@v5`, `deploy-pages@v5`) and enabled `isolate: false` in Vitest.

## 2.7.1 — 2026-12-25

- Removed paste tags completely across UI, API, demo mode, CLI helpers, and SQLite/SQL schema (automatically drops legacy `tags` column on SQLite startup) to keep Cleanbin strictly minimalist.
- Hid the editor status footer completely when the editor is empty so `/` has zero extra chrome.

## 2.7.0 — 2026-12-25

- Added in-place editing (`/edit/:id`, shortcut `e` in viewer) preserving the paste URL/slug and showing an `Edited · vN` indicator.
- Added compressed revision history (up to 5 previous Brotli snapshots in `paste_revisions`) with automatic pruning and cascading cleanup on delete/expire/burn.
- Added `GET /api/paste/:id/revisions` and `GET /api/paste/:id/revisions/:version` endpoints and updated OpenAPI 3.1 spec to `2.7.0`.
- Added minimalist unified diff view at `/diff/:idA` (revision history) and `/diff/:idA/:idB` (compare any two pastes).
- Added lightweight tags (max 5 per paste) across API, editor, viewer, and dashboard (including `tags` filter field and inline editing).
- Replaced light-mode CSS filter inversion with native CSS variables (`src/client/styles/themeVars.css`) and GitHub Light syntax highlighting while keeping dark mode pixel-for-pixel identical.
- Added ultra-discreet editor status footer (line count, size, optional Markdown preview, and tags input for signed-in users).
- Updated `docs/integrations.md` with one-line CLI helpers supporting custom slugs and tags.

## 2.6.0 — 2026-12-25

- Added custom slugs (`3-48` chars, `a-z0-9_-`, reserved paths blocked) for authenticated accounts via UI, JSON API (`slug`), and CLI (`X-Slug` / `?slug=`).
- Added light/dark theme toggle persisted in `localStorage` (`cleanbin-theme`).
- Added search-in-paste bar (`/` shortcut) with match navigation and line highlighting.
- Added keyboard shortcuts help modal (`?` shortcut) and viewer hotkeys (`n`, `c`, `r`, `w`, `/`, `t`, `?`).
- Added OpenAPI 3.1 specification at `GET /api/openapi.json` and integration guide (`docs/integrations.md`) for shell aliases, PowerShell, ShareX, and Raycast.
- Added Playwright E2E CI job (`scripts/e2e.mjs`) covering password E2EE, QR modal, word-wrap, search, shortcuts, and theme toggle.

## 2.5.0 — 2026-12-25

- Added password-based client-side E2EE (PBKDF2-SHA256 250k + AES-256-GCM, `cb-e2ee:v2p:`).
- Added drag-and-drop / local file import (up to 2 MB text/code) in the editor.
- Added QR code sharing modal, word-wrap toggle, and filename-aware download in the paste viewer.
- Added `GET /api/health` endpoint reporting database connectivity and uptime.
- Refactored the entire `src/` codebase into cohesive SOLID modules strictly `<= 100` lines each.
- Enabled Biome linting with `--error-on-warnings` in CI.

## 2.4.0 — 2026-12-12

- Added a standalone project overview at /about.html, static social preview text and a shortcut from the viewer to a new paste.
- Added Linux deployment, recovery, comparison and contribution guides.
- Added Compose health checks, a SQLite recreation test and release-triggered GHCR publishing.
- **Upgrade required:** the container now runs as UID 1000. Verify data directory permissions before updating. Compose defaults to local builds and disables proxy trust unless configured. See [migration steps](docs/deployment.md).

## 2.3.0

The package version at the start of this changelog. See [PR #21](https://github.com/Aitooor/Cleanbin/pull/21) for encrypted paste state changes and verified-email setup wording.
