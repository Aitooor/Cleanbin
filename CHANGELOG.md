# Changelog

## 2.4.0 — 2026-12-12

- Added a standalone project overview at /about.html, static social preview text and a shortcut from the viewer to a new paste.
- Added Linux deployment, recovery, comparison and contribution guides.
- Added Compose health checks, a SQLite recreation test and release-triggered GHCR publishing.
- **Upgrade required:** the container now runs as UID 1000. Verify data directory permissions before updating. Compose defaults to local builds and disables proxy trust unless configured. See [migration steps](docs/deployment.md).

## 2.3.0

The package version at the start of this changelog. See [PR #21](https://github.com/Aitooor/Cleanbin/pull/21) for encrypted paste state changes and verified-email setup wording.
