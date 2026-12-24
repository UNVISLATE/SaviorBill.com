---
title: 'Environment Variables (.env)'
description: 'Complete SaviorBill .env reference: purpose of every variable, whether it is required, safe defaults and system values that should not be changed unless necessary.'
section: 'configuration'
order: 10
---

The `.env` file is the primary configuration source for the SaviorBill stack. The official installer `setup.sh` downloads the `deploy/.env.example` template to `/opt/saviorbill/.env` (override the directory with `SAVIORBILL_DIR`), fills in domains, ports, CORS, `PUBLIC_URL`, generates the database password, `BUS_SIGNING_KEY` and owner password, and then starts Docker Compose.

## How to read this page

There are two classes of variables in SaviorBill:

- **Runtime (persistent)** — read by the application on every start or container restart. Changes require restarting/recreating containers (`./setup.sh restart` or `docker compose up -d`).
- **One-time seed** — seeded into the database `settings` table on first boot. After initialization, change them from the admin panel; editing `.env` on an existing instance **does nothing** (unless the application explicitly uses ENV as a runtime fallback).

Status and requirement legend used in the tables:

| Status | Meaning |
| :--- | :--- |
| <span class="env-status env-status-req">Required</span> | The stack will not start or a service will not work without a valid value. These variables are also marked with an asterisk `*` in the “Variable” column. |
| <span class="env-status env-status-req">Required with storefront</span> | Needed when the storefront (`COMPOSE_PROFILES=client`) is enabled. |
| <span class="env-status env-status-req">Required for Compose</span> | Needed for the stock `deploy/docker-compose.yml`. |
| <span class="env-status env-status-rec">Recommended</span> | Usually filled in by the installation wizard; change deliberately. |
| <span class="env-status env-status-opt">Optional</span> | Has a safe default; may be omitted. |
| <span class="env-status env-status-sys">System</span> | Auto-generated, derived or internal value. Change only if you understand the impact and have a backup. |
| <span class="env-status env-status-seed">Seed</span> | Applied once during first initialization; edit in the admin panel afterwards. |
| <span class="env-status env-status-boot">Bootstrap</span> | Read once on first launch (owner account); after initialization change it in the admin panel. |

> [!WARNING]
> In production (`DEBUG=false`) the application refuses to start if:
> - `DB_PASS` is empty or matches a placeholder (`change-me`, `changeme`, `password`);
> - both `OWNER_LOGIN` and `OWNER_PASS` equal known template defaults (`owner` / `owner` / `admin` / `password`);
> - `BUS_SIGNING_KEY` is empty;
> - `TRUSTED_PROXIES` contains `*`.
> `CORS_ORIGINS=*` is always rejected because the app enables `allow_credentials=True`.

## Minimal production checklist

`setup.sh` normally handles all of this. Verify these values if you configure `.env` manually:

| Variable | What to verify |
| :--- | :--- |
| `DOMAIN` | Admin UI domain, e.g. `panel.example.com`. |
| `API_DOMAIN` | API/webhook domain; may equal `DOMAIN`, then the API lives under `/api/*` on the same host. |
| `MEDIA_DOMAIN` | Media domain; must be a subdomain of the same registrable root domain as `DOMAIN` (otherwise auth cookies will not reach both services). |
| `CLIENT_DOMAIN`, `COMPOSE_PROFILES=client` | Storefront domain and enabling `SBPersonalAccountClient`. |
| `DB_PASS` | Unique random PostgreSQL password (generate with `openssl rand -base64 32`). |
| `OWNER_LOGIN`, `OWNER_PASS`, `OWNER_EMAIL` | Owner account created once on first boot. |
| `BUS_SIGNING_KEY` | Random shared queue signing secret (`openssl rand -hex 32`). |
| `TRUSTED_PROXIES` | Reverse-proxy networks (stock Compose uses `172.16.0.0/12,10.0.0.0/8,192.168.0.0/16,127.0.0.1`). |
| `CORS_ORIGINS` | Exact UI origins separated by commas; never `*`. |
| `PUBLIC_URL`, `MEDIA_PUBLIC_URL` | Real external URLs (with `https://`) used in OAuth redirects, emails and links. |
| `CADDY_SCHEME` | Empty for automatic HTTPS; `http://` only for localhost/IP demo. |
| `LUA_WORKERS` | Integer replica count for LuaWorker, `>= 1` (default 2). |
| `TAG` | Image channel/tag: `latest` or `nightly` (managed by `./setup.sh update`). |

> [!NOTE]
> In the stock `deploy/docker-compose.yml`, service addresses are hardcoded in the compose environment: `DB_HOST=db`, `DB_PORT=5432`, `VALKEY_HOST=valkey`, `VALKEY_PORT=6379`, `BILLING_URL=http://billing:8000`. Changing `DB_HOST`/`DB_PORT`/`VALKEY_HOST`/`VALKEY_PORT` in `.env` has no effect for the standard stack — compose overrides them.

---

## Deployment & images

