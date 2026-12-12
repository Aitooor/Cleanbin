# Cleanbin in production

The supplied Compose file targets one Linux host with SQLite. Use [the quick start](../README.md#docker-quick-start) for a fresh checkout. The GitHub Pages demo has no persistent API.

## Before upgrading from a root container

1. Stop the old service with `docker compose down`. Keep the old image, revision and configuration until verification is complete.
2. Back up the entire data directory, including SQLite sidecar files, and store the matching .env separately. Keep an encrypted off-host copy. Test recovery on an isolated instance.
3. The new image runs as UID/GID 1000. Check the bind mount path and ownership first. For a dedicated Cleanbin directory only, grant that UID write access to the database, sidecars and backups. Never change ownership of a shared parent directory.
4. Keep ADMIN_EMAIL, ADMIN_PASSWORD and AUTH_SECRET in .env. Set TRUST_PROXY explicitly. Start with `docker compose up --build --wait`. Inspect `docker compose ps` and `docker compose logs --tail=80 web` if startup fails.

## HTTPS

The port binds to 127.0.0.1:3000. For Caddy running on the host, point your DNS at the server, allow inbound HTTP/HTTPS and replace the example domain in the Caddyfile:

```caddyfile
paste.example.org {
    reverse_proxy 127.0.0.1:3000 {
        header_up -CF-Connecting-IP
    }
}
```

Set APP_URL=https://paste.example.org and TRUST_PROXY=1 in .env only behind a trusted proxy that overwrites forwarded headers. Keep the port private. Run `docker compose up -d --wait` and test a guest upload, the returned HTTPS URL, login and expiration. Avoid logging paste bodies, tokens or full private URLs.

## Releases and recovery

A published stable semantic release triggers an amd64 image build and persistence test. The publish job pushes the tested image with the exact release tag. Verify the package is accessible before switching to it. Set CLEANBIN_IMAGE=ghcr.io/aitooor/cleanbin:vX.Y.Z in .env with a real tag, then run `docker compose pull web && docker compose up --no-build --wait`. Omit CLEANBIN_IMAGE when building locally to avoid overwriting a local release tag.

To roll back, stop the service, preserve the current files, restore the matching pre-upgrade data and configuration to an empty dedicated directory and start the previous revision or pinned image. Check an existing paste and the admin login before reopening traffic. Changes since the snapshot require separate reconciliation.

For PostgreSQL or MariaDB/MySQL, override the SQLite environment in Compose with the engine and URI from .env_example. Use database-native backups. The default Compose file forwards only its listed variables.
