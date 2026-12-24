---
title: 'Quickstart'
description: 'Deploy SaviorBill on a server with the official interactive installer: domains, HTTPS, secrets, storefront and starting the stack.'
section: 'getting-started'
order: 1
---

## One-line deployment

To deploy SaviorBill on a clean Linux server (Ubuntu 22.04+ / Debian 12+), run the official quickstart installer:

```bash
curl -fsSL https://get.saviorbill.com | bash
```

The installer deploys into `/opt/saviorbill` (override the directory with `SAVIORBILL_DIR`).

### What the installer does

1. Checks for `Docker` and `Docker Compose` and installs them when missing.
2. Downloads the latest `docker-compose.yml`, `Caddyfile`, `.env.example` template and per-domain Caddy templates.
3. Lets you pick a deployment mode:
   - **Production** — custom domains and automatic HTTPS (Let's Encrypt via Caddy);
   - **Local / IP Demo** — plain HTTP stand on an IP or `localhost` (`DEBUG=true`, `CADDY_SCHEME=http://`).
4. Configures routing: shared domain for the admin panel and API or a dedicated API subdomain, shared or dedicated media domain.
5. Optionally enables the customer storefront [`SBPersonalAccountClient`](https://github.com/UNVISLATE/SBPersonalAccountClient) (`COMPOSE_PROFILES=client`, `CLIENT_DOMAIN`).
6. Generates `DB_PASS`, `BUS_SIGNING_KEY`, the owner password, `PUBLIC_URL`, `MEDIA_PUBLIC_URL` and `CORS_ORIGINS`, and writes `.env` with `600` permissions.
7. Asks for the `luaworker` replica count (`LUA_WORKERS`, default `2`), release channel (`latest` / `nightly`), and owner login/password/email.
8. Pulls images (`docker compose pull`) and starts the stack (`docker compose up -d`).

Every `.env` parameter is documented in the dedicated reference: **[Environment Variables (.env)](/en/docs/env)**.

---

## Accessing services after launch

Once the installer finishes, these endpoints are available:

- **Admin UI:** `https://<DOMAIN>/`
- **Billing REST API:** `https://<DOMAIN>/api/v1/` (or `https://<API_DOMAIN>/api/v1/` with a dedicated API domain)
- **OpenAPI / ReDoc (billing):** `https://<DOMAIN>/api/docs` and `https://<DOMAIN>/api/redoc` (when `DOCS_ENABLED=true`)
- **Media server:** `https://<MEDIA_DOMAIN>/` and OpenAPI at `/api/media/docs`
- **Customer portal (storefront):** `https://<CLIENT_DOMAIN>/` — if the storefront was enabled during setup
- **Payment provider webhook URL:** `https://<DOMAIN>/api/v1/callback/payment/<slug>`

Local/IP demo mode uses `http://` and the ports from `HTTP_PORT` / `HTTPS_PORT` (80/443 by default).

---

## Managing the stack

The installer saves `setup.sh` in the installation directory. Running it without arguments when `.env` exists opens the interactive menu.

```bash
cd /opt/saviorbill

./setup.sh                 # interactive menu
./setup.sh up              # start the stack
./setup.sh down            # stop the stack
./setup.sh restart         # restart containers
./setup.sh logs [service]  # stream logs (optional service name)
./setup.sh update          # update compose/Caddy/images while keeping .env and data
./setup.sh info            # print access summary and credentials
./setup.sh --reconfigure   # re-run the setup wizard
```

Updating via `./setup.sh update` preserves your `.env` and the `data/`, `data-private/` directories; missing keys from the new `.env.example` are appended to `.env` without overwriting your values.

---

## System requirements

| Resource | Minimum | Recommended |
| :--- | :--- | :--- |
| **CPU** | 1 core | 2+ cores |
| **RAM** | 1 GB | 2–4 GB |
| **Disk (NVMe/SSD)** | 20 GB | 40+ GB |
| **OS** | Ubuntu 22.04+, Debian 12+ | Ubuntu 24.04 LTS |

> [!TIP]
> If you plan to process video via mediaworker or run multiple `LUA_WORKERS` replicas, budget extra RAM and CPU: ffmpeg and Argon2id are resource-hungry.

---

## What's next

- **[Environment Variables (.env)](/en/docs/env)** — what each option does and which values should be left alone.
- **[manifest.json specification](/en/docs/lua-manifest)** — how to package and describe your own Lua module.
- **[Lua script contracts](/en/docs/lua-contracts)** — services, payments, OAuth, triggers, email and FX rates.
- **[Hub](/en/hub)** — ready-made modules (YooKassa, CryptoBot, Marzban and more).