| Variable | Default | Purpose |
| :--- | :--- | :--- |
| `IMAGE_PREFIX` | `ghcr.io/unvislate/saviorbill` | <span class="env-status env-status-sys">System</span> Registry prefix for billing/scheduler/luaworker/mediaworker/adminui images. Change only for a mirror/custom registry. |
| `TAG` | `latest` | <span class="env-status env-status-rec">Recommended</span> Image tag (`latest`, `nightly` or a concrete version). Managed by `setup.sh update`. |
| `COMPOSE_PROFILES` | empty | <span class="env-status env-status-rec">Recommended</span> `client` enables the `clientui` storefront service. Empty = Admin UI and API only. |
| `CLIENT_IMAGE` | `ghcr.io/unvislate/sbpersonalaccountclient` | <span class="env-status env-status-opt">Optional</span> Storefront container image. |
| `CLIENT_TAG` | `latest` | <span class="env-status env-status-rec">Recommended</span> Storefront image tag; the wizard syncs it with `TAG`. |
| `CLIENT_DOMAIN`<span class="env-star" title="Required">*</span> | `shop.localhost` | <span class="env-status env-status-req">Required with storefront</span> External storefront domain; must differ from the Admin UI `DOMAIN`. |
| `CLIENT_API_BASE_URL` | `/api/v1` | <span class="env-status env-status-sys">System</span> API base path for the storefront. Change only for custom domains/proxy layout. |
| `CLIENT_MEDIA_BASE_URL` | `/api/media` | <span class="env-status env-status-sys">System</span> Media base path for the storefront. Change only for a separate CDN/media host. |
| `CLIENT_AUTH_BASE_URL` | empty | <span class="env-status env-status-opt">Optional</span> Explicit auth base URL for the storefront; defaults to `${CLIENT_API_BASE_URL}/auth`. Rarely needed. |
| `CLIENT_BRANDING_URL` | `http://billing:8000/api/v1/branding/client` | <span class="env-status env-status-sys">System</span> Internal URL the storefront polls for branding from the database. |
| `CLIENT_SITE_TITLE` | empty | <span class="env-status env-status-opt">Optional</span> Hard override of the storefront title on top of admin branding settings. Prefer admin UI. |
| `CLIENT_SITE_DESCRIPTION` | empty | <span class="env-status env-status-opt">Optional</span> Hard override of the storefront SEO description. |
| `CLIENT_FAVICON_URL` | empty | <span class="env-status env-status-opt">Optional</span> Hard override of the storefront favicon. |
| `CLIENT_LOGO_URL` | empty | <span class="env-status env-status-opt">Optional</span> Hard override of the storefront logo. |
| `CLIENT_OG_IMAGE_URL` | empty | <span class="env-status env-status-opt">Optional</span> Hard override of the storefront OG image. |

> [!TIP]
> Branding, theme, logo and support/Telegram/Discord links for the customer portal are best configured in the **admin panel** (`ui.client.*`). `CLIENT_SITE_*` / `CLIENT_*_URL` variables are only hard overrides applied at container startup.

---

## Application & networking

| Variable | Default | Purpose |
| :--- | :--- | :--- |
| `HOST` | `0.0.0.0` | <span class="env-status env-status-sys">System</span> Billing bind address inside the container. |
| `PORT` | `8000` | <span class="env-status env-status-sys">System</span> Internal billing port. |
| `DEBUG` | `false` | <span class="env-status env-status-rec">Recommended</span> Development mode. Keep `false` in production: `true` disables fail-fast security checks and allows unsafe defaults. The wizard sets `true` only for local/IP demo mode. |
| `DOCS_ENABLED` | `true` | <span class="env-status env-status-opt">Optional</span> Exposes `/api/docs` and `/api/redoc` on billing. Set `false` to hide them on a closed production deployment. |
| `CORS_ORIGINS` | empty | <span class="env-status env-status-rec">Recommended</span> CSV of origins allowed to call billing from another domain/port (Admin UI, storefront, API domain). `*` is forbidden. Filled by the installer for the stock Caddy proxy. |
| `TRUSTED_PROXIES`<span class="env-star" title="Required">*</span> | `172.16.0.0/12,10.0.0.0/8,192.168.0.0/16,127.0.0.1` | <span class="env-status env-status-req">Required for Compose</span> CSV of trusted reverse-proxy IPs/CIDRs for `X-Forwarded-For`/`-Proto`. Must include the network Caddy comes from. `*` is forbidden (allows IP spoofing). |
| `HTTP_PORT` | `80` | <span class="env-status env-status-opt">Optional</span> Host HTTP port published by Caddy. |
| `HTTPS_PORT` | `443` | <span class="env-status env-status-opt">Optional</span> Host HTTPS port published by Caddy (TCP and UDP/HTTP3). |
| `PUBLIC_URL` | `http://localhost` | <span class="env-status env-status-rec">Recommended</span> Public URL of the API/panel including scheme; used in OAuth redirects, emails and links. Production: `https://<DOMAIN>` (plus custom port if any). |
| `MEDIA_PUBLIC_URL` | `http://media.localhost` | <span class="env-status env-status-rec">Recommended</span> Public media server URL. Shared domain: `https://<API_DOMAIN>/api/media`; dedicated host: `https://<MEDIA_DOMAIN>`. |
| `DOMAIN`<span class="env-star" title="Required">*</span> | `localhost` | <span class="env-status env-status-req">Required</span> Admin UI domain. Caddy obtains a Let's Encrypt certificate when `CADDY_SCHEME` is empty. |
| `API_DOMAIN` | `localhost` | <span class="env-status env-status-rec">Recommended</span> REST API/webhook domain. If equal to `DOMAIN`, the API is served on the same host under `/api/*`. |
| `MEDIA_DOMAIN` | `media.localhost` | <span class="env-status env-status-rec">Recommended</span> Media server domain. Must share the registrable root domain with `DOMAIN` (validated on startup), otherwise auth cookies will not be shared between services. |
| `CADDY_SCHEME` | empty | <span class="env-status env-status-opt">Optional</span> Caddy site address scheme prefix: empty = automatic HTTPS, `http://` = plain HTTP for localhost/IP demo. |
| `MEDIA_HOST` | `0.0.0.0` | <span class="env-status env-status-sys">System</span> Mediaworker bind address. |
| `MEDIA_PORT` | `8001` | <span class="env-status env-status-sys">System</span> Internal mediaworker port; Caddy proxies `/api/media/*` here. |
| `MEDIA_DEBUG` | `false` | <span class="env-status env-status-sys">System</span> Mediaworker debug mode; keep `false` in production. |
| `MEDIA_DOCS_ENABLED` | `true` | <span class="env-status env-status-opt">Optional</span> Mediaworker OpenAPI docs at `/api/media/docs`. May be disabled in production. |

---

## PostgreSQL

