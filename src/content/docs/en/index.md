---
title: 'Documentation'
description: 'How to launch a self-hosted digital store for keys, subscriptions and access with SaviorBill: installation, configuration, payments, automatic delivery, Lua contracts and Server-Driven UI.'
section: 'getting-started'
order: 0
---

SaviorBill is a self-hosted digital store for keys, subscriptions and access: storefront, service catalog and pricing, key pools, payments, automatic delivery, promo codes, triggers, plugins and isolated Lua logic. Under the hood it is a full billing engine and Server-Driven UI, packaged as a ready-to-run store for digital goods. This page is the entry point to the documentation.

## Getting started

1. **[Quickstart](/en/docs/quickstart)** — deploy the stack with one command, pick domains and sign in to the admin panel.
2. **[Environment variables (.env)](/en/docs/env)** — the complete `.env` reference: what is required, what is safe to leave untouched and which values are only applied on first boot.
3. **Pick an integration path:**
   - [`manifest.json` specification](/en/docs/lua-manifest) — module metadata, admin/checkout forms, SDUI layouts and custom actions.
   - [Lua script contracts](/en/docs/lua-contracts) — services, payments, OAuth/OIDC, triggers, email transport and FX rates.
   - [LuaWorker sandbox API](/en/docs/lua-api) — HTTP, cryptography, cache, `billing.*`, logging and execution limits.
   - [Server-Driven UI components](/en/docs/sbuisdk-components) — declarative storefront screens and delivered service cards.
4. Find ready-made modules in the **[Hub](/en/hub)** and reference sources in the [`examples/lua`](https://github.com/UNVISLATE/SaviorBill/tree/master/examples/lua) directory of the repository.

## How the platform is built

| Component | Responsibility |
| :--- | :--- |
| **Billing** (`src/`) | FastAPI core: REST/WS API, accounts, catalog, orders, payments, operations, promocodes, plugins and Admin UI backend. |
| **Scheduler** (`scheduler/`) | Go scheduler with transactional outbox: expiry, renewals, payment rechecks and media cleanup. |
| **LuaWorker** (`luaworker/`) | Isolated Lua 5.4 sandbox: runs delivery, payment, OAuth, trigger and email integrations. |
| **MediaWorker** (`mediaworker/`) | Media pipeline: uploads, WebP/WebM conversion, previews, local filesystem or S3 storage. |
| **PostgreSQL + Valkey** | Primary database and bus/cache: Redis Streams, lease locks, settings and catalog cache. |
| **Admin UI & Client UI** | React interfaces: administrator panel and customer storefront (`SBPersonalAccountClient`). |

## Documentation sections

| Section | What is inside |
| :--- | :--- |
| **Getting Started** | Installation, server requirements and access to services after launch. |
| **Configuration** | Detailed reference for every `.env` variable, secrets, domains and background task settings. |
| **Integrations & Lua** | Execution contracts, service lifecycle, payment flows, sandbox and module packaging. |
| **Server-Driven UI (sbuiSDK)** | Component schemas, checkout forms, copy fields, QR codes, dialogs and data interpolation. |
| **Hub** | Catalog of official and community modules with ready `.zip` archives and source code. |
| **Releases & Roadmap** | Container builds, changelogs and platform plans. |

## Useful links

- [SaviorBill Hub](/en/hub) — ready-to-use integrations (YooKassa, CryptoBot, Marzban and more).
- [Releases](/en/releases) — image versions and changelogs.
- [Roadmap](/en/roadmap) — current and planned milestones.
- [GitHub repository](https://github.com/UNVISLATE/SaviorBill) — source code, examples and issue tracker.
