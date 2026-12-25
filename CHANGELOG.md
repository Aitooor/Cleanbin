# Changelog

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