| Variable | Default | Purpose |
| :--- | :--- | :--- |
| `DB_DRIVER` | `postgresql+asyncpg` | <span class="env-status env-status-sys">System</span> SQLAlchemy driver for billing. |
| `DB_USER` | `saviorbill` | <span class="env-status env-status-sys">System</span> Database user. Change only together with an existing database (otherwise you lose access to data). |
| `DB_PASS`<span class="env-star" title="Required">*</span> | empty | <span class="env-status env-status-req">Required</span> PostgreSQL password. Compose will not start `db` without it; placeholders are rejected in production. Generate a random password. |
| `DB_PASS_FILE` | empty | <span class="env-status env-status-opt">Optional</span> Path to a password file (Docker secrets). Used when `DB_PASS` is empty. |
| `DB_HOST` | `db` | <span class="env-status env-status-sys">System</span> Database host. Overridden to `db` by the stock compose file. |
| `DB_PORT` | `5432` | <span class="env-status env-status-sys">System</span> Database port. Overridden to `5432` by the stock compose file. |
| `DB_NAME` | `saviorbill` | <span class="env-status env-status-sys">System</span> Database name. Change only before the first launch. |
| `DB_POOL_SIZE` | `10` | <span class="env-status env-status-opt">Optional</span> Persistent SQLAlchemy connection pool per billing instance. |
| `DB_MAX_OVERFLOW` | `10` | <span class="env-status env-status-opt">Optional</span> Extra connections under peak load. |
| `DB_POOL_TIMEOUT` | `10` | <span class="env-status env-status-opt">Optional</span> Pool checkout timeout, seconds. |
| `DB_POOL_RECYCLE` | `1800` | <span class="env-status env-status-opt">Optional</span> Connection recycle interval in seconds; `-1` disables. |

> [!NOTE]
> Connection budget: `2 × (DB_POOL_SIZE + DB_MAX_OVERFLOW)` for two billing replicas + scheduler (4) + mediaworker (5). Defaults total about 49 connections out of PostgreSQL `max_connections=100`. Do not increase pools without PgBouncer.

---

## Valkey / Redis

| Variable | Default | Purpose |
| :--- | :--- | :--- |
| `VALKEY_HOST` | `valkey` | <span class="env-status env-status-sys">System</span> Valkey host; overridden to `valkey` in compose. |
| `VALKEY_PORT` | `6379` | <span class="env-status env-status-sys">System</span> Valkey port; overridden to `6379` in compose. |
| `VALKEY_DB` | `0` | <span class="env-status env-status-sys">System</span> Valkey logical database index. Change only if every service uses the same index. |

---

## Authentication, JWT & Argon2id

| Variable | Default | Purpose |
| :--- | :--- | :--- |
| `JWT_PRIVATE_KEY` | empty | <span class="env-status env-status-sys">System</span> RS256 private key in PEM (inline). When empty, it is generated automatically in `PRIVATE_DATA_DIR/keys/jwt_private.pem`. |
| `JWT_PRIVATE_KEY_FILE` | auto | <span class="env-status env-status-sys">System</span> Private key file path; defaults to `$PRIVATE_DATA_DIR/keys/jwt_private.pem`. |
| `JWT_PUBLIC_KEY` | empty | <span class="env-status env-status-sys">System</span> Inline RS256 public key; by default read from shared `data/keys/jwt_public.pem` (needed by mediaworker). |
| `JWT_PUBLIC_KEY_FILE` | auto | <span class="env-status env-status-sys">System</span> Public key file path; defaults to `$DATA_DIR/keys/jwt_public.pem`. |
| `JWT_ALG` | `RS256` | <span class="env-status env-status-sys">System</span> JWT signing algorithm. Allowed algorithms are fixed in the key ring code; switching to HS256 breaks verification. |
| `ACCESS_TOKEN_TTL` | `900` | <span class="env-status env-status-opt">Optional</span> Access token lifetime, seconds (15 minutes). |
| `REFRESH_TOKEN_TTL` | `2592000` | <span class="env-status env-status-opt">Optional</span> Refresh token lifetime, seconds (30 days). |
| `JWT_ISS` | `saviorbill` | <span class="env-status env-status-sys">System</span> JWT `iss` claim; do not change without a reason. |
| `ARGON2_PRESET` | `medium` | <span class="env-status env-status-opt">Optional</span> Password hashing profile: `weak`, `owasp`, `medium`, `heavy`, `extreme`, `custom`. Consider CPU/RAM; stronger presets slow down login and registration. |
| `ARGON2_CONCURRENCY` | `auto` | <span class="env-status env-status-opt">Optional</span> Limit of concurrent Argon2 hashes; `auto` respects CPU affinity and cgroup quota. An integer sets a manual limit. |
| `ARGON2_MEMORY_KIB` | — | <span class="env-status env-status-opt">Optional</span> Only for `ARGON2_PRESET=custom`: memory in KiB (8192–1048576). |
| `ARGON2_TIME_COST` | — | <span class="env-status env-status-opt">Optional</span> Only for `custom`: iteration count (1–10). |
| `ARGON2_PARALLELISM` | — | <span class="env-status env-status-opt">Optional</span> Only for `custom`: parallelism (1–8). |

> [!NOTE]
> Auto-generated keys (`jwt_private.pem`, `jwt_public.pem`, `secret.key`, `lua_service.token`) live in the `data/` and `data-private/` volumes. **Never delete** `data-private/`: losing `secret.key` makes stored provider secrets undecryptable, and losing JWT keys logs out every user.

---

## Background tasks, LuaWorker & message bus

| Variable | Default | Purpose |
| :--- | :--- | :--- |
| `TASKLOG_ARCHIVE_MODE` | `all` | <span class="env-status env-status-opt">Optional</span> Task log archiving to PostgreSQL: `all`, `errors`, `off` (disables background archiver). |
| `IDEMPOTENCY_TTL_SEC` | `86400` | <span class="env-status env-status-opt">Optional</span> TTL of HTTP idempotency keys for create/operation requests, seconds (60–2592000). |
| `BILLING_TASK_LEASE_SEC` | `45` | <span class="env-status env-status-sys">System</span> Lease for processing `scheduled_tasks` rows; consumer renews it via heartbeat. |
| `BILLING_RECLAIM_IDLE_MS` | `30000` | <span class="env-status env-status-sys">System</span> Idle threshold for billing-consumer PEL reclaim, ms. |
| `STREAM_RETENTION_ENABLED` | `true` | <span class="env-status env-status-opt">Optional</span> Ack-aware Valkey Streams trimming (`XTRIM MINID`). |
| `STREAM_RETENTION_INTERVAL_SEC` | `30` | <span class="env-status env-status-opt">Optional</span> Retention sweep interval, seconds (5–3600). |
| `OBSERVABILITY_COLLECTOR_ENABLED` | `true` | <span class="env-status env-status-opt">Optional</span> Collect runtime metrics for pools/queues/streams/Argon2. |
| `OBSERVABILITY_INTERVAL_SEC` | `15` | <span class="env-status env-status-opt">Optional</span> Collector interval, seconds (5–300). |
| `BILLING_EXECUTOR_ENABLED` | `true` | <span class="env-status env-status-sys">System</span> Enables the billing background operations consumer. Disable only for debugging. |
| `BILLING_READY_STREAM` | `billing:tasks:ready` | <span class="env-status env-status-sys">System</span> Ready-tasks Stream name. Must match scheduler. |
| `BILLING_READY_GROUP` | `billingexecutors` | <span class="env-status env-status-sys">System</span> Billing consumer group. Must match across all billing instances. |
| `BILLING_CONCURRENCY` | `4` | <span class="env-status env-status-opt">Optional</span> Backpressure: maximum tasks executed concurrently per iteration. |
| `BILLING_QUEUE_DLQ` | `billing:queue:dead` | <span class="env-status env-status-sys">System</span> Billing dead-letter queue; must match scheduler. |
| `BILLING_PAY_RECHECK_AFTER` | `900` | <span class="env-status env-status-seed">Seed</span> Seed for `billing.pay_recheck.after_sec`: delay before the first recheck of a pending payment. Change later in **Settings → Billing**. |
| `BILLING_PAY_RECHECK_INTERVAL` | `300` | <span class="env-status env-status-seed">Seed</span> Seed for repeated recheck interval, seconds. |
| `BILLING_PAY_RECHECK_MAX` | `5` | <span class="env-status env-status-seed">Seed</span> Seed for maximum rechecks before `review`/`cancelled`. |
| `LUA_TASK_STREAM` | `lua:tasks` | <span class="env-status env-status-sys">System</span> LuaWorker task Stream. Must match in billing and luaworker. |
| `LUA_GROUP` | `luaworkers` | <span class="env-status env-status-sys">System</span> LuaWorker consumer group. |
| `LUA_CALL_TIMEOUT` | `30` | <span class="env-status env-status-seed">Seed</span> Lua call timeout, seconds; seeded into `lua.call_timeout_sec`. |
| `LUA_WORKERS` | `2` | <span class="env-status env-status-rec">Recommended</span> Number of luaworker replicas (`deploy.replicas`), integer `>= 1`. Plan RAM accordingly. |
| `LUA_MEMORY_WARN_MB` | `64` | <span class="env-status env-status-seed">Seed</span> Soft Lua memory limit, MiB; seeded into `lua.memory_warn_mb`. Exceeding it produces a diagnostic dump. |
| `LUA_DIAGNOSTICS_RETENTION_DAYS` | `7` | <span class="env-status env-status-seed">Seed</span> Lua diagnostic dump retention, days. |
| `LUA_SERVICE_TOKEN` | empty | <span class="env-status env-status-sys">System</span> Service token for internal LuaWorker → billing calls. When empty, read from `LUA_SERVICE_TOKEN_FILE`. |
| `LUA_SERVICE_TOKEN_FILE` | auto | <span class="env-status env-status-sys">System</span> Defaults to `$DATA_DIR/keys/lua_service.token`; generated automatically. |
| `LUA_HTTP_CAFILE` | `/etc/ssl/certs/ca-certificates.crt` | <span class="env-status env-status-opt">Optional</span> PEM CA bundle for HTTPS from LuaWorker. Use a combined PEM if an external API uses a private CA. |
| `LUA_HTTP_TLS_VERIFY` | `1` | <span class="env-status env-status-sys">System</span> TLS chain/hostname verification in LuaWorker. `0` is for local debugging only and disables protection. |
| `BUS_SIGNING_KEY`<span class="env-star" title="Required">*</span> | empty | <span class="env-status env-status-req">Required</span> Shared HMAC secret for `lua:tasks`, `media:tasks`, `media:results` and `billing:tasks:ready`. Must be identical in billing, scheduler, luaworker and mediaworker. Generate with `openssl rand -hex 32`. Empty in production = startup failure. |
| `BUS_SIGN_MAX_SKEW_SEC` | `86400` | <span class="env-status env-status-sys">System</span> HMAC freshness window, seconds (300–604800). Must cover the maximum queue backlog. |
| `LUA_RECLAIM_INTERVAL_SEC` | `30` | <span class="env-status env-status-opt">Optional</span> How often luaworker reclaims stuck PEL entries, seconds. |
| `LUA_RECLAIM_MIN_IDLE_MS` | `60000` | <span class="env-status env-status-opt">Optional</span> Minimum PEL idle time for reclaim, ms. |
| `LUA_TASK_LOCK_TTL_SEC` | `1800` | <span class="env-status env-status-opt">Optional</span> Lock key TTL for a live task; reclaim never touches a task while the lock exists. |
| `LUA_TASK_MAX_ATTEMPTS` | `5` | <span class="env-status env-status-opt">Optional</span> Failed after this many attempts. |

---

## Secrets backend (SecBox)

| Variable | Default | Purpose |
| :--- | :--- | :--- |
| `SECRETS_BACKEND` | `file` | <span class="env-status env-status-sys">System</span> Master key storage: `file` (local), `aws`, `gcp`, `azure`, `vault`. |
| `SECRETS_PREFIX` | `saviorbill/` | <span class="env-status env-status-opt">Optional</span> Key prefix in cloud/Vault storage. |
| `SECRETS_KEY` | empty | <span class="env-status env-status-sys">System</span> Secrets encryption master key (Fernet). When empty, read from `SECRETS_KEY_PATH` or generated on first boot. Rotation only per procedure (new key first in list + reencrypt). |
| `SECRETS_KEY_PATH` | auto | <span class="env-status env-status-sys">System</span> Defaults to `$PRIVATE_DATA_DIR/secret.key`. |
| `SECRETS_AWS_REGION` | empty | <span class="env-status env-status-opt">Optional</span> AWS region for `SECRETS_BACKEND=aws`. |
| `SECRETS_GCP_PROJECT` | empty | <span class="env-status env-status-opt">Optional</span> GCP project for `SECRETS_BACKEND=gcp`. |
| `SECRETS_AZURE_VAULT_URL` | empty | <span class="env-status env-status-opt">Optional</span> Azure Key Vault URL for `SECRETS_BACKEND=azure`. |
| `SECRETS_VAULT_ADDR` | empty | <span class="env-status env-status-opt">Optional</span> HashiCorp Vault address for `SECRETS_BACKEND=vault`. |
| `SECRETS_VAULT_TOKEN` | empty | <span class="env-status env-status-opt">Optional</span> Vault token (bootstrap/legacy). Prefer AppRole in production. |
| `SECRETS_VAULT_AUTH` | `token` | <span class="env-status env-status-opt">Optional</span> Vault auth method: `token` or `approle`. |
| `SECRETS_VAULT_ROLE_ID` | empty | <span class="env-status env-status-opt">Optional</span> Vault AppRole role ID. |
| `SECRETS_VAULT_SECRET_ID` | empty | <span class="env-status env-status-opt">Optional</span> Vault AppRole secret ID. |
| `SECRETS_VAULT_AUTH_MOUNT` | `approle` | <span class="env-status env-status-opt">Optional</span> AppRole auth mount path. |
| `SECRETS_VAULT_MOUNT` | `secret` | <span class="env-status env-status-opt">Optional</span> KV v2 mount in Vault. |
| `SECRETS_VAULT_TLS_VERIFY` | `true` | <span class="env-status env-status-opt">Optional</span> Verify Vault TLS; keep enabled in production. |
| `SECRETS_VAULT_CA_FILE` | empty | <span class="env-status env-status-opt">Optional</span> Vault CA certificate path for a private CA. |

---

## Paths & storage

| Variable | Default | Purpose |
| :--- | :--- | :--- |
| `DATA_HOST_DIR` | `../data` (wizard sets `./data`) | <span class="env-status env-status-sys">System</span> Host data directory: Lua scripts, email templates, uploads, generated keys, media. Relative paths resolve from the compose directory (`deploy/`). Changing it on an initialized instance loses access to data. |
| `PRIVATE_DATA_HOST_DIR` | `../data-private` (wizard sets `./data-private`) | <span class="env-status env-status-sys">System</span> Private key directory (JWT private key, `secret.key`). Mounted **only** into billing. Keep it separate from `DATA_HOST_DIR` and never delete it. |
| `DATA_DIR` | `/app/data` | <span class="env-status env-status-sys">System</span> Data path inside containers. |
| `PRIVATE_DATA_DIR` | `/app/private` | <span class="env-status env-status-sys">System</span> Private data path inside billing. |
| `LUA_SCRIPTS_DIR` | `/app/data/lua` | <span class="env-status env-status-opt">Optional</span> Lua scripts directory; defaults to `$DATA_DIR/lua`. No need to change inside containers. |
| `EMAIL_TEMPLATES_DIR` | `/app/data/email` | <span class="env-status env-status-opt">Optional</span> Jinja2 email templates directory; defaults to `$DATA_DIR/email`. |
| `PLUGIN_MIGRATION_LOCK_TTL_SEC` | `900` | <span class="env-status env-status-sys">System</span> Advisory lock TTL for plugin migrations, seconds. |
| `PLUGIN_MIGRATION_WAIT_SEC` | `120` | <span class="env-status env-status-sys">System</span> Maximum wait for another plugin migration lock, seconds. |
| `STORAGE_BACKEND` | `fs` | <span class="env-status env-status-opt">Optional</span> File storage backend: `fs` (local in `DATA_DIR`) or `s3`. |
| `S3_ENDPOINT` | empty | <span class="env-status env-status-opt">Optional</span> S3-compatible endpoint (MinIO, R2, etc.). |
| `S3_BUCKET` | empty | <span class="env-status env-status-opt">Optional</span> Bucket name. |
| `S3_REGION` | empty | <span class="env-status env-status-opt">Optional</span> S3 region. |
| `S3_KEY` | empty | <span class="env-status env-status-opt">Optional</span> S3 access key. |
| `S3_SECRET` | empty | <span class="env-status env-status-opt">Optional</span> S3 secret key. |
| `S3_SECRET_FILE` | empty | <span class="env-status env-status-opt">Optional</span> File containing the S3 secret key (if you do not want it in `.env`). |
| `S3_PUBLIC_URL` | empty | <span class="env-status env-status-opt">Optional</span> Public URL/CDN for files served from S3. |

> [!NOTE]
> With `STORAGE_BACKEND=s3` you must set at least `S3_ENDPOINT`, `S3_BUCKET`, `S3_KEY`, `S3_SECRET` and `S3_PUBLIC_URL` (or a public bucket domain). Otherwise media and plugin uploads will not work.

---

## Cache, TTL & limits

| Variable | Default | Purpose |
| :--- | :--- | :--- |
| `SETTINGS_CACHE_TTL` | `300` | <span class="env-status env-status-opt">Optional</span> Settings cache TTL, seconds. |
| `VERIFY_TOKEN_TTL` | `3600` | <span class="env-status env-status-seed">Seed</span> Email verification/password reset code TTL, seconds; seeded into `mail.code_ttl`. |
| `OAUTH_STATE_TTL` | `600` | <span class="env-status env-status-opt">Optional</span> OAuth state TTL in Valkey, seconds. |
| `LOG_ROW_LIMIT` | `1000000` | <span class="env-status env-status-opt">Optional</span> Row limit for self-cleaning log tables. |

---

## Media limits & pipeline

Some limits below are seeded into `settings` on first boot and then edited in the admin panel (media section). ENV only defines initial values.

| Variable | Default | Purpose |
| :--- | :--- | :--- |
| `MEDIA_SMALL_MAX_BYTES` | `1048576` | <span class="env-status env-status-seed">Seed</span> “Small file” threshold (1 MiB): below it `media.upload.image` is enough. |
| `MEDIA_MAX_BYTES` | `524288000` | <span class="env-status env-status-seed">Seed</span> Hard file size ceiling (500 MiB) for accounts allowed to upload video. |
| `MEDIA_UPLOADS_PER_HOUR` | `30` | <span class="env-status env-status-seed">Seed</span> Hourly upload limit for regular users. |
| `USER_MEDIA_LIMIT` | `5` | <span class="env-status env-status-seed">Seed</span> Maximum media files per regular user. |
| `MEDIA_STATUS_TTL` | `3600` | <span class="env-status env-status-opt">Optional</span> Conversion status TTL in Valkey, seconds. |
| `MEDIA_BAN_SECONDS` | `180` | <span class="env-status env-status-opt">Optional</span> IP ban duration for forged `Content-Length`, seconds. |
| `MEDIA_KEEP_ORIGINAL` | `false` | <span class="env-status env-status-opt">Optional</span> Keep the original file after conversion. |
| `MEDIA_WEBP_QUALITY` | `82` | <span class="env-status env-status-opt">Optional</span> WebP quality (0–100). |
| `MEDIA_WEBM_CRF` | `33` | <span class="env-status env-status-opt">Optional</span> WebM CRF (0–63, lower = better). |
| `MEDIA_THUMB_SIZE` | `96` | <span class="env-status env-status-opt">Optional</span> Mini thumbnail side, px. |
| `MEDIA_THUMB_QUALITY` | `40` | <span class="env-status env-status-opt">Optional</span> Mini thumbnail WebP quality. |
| `MEDIA_UPLOAD_TOKEN_TTL` | `60` | <span class="env-status env-status-opt">Optional</span> One-time upload token TTL for two-step uploads, seconds. |
| `MEDIA_TASK_CONCURRENCY` | `4` | <span class="env-status env-status-opt">Optional</span> Concurrent media tasks limit. |
| `MEDIA_TASK_DLQ` | `media:tasks:dead` | <span class="env-status env-status-sys">System</span> Media task dead-letter queue. |
| `MEDIA_TASK_MAX_ATTEMPTS` | `5` | <span class="env-status env-status-opt">Optional</span> Maximum media task attempts. |
| `MEDIA_MAX_PREVIEWS` | `20` | <span class="env-status env-status-opt">Optional</span> Maximum preview variants per video. |
| `MEDIA_RESULT_DLQ` | `media:results:dead` | <span class="env-status env-status-sys">System</span> Conversion result dead-letter queue. |
| `MEDIA_RESULT_MAX_ATTEMPTS` | `5` | <span class="env-status env-status-opt">Optional</span> Maximum result processing attempts. |
| `MEDIA_RECLAIM_INTERVAL_SEC` | `30` | <span class="env-status env-status-opt">Optional</span> Reclaim interval for stuck PEL entries, seconds. |
| `MEDIA_RECLAIM_MIN_IDLE_MS` | `60000` | <span class="env-status env-status-opt">Optional</span> Minimum idle time for reclaim, ms. |
| `MEDIA_JOB_LOCK_TTL_SEC` | `900` | <span class="env-status env-status-opt">Optional</span> Conversion job lock TTL; must exceed the longest conversion. |

---

## Observability

| Variable | Default | Purpose |
| :--- | :--- | :--- |
| `METRICS_ENABLED` | `false` (template; code default `true`) | <span class="env-status env-status-opt">Optional</span> Exposes Prometheus `/metrics` on billing/mediaworker. Caddy hides `/metrics` externally. |
| `METRICS_TOKEN` | empty | <span class="env-status env-status-opt">Optional</span> Extra token for `/metrics` (`X-Metrics-Token` header). |
| `OTEL_ENABLED` | `false` | <span class="env-status env-status-opt">Optional</span> Enables OpenTelemetry tracing; `false` means zero overhead. Requires an OTLP endpoint. |
| `OTEL_EXPORTER_OTLP_ENDPOINT` | empty | <span class="env-status env-status-opt">Optional</span> OTLP collector endpoint: `http://jaeger:4317` for gRPC or `.../v1/traces` for HTTP. |
| `OTEL_EXPORTER_OTLP_PROTOCOL` | `grpc` | <span class="env-status env-status-opt">Optional</span> Export protocol: `grpc` or `http/protobuf`. |
| `OTEL_EXPORTER_OTLP_INSECURE` | `true` | <span class="env-status env-status-opt">Optional</span> Plaintext gRPC (internal network). For a TLS collector in production set `false`. |
| `OTEL_SERVICE_NAME` | empty | <span class="env-status env-status-opt">Optional</span> Service name in traces; empty = application name. |

---

## Rate limiting

| Variable | Default | Purpose |
| :--- | :--- | :--- |
| `RATE_LIMIT_ENABLED` | `true` | <span class="env-status env-status-opt">Optional</span> Enable Valkey-backed request rate limiting. |
| `RATE_LIMIT_DEFAULT_MAX` | `60` | <span class="env-status env-status-opt">Optional</span> Default request limit per window. |
| `RATE_LIMIT_DEFAULT_WINDOW` | `60` | <span class="env-status env-status-opt">Optional</span> Default limit window, seconds. |
| `RATE_LIMIT_AUTH_MAX` | `10` | <span class="env-status env-status-opt">Optional</span> Login/registration attempts per window. |
| `RATE_LIMIT_AUTH_WINDOW` | `60` | <span class="env-status env-status-opt">Optional</span> Login anti-bruteforce window, seconds. |
| `RATE_LIMIT_MAIL_MAX` | `3` | <span class="env-status env-status-opt">Optional</span> Verification/password reset email requests per window. |
| `RATE_LIMIT_MAIL_WINDOW` | `3600` | <span class="env-status env-status-opt">Optional</span> Email rate limit window, seconds. |

> [!CAUTION]
> Do not set overly strict limits in production: users and payment provider webhooks will start receiving `429`. Individual scopes can also be overridden in the admin panel (`ratelimit.kind.*`).

---

## SSE (account realtime events)

| Variable | Default | Purpose |
| :--- | :--- | :--- |
| `SSE_ENABLED` | `true` | <span class="env-status env-status-opt">Optional</span> Enable SSE `/api/v1/user/events/stream`; polling remains the fallback. |
| `SSE_HEARTBEAT_SEC` | `15` | <span class="env-status env-status-opt">Optional</span> Heartbeat comment interval, seconds (5–60). |
| `SSE_AUTH_RECHECK_SEC` | `30` | <span class="env-status env-status-opt">Optional</span> Auth recheck period for an open connection, seconds (10–300). |
| `SSE_MAX_LIFETIME_SEC` | `300` | <span class="env-status env-status-opt">Optional</span> Maximum single SSE connection lifetime, seconds (60–3600). |
| `SSE_MAX_CONNECTIONS_PER_ACCOUNT` | `5` | <span class="env-status env-status-opt">Optional</span> Concurrent SSE connections per account (1–50). |
| `SSE_MAX_CONNECTIONS_PER_IP` | `50` | <span class="env-status env-status-opt">Optional</span> Concurrent SSE connections per IP (1–500). |

---

## One-time seed variables: email, roles, UI & owner

These variables are read **only during first initialization**. After the first launch, change the corresponding values in the admin panel.

| Variable | Default | Purpose |
| :--- | :--- | :--- |
| `SMTP_HOST` | empty | <span class="env-status env-status-seed">Seed</span> SMTP host. Empty means email is not configured (no emails are sent). |
| `SMTP_PORT` | `587` | <span class="env-status env-status-seed">Seed</span> SMTP port. |
| `SMTP_USER` | empty | <span class="env-status env-status-seed">Seed</span> SMTP username. |
| `SMTP_PASS` | empty | <span class="env-status env-status-seed">Seed</span> SMTP password (encrypted in settings). |
| `SMTP_FROM` | empty | <span class="env-status env-status-seed">Seed</span> Sender email address. |
| `SMTP_TLS` | `true` | <span class="env-status env-status-seed">Seed</span> Use TLS/STARTTLS. |
| `ROLE_OWNER` | `owner` | <span class="env-status env-status-seed">Seed</span> Owner role name (only used when roles are created). |
| `ROLE_ADMIN` | `admin` | <span class="env-status env-status-seed">Seed</span> Administrator role name. |
| `ROLE_MANAGER` | `manager` | <span class="env-status env-status-seed">Seed</span> Manager role name. |
| `ROLE_SUPPORT` | `support` | <span class="env-status env-status-seed">Seed</span> Reserved support role name. |
| `ROLE_USER` | `user` | <span class="env-status env-status-seed">Seed</span> Regular user role name. |
| `ROLE_BANNED` | `banned` | <span class="env-status env-status-seed">Seed</span> Banned user role name. |
| `UI_ADMIN_NAME` | `SaviorBill Admin` | <span class="env-status env-status-seed">Seed</span> Admin interface title (seeded into `ui.admin.name`). |
| `UI_CLIENT_NAME` | `SaviorBill Client` | <span class="env-status env-status-seed">Seed</span> Client interface title (`ui.client.name`). |
| `OWNER_LOGIN` | `owner` | <span class="env-status env-status-boot">Bootstrap</span> Owner login created once on first boot. Changing it later has no effect. |
| `OWNER_PASS` | `owner` | <span class="env-status env-status-boot">Bootstrap</span> Owner password. **Replace before launch**; `owner`/`owner` fails startup in production. |
| `OWNER_EMAIL` | `owner@example.com` | <span class="env-status env-status-boot">Bootstrap</span> Owner email (notifications/wizard Let's Encrypt contact). |

---

## Additional variables from code (not in `.env.example`)

Usually you do not need to set these manually — defaults are correct for the standard stack.

| Variable | Default | Purpose |
| :--- | :--- | :--- |
| `MEDIAWORKER_URL` | `http://mediaworker:8001` | Internal mediaworker URL for billing service calls. |
| `RELEASE_CHANNEL` | `latest` | Update channel; compose sets it from `TAG`. |
| `PLUGINS_DIR` | `$DATA_DIR/plugins` | Server plugins directory. |
| `EMAIL_SYNC_TO_FS` | auto (`true` for `fs`) | Sync emails/templates to filesystem. |
| `PROMO_RESERVATION_TTL_SEC` | `3600` | How long a promo code stays reserved for an unpaid order, seconds. |
| `REFERRAL_PERCENT` | `0` | Seed for global referral bonus percent (0 = disabled). |
| `MEDIA_QUOTA_IMAGE_BYTES` | `52428800` | Seed for per-account stored image quota (50 MiB). |
| `MEDIA_QUOTA_VIDEO_BYTES` | `2147483648` | Seed for per-account video quota (2 GiB). |
| `RATE_LIMIT_SENSITIVE_MAX` / `_WINDOW` | `20` / `60` | Sensitive action limit (purchases, promo codes, deliveries). |
| `WS_HANDSHAKE_TIMEOUT_SEC` | `10` | Wait for the first authenticated WebSocket frame, seconds. |
| `WS_PREAUTH_MAX_PER_IP` | `20` | Concurrent pre-auth WebSocket connections per IP. |
| `WS_MAX_FRAME_BYTES` | `16384` | Maximum incoming WS frame size, bytes. |
| `METRICS_RATE_LIMIT_MAX` / `_WINDOW` | `120` / `60` | `/metrics` request limit against token brute force. |
| `TASKLOG_MAXLEN` / `TASKLOG_TTL` | `500` / `604800` | Task log length and TTL in Valkey. |
| `LUA_TASK_STREAM_MAXLEN` | `10000` | Approximate `lua:tasks` length cap. |
| `LUA_HTTP_TIMEOUT` / `LUA_MAX_HTTP_TIMEOUT` | `15` / `30` | Default and maximum Lua HTTP timeout, seconds. |
| `LUA_MAX_HTTP_BODY_BYTES` | `10485760` | Maximum HTTP response body size for Lua (10 MiB). |
| `LUA_HTTP_BLOCK_PRIVATE` | `1` | Block SSRF requests from Lua into private networks. `0` only for deliberate debugging. |
| `LUA_MAX_INSTRUCTIONS` | `50000000` | Lua instruction budget per run. |
| `LUA_MAX_STRING_BYTES` | `1048576` | `string.rep` result limit (1 MiB). |
| `LUA_CHUNK_CACHE_SIZE` | `64` | Compiled chunk cache size inside luaworker. |
| `ALLOW_NATIVE_LUA_MODULES` | `false` | Allow `.so` modules in `.tar.gz` bundles; keep `false` unless you know what you are doing. |
| `LUA_LOG_TTL` / `LUA_RESP_KEY_TTL_SEC` | `3600` / `300` | TTL of Lua logs and responses in Valkey. |
| `LUA_CACHE_PREFIX` / `LUA_CACHE_TIMEOUT_SEC` | `luacache:` / `2` | Key prefix and timeout for Lua `cache.*` operations. |
| `JWT_KID*`, `JWT_PUBLIC_KEY_PREV*` | auto | JWT key rotation service fields; managed automatically, no manual setup needed. |
| `AUTH_SESSION_HASH_KEY(_FILE)` | auto | Session hashing key generated in `PRIVATE_DATA_DIR`. |
| `SMTP_FROM_NAME`, `SMTP_ENCRYPTION`, `SMTP_TIMEOUT`, `SMTP_PASS_FILE` | — / `starttls` / `10` / empty | Extra SMTP parameters (seed), editable in the admin panel. |
| `MAIL_DRIVER`, `MAIL_LUA_SCRIPT_ID`, `MAIL_LUA_SCRIPT_VERSION` | `smtp` / — / — | Email transport selection: built-in SMTP or a Lua script. |
| `KEYS_LOW_THRESHOLD` | `5` | Seed low-stock threshold (`low_stock` status). |
| `ROLE_MEDIA`, `ROLE_GUEST` | `media`, `guest` | Reserved roles (guest = unverified email). |
| `SCHEDULER_HTTP_ADDR`, `SCHEDULER_HORIZON_SEC`, `SCHEDULER_SWEEP_INTERVAL_SEC` | `:8090`, `3600`, `10` | Scheduler health address, horizon and sweep frequency. |
| `SCHEDULER_BATCH_SIZE`, `SCHEDULER_MAX_PENDING`, `SCHEDULER_LOCK_KEY` | `50`, `5000`, `scheduler_leader` | Batch size, backpressure and leader advisory lock key. |
| `SCHEDULER_CRON_MEDIA_CLEANUP_SEC`, `SCHEDULER_CRON_MEDIA_SWEEP_SEC` | `600`, `60` | Media cleanup cron intervals. |
| `DATABASE_URL`, `VALKEY_URL`, `VALKEY_PASSWORD`, `DB_PASSWORD` | — | Full DSN/password alternatives for scheduler (partially mediaworker); not needed in stock compose. |
| `MEDIA_TASK_CONCURRENCY_IMAGE` / `_VIDEO` | `3` / `1` | Separate parallel image/video processing limits. |
| `MEDIA_CONVERT_TIMEOUT_SEC`, `MEDIA_WEBM_CPU_USED` | `1800`, `4` | Conversion timeout and ffmpeg CPU threads. |
| `MEDIA_JOB_EVENTS_STREAM` / `_GROUP` / `_MAXLEN`, `MEDIA_JOB_STALE_AFTER_SEC` | `media:job_events` / `billingjobevents` / `10000` / `1800` | Media job lifecycle events and stale threshold. |
| `LUA_METRICS_*`, `MEDIA_METRICS_*`, `SELF_METRICS_*` | `15` / `60` / `30`, etc. | Worker and billing metric collection/publishing intervals. |

---

## Practical guide: changing `.env` safely

1. **Back up** `.env`, `docker-compose.yml` and the `data-private/` directory (encryption keys live there).
2. **Change only the field you need**, keeping the `KEY=VALUE` format without extra spaces or quotes (quotes are only needed for values with spaces/special characters).
3. Reload the configuration:
   ```bash
   cd /opt/saviorbill
   ./setup.sh restart        # or ./setup.sh up
   # check status:
   docker compose ps
   ./setup.sh logs
   ```
4. If you change a **seed variable** (SMTP, media limits, `lua.*`, `billing.pay_recheck.*`) on a running instance, update it in the **admin panel**, not in `.env`.
5. **Never edit** `.env` inside containers and never commit it to git. The file must be `600` (`chmod 600 .env`).
6. **Updating the stack:** `./setup.sh update` preserves your `.env`, fetches the new `docker-compose.yml`/`Caddyfile`/`.env.example`, and appends only missing keys from the new template. Existing values are never overwritten.
7. **Changed domains?** Update `DOMAIN`, `API_DOMAIN`, `MEDIA_DOMAIN`, `CLIENT_DOMAIN`, `PUBLIC_URL`, `MEDIA_PUBLIC_URL`, `CORS_ORIGINS`, restart, and make sure DNS points to the server (Caddy issues certificates automatically when `CADDY_SCHEME` is empty).
8. **Lost the owner password?** Do not try to “reseed” `OWNER_PASS` through `.env`: it is not read after initial setup. Use access recovery/admin tooling or the documented database reset procedure.
