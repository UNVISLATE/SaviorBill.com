---
title: 'Complete Lua Script Contracts (A–Z)'
description: 'Current SaviorBill Lua contracts: services, payments, OAuth/OIDC, triggers, mail transport and FX rate sources. Input ctx structures, actions, return fields and idempotency rules.'
section: 'lua'
order: 20
---

## General execution rules

All SaviorBill integrations run inside an isolated **LuaWorker** (Lua 5.4). A script is a Lua module returning a table with a `handle(ctx)` function:

```lua
local M = {}

function M.handle(ctx)
  -- process ctx.action
  return { public = {}, private = {} }
end

return M
```

- `ctx` is a JSON-compatible task dictionary prepared by the core. Scripts have no direct access to PostgreSQL.
- The returned table is `{ public = {...}, private = {...} }`:
  - **`public`** — customer-visible data (links, keys, subscription URLs, SDUI layouts, etc.);
  - **`private`** — internal billing data; never expose it to customers and do not treat it as a secret vault.
- Service scripts additionally support top-level `state`, `expires_at`, `poll`; payment scripts support `ok`, `error`, `retryable`. The runtime (`luaworker/src/handlers.lua::run_script`) returns: `ok`, `public`, `private`, `status`, `state`, `poll`, `error`, `retryable`, `expires_at`, `next_run`, `logs`.
- `run_script` always returns **logs** (`log(...)`), on success and on error/timeout. Never log secrets, tokens, signatures or full payment payloads.
- Every task has a server-side deadline (`LUA_CALL_TIMEOUT` / `lua.call_timeout_sec`) checked in instructions, HTTP calls and `cache.*`. The soft memory limit is `LUA_MEMORY_WARN_MB` (default 64 MB). Exceeding limits or raising an error produces a format A diagnostics dump (traceback/stack, peak memory, instructions, duration, logs, masked `ctx`); retention is `lua.diagnostics_retention_days`.
- The environment (`_ENV`) and module are created fresh on every run; globals do not persist between tasks. The compiled chunk is cached by SHA-256 within the worker process.
- **Fail-closed:** a missing or corrupted script file is an execution error. Never silently fall back to a different version/script or an empty result.
- **Idempotency:** `ctx.idempotency_key` is stable across retries/reclaims. A script must not create a duplicate external resource/payment/refund for the same key.

---

## 1. Service script (`kind = "service"`)

Manages the lifecycle of a delivered service: VPN subscription, VPS, license, game server, etc.

### Supported actions (`ctx.action`)

| Action | When it runs |
| :--- | :--- |
| `create` | Initial provisioning after order payment or a manual grant. |
| `renew` | Service renewal (payment, balance charge, auto-renew). |
| `reconfigure` | Configuration change without a tier change (`old_config`/`new_config`). |
| `upgrade` | Instant tier/configuration upgrade with prorated payment. |
| `freeze` | Freeze the service (temporarily disable access). |
| `unfreeze` | Unfreeze after payment/recovery. |
| `start` | Start a stopped service (if supported). |
| `stop` | Stop the service without deleting it. |
| `delete` | Remove the service and release external resources. |
| `poll` | Periodic polling of async provisioning (`state = "provisioning"`). |
| `custom.<key>` | Custom action from the manifest/service `custom_actions`. |

Actions the script actually supports are declared in its `actions` list (manifest/Lua script record). `create` is mandatory for a service script.

### Context `ctx`

| Field | Type | Description |
| :--- | :--- | :--- |
| `action` | `string` | Current lifecycle action. |
| `idempotency_key` | `string` | For `create`: `usvc:<id>:create`. For operations: `usvc:<id>:<action>:op:<operation_id>`. Stable across retries and reclaim. |
| `lua` | `table` | `{ id, slug, name, kind, actions, settings }` — script metadata and template `settings`. |
| `user` | `table` | `{ id, login, email, is_active, is_verified, role, role_id, balance, bonus_balance, created_at, last_login, service, payment }`. `service` is the specific user service: `{ id, service_id, payment_id, status, price, discount, duration, actions, expires_at, public_data, private_data, product_key, product_kind, params }`. `payment` is a payment id or `nil`. Monetary values are strings. |
| `service` | `table` | Catalog reference: `{ id, slug, name, description, catalog_id, price, currency, price_type, pricing_config, delivery, lua_script_id, duration, actions, params, settings, is_active }`. `settings` are **effective** settings (merged with tier/components); `actions` come from the Lua script. |
| `order` | `table` | `{ amount, currency, tier, group, components, form, old_config?, new_config? }`. `tier`/`group` are objects (e.g. `tier = { code, title, duration_seconds }`), `components` are normalized configurator values, `form` contains `client_order_form` values. |
| `payment` | `table \| nil` | Snapshot of the linked payment (same fields as `ctx.payment` in the payment section) when the action is payment-driven. |

> [!NOTE]
> `ctx.service.settings` overrides `ctx.lua.settings`. Inheriting template settings is acceptable only for explicitly optional keys; a missing required key must raise an error instead of silently falling back to `or default`.

### Return value

```lua
return {
  public = {
    subscription_url = "https://panel.example.com/sub/token_xyz",
    username = "sb_104_a89f2e"
  },
  private = {
    username = "sb_104_a89f2e"
  },
  state = "active",          -- active | provisioning | frozen | stopped | cancelled
  expires_at = 1772592000,   -- Unix timestamp (seconds), optional
  -- for async provisioning (state = "provisioning"):
  poll = { action = "poll", interval_sec = 15, max_attempts = 20, backoff = "exponential" }
}
```

- `public` and `private` are merged with the previously stored `public_data` / `private_data` (return new/changed keys, but make sure values like `username` are preserved when later calls rely on `ctx.user.service.private_data`).
- `state`:
  - `active` — service is active;
  - `frozen` — frozen;
  - `stopped` — stopped/deleted;
  - `cancelled` — cancelled;
  - `provisioning` — async provisioning is still in progress; may be accompanied by `poll = { action?, interval_sec?, max_attempts?, backoff? }`. The scheduler periodically invokes the specified action (default `poll`); `interval_sec` is clamped to 5–300, `max_attempts` to 1–60, `backoff` is `fixed` or `exponential`. Return the final `state` (`active`/`stopped`) once provisioning completes.
- If `state` is omitted, the core defaults: `stop`/`delete` → `stopped`, `freeze` → `frozen`, `start`/`unfreeze`/`poll` → `active`.
- `expires_at` is the expiration Unix timestamp in seconds; the core reschedules `svc_expire`/`svc_auto_renew`.
- Returning `ok = false` with `error` makes applying the result fail (for service actions); external failures are usually raised with `error("...")`.

> [!TIP]
> For `create` idempotency, cache the result by `ctx.idempotency_key` in `cache`, or check whether the external resource with a deterministic name derived from `ctx.user.id`/`ctx.user.service.id` already exists.

---

## 2. Payment gateway (`kind = "payment"`)

A single action-driven script handles the entire payment flow: invoice creation, webhook, status recheck and refund.

### Lifecycle highlights

1. `POST /api/v1/user/purchases/create` (and service purchases) creates a `pending` payment and a `payment.create` operation; HTTP responds `201 Created` + `operation_id`, and `pay_url` becomes available via `GET /api/v1/user/purchases/{id}` and SSE `payment.updated`. Lua `create` runs in the worker outside any DB transaction.
2. Webhooks are accepted on `GET|POST /api/v1/callback/payment/{slug}`. Lua `callback` runs **before** opening a DB transaction; `ctx.payment` and `ctx.user` are placeholders (`id = 0`), and the real payment is located from the script response (`private.payment_id` or `private.external_id`).
3. `check` is triggered by the scheduler (scheduled recheck of pending payments) or manually by an admin; it runs outside a DB transaction. Manual recheck/refund return `202 Accepted` + `Operation`.
4. `refund` runs in the worker outside any DB transaction.

### Supported actions

| Action | Required | Purpose |
| :--- | :---: | :--- |
| `create` | Yes | Create an invoice at the provider and return a payment URL. |
| `callback` | Yes | Validate an incoming webhook/refund notification and return payment status. |
| `check` | No | Re-query payment status from the provider API. |
| `refund` | No | Issue a refund through the provider API. |

### Context `ctx`

| Field | Description |
| :--- | :--- |
| `action` | `create`, `callback`, `check` or `refund`. |
| `idempotency_key` | `pay:<id>:<action>` — stable across retries/reclaims for `create`/`check`/`refund` operations. For `callback`, `payment.id = 0` (placeholder), so ensure webhook idempotency yourself. |
| `lua` | `{ id, slug, name, kind, actions, settings }`. |
| `user` | `{ id, login, email, is_active, is_verified, role, role_id, balance, bonus_balance, created_at, last_login, service = nil, payment = nil }`. For `callback` it is a placeholder (`id = 0`, `login = ""`). |
| `payment` | `{ id, account_id, provider, amount, currency, base_amount, base_currency, fx_rate, status, target, user_svc_id, external_id, return_url, public_data, private_data, created_at, paid_at, provider_data }`. |
| `payment.provider_data` | `{ slug, title, currency, currencies, enabled, secrets, extra }` — decrypted provider secrets in `secrets`, non-secret config in `extra`. |
| `request` | Only for `callback`: `{ method, ip, headers, query, body }`. `headers` are lowercase; `query` is a dictionary of query params; `body` is an **already parsed dictionary** (JSON object or form-urlencoded), not a raw string. |

**Currencies and amounts (important):**

- `payment.amount` / `payment.currency` are the amount and currency **in provider currency**, already converted by the core at a locked rate.
- `payment.base_amount` / `payment.base_currency` are the original amount and instance base currency; `payment.fx_rate` is the locked rate.
- `callback` and `check` must return the actually confirmed `private.paid_amount` and `private.paid_currency` (in provider currency). If omitted, the core falls back to the invoice amount/currency for legacy compatibility — new scripts must always return them.
- If `paid_currency` differs from the payment currency, the payment goes to `review` (`currency_mismatch`). Invalid/non-positive amounts or underpayment for `service`/`renew`/`upgrade` also send the payment to `review`.
- The core converts `paid_amount` back to base currency using the locked `fx_rate`.

### Return formats

**`create`:**

```lua
return {
  public = {
    pay_url = "https://checkout.provider.example/pay/abc123"
  },
  private = {
    external_id = "inv_12345",
    status = "pending"
  }
}
```

- Canonical link field is `public.pay_url` (the core also accepts `payment_url`/`url` aliases and normalizes them to `pay_url`).
- Use `ctx.idempotency_key` as the provider idempotency key when supported, and return a stable `external_id` on retries.
- Pass `payment.id` in provider metadata/payload so `callback` can locate the payment.

**`callback` and `check`:**

```lua
return {
  public = {},
  private = {
    ok = true,                    -- false -> HTTP 401 on callback (provider will retry)
    paid = true,                  -- payment confirmed
    failed = false,               -- failure/cancellation (or cancelled = true)
    paid_amount = "950.00",       -- actually paid amount in provider currency
    paid_currency = "RUB",        -- must match the payment currency
    payment_id = 8901,            -- internal payment id (when known)
    external_id = "inv_12345",    -- provider payment id
    status = "succeeded"
  }
}
```

- `private.ok = false` → callback responds `401` (provider retries delivery). To acknowledge the webhook while reporting an unpaid state, return `ok = true, paid = false`.
- `private.paid = true` → the core settles the payment idempotently: `target=balance` credits the balance, `target=service` creates a `service.create` operation + outbox, `renew`/`upgrade` create the respective operations.
- `private.failed = true` (or `cancelled = true`) → the payment becomes `failed`/`cancelled`, the promo reservation is released, and `payment.failed`/`payment.cancelled` events are published.
- The common callback endpoint responds with the `Payment` JSON model; do not rely on an arbitrary provider-specific ACK body.
- `callback` must be idempotent: repeated webhooks with the same status must not produce a second business effect.
- The webhook body arrives as a dictionary (`ctx.request.body.object.id`, etc.). The raw body string is not exposed; validate signatures/status by server-to-server recheck against the provider API (as in `yookassa_payment.lua` and `platega_payment.lua`).

**`refund`:**

```lua
return {
  public = {},
  private = {
    ok = true,
    refunded = true,
    external_id = "refund_992104"
  }
}
```

- `ok = true, refunded = true` confirms the refund; `ok = false` or `failed = true` without `refunded` makes the refund operation fail/go to `review` per operation handling rules.
- Use `ctx.idempotency_key` for provider refund idempotency.

---

## 3. OAuth / OIDC (`kind = "auth"`)

External login providers (Google, GitHub, Telegram, Discord, corporate OIDC).

### Actions

- `start` — build the provider authorization URL.
- `callback` — exchange `code` for tokens/profile.

### Context `ctx`

| Field | Description |
| :--- | :--- |
| `action` | `start` or `callback`. |
| `lua` | `{ id, slug, name, kind, actions, settings }`. |
| `provider` | `{ slug, title, scopes, secrets, extra }` — `secrets` contains `client_id`, `client_secret`, endpoint URLs, etc.; `scopes` is a scope string. |
| `redirect_uri` | SaviorBill callback URL for this provider. |
| `state` | Anti-fraud token: include it in the URL on `start`; on `callback` the core already verified state via Valkey. |
| `code` | Authorization code (`callback` only). |
| `nonce` | OIDC nonce (`start` only): pass it to the authorize request when supported. |
| `expected_nonce` | Expected nonce (`callback` only): verify it against the `id_token` `nonce` claim when using OIDC. |
| `request` | Optional incoming callback request (`LuaRequest`). |

### Return formats

- `start`:
  ```lua
  return { public = { authorize_url = "https://accounts.google.com/o/oauth2/v2/auth?..." } }
  ```
- `callback`:
  ```lua
  return {
    private = {
      ok = true,
      sub = "gh_9812401",              -- required stable provider user id
      email = "dev@unvi.xyz",
      email_verified = true,           -- controls user/guest role assignment
      name = "Andrey UNVI",
      picture = "https://avatars.githubusercontent.com/u/9812401",
      raw = { ... }                    -- raw provider profile
    }
  }
  ```

If `ok` is not `true` or `sub` is missing, the core responds `401` "failed to fetch user profile".

> [!WARNING]
> Do not trust `email_verified` from unverified sources: an unverified email yields the `guest` role. For OIDC always verify `nonce` (`ctx.expected_nonce`) when an `id_token` is present. Never accept `redirect_uri`/addresses from client parameters without validation.

---

## 4. Trigger (`kind = "trigger"`)

Binds a domain event (`user.registered`, `payment.paid`, `payment.failed`, `service.delivered`, `service.auto_renew.failed`, ...) to a Lua action.

### Context `ctx`

```lua
{
  event = "payment.paid",
  config = { webhook_url = "https://...", message = "..." }, -- trigger action config from admin UI
  data = { payment_id = 452, user_id = 104, amount = "150.00", currency = "RUB" },
  lua = { id = 7, slug = "notify", name = "Notifier", kind = "trigger", actions = {}, settings = { ... } }
}
```

- Events are delivered via transactional event-outbox (`scheduled_tasks(task_kind="trigger_event")`) with retry/backoff/DLQ; external calls (Lua/SMTP) run outside DB transactions.
- If the webhook is not configured and the contract allows it, the script may return a successful no-op. External failures must raise `error("...")` so the event is retried instead of being lost.
- Return shape: `{ public = {}, private = { ok = true, ... } }`.

---

## 5. Mail transport (`kind = "email"`)

Sends email via a third-party HTTP API (smtp.bz, Resend, Brevo, etc.) when SMTP is unavailable or blocked. Selected in mail settings (`mail.driver = "lua"`, `mail.lua_script_id`).

### Context `ctx`

```lua
{
  action = "send", -- "send" | "test"
  email = {
    to = "client@example.com",
    subject = "Order #104 activated",
    body = "<h1>...</h1>", -- html or plain text
    is_html = true,
    from_email = "no-reply@example.com",
    from_name = "SaviorBill Shop"
  },
  config = { endpoint = "https://api.smtp.bz/v1/smtp/send" }, -- non-secret params (may be empty)
  lua = { id, slug, name, kind, actions, settings }
}
```

- Return `{ ok = true }` on success or `{ ok = false, error = "error text" }`; `ok = false` makes the email send fail.
- Never hardcode API secrets in code: keep them in script settings (`ctx.lua.settings`) or `config` when supplied by an administrator.
- Example: `examples/lua/email/smtp_bz.lua`.

---

## 6. FX rate source (`kind = "generic"`)

When built-in sources (CBR, Frankfurter, ExchangeRate-API, etc.) are not enough, a Lua script can provide rates. Configure it in **Settings → Currency & Rates** as a "Lua script" source by its `slug`.

### Contract

The script is invoked with `ctx = { action = "rates" }` (the current core passes only `action`) and must return:

```lua
return {
  public = {
    rates = {
      USD = "95.5",
      EUR = "103.2"
    }
  }
}
```

- Key — ISO currency code (normalized to uppercase); **value — how much base currency one unit of the quoted currency costs** (with base `RUB`: `USD = "95.5"` means 1 USD = 95.5 RUB).
- Pass values as **strings**: Lua has a single numeric type (double); strings preserve precision.
- Do not include the base currency itself; invalid values (`<= 0`, non-numeric) are skipped; an empty list is an error.
- Report errors via `error("...")` — the text appears in the admin test result and logs.
- The result is cached by the core in Valkey for `billing.fx.cache_ttl_sec` (default 900 s), so a custom `cache` inside the script is usually unnecessary.

---

## 7. Validation & debugging

1. **Lint** in the admin editor or `POST /api/v1/admin/lua/lint` — checks syntax and the presence of `handle(ctx)` with no side effects.
2. **Test-run** — executes in a sandbox with a supplied `ctx`: `http` is stubbed (always returns `ok=false`), `billing.import_keys`/`send_email` return success stubs. Useful for logic and response shape checks.
3. **Logs by cid:** `GET /api/v1/admin/lua/executions/{cid}/logs`; logs are also stored in `task_archive.logs` and diagnostic dumps.
4. **Format A diagnostics** are available in the admin UI and `PRIVATE_DATA_DIR/lua_diagnostics`; `ctx` is sanitized (secrets masked).
5. **Reference examples:** [`examples/lua/`](https://github.com/UNVISLATE/SaviorBill/tree/master/examples/lua) — `services/marzban_vpn.lua`, `payments/yookassa_payment.lua`, `payments/platega_payment.lua`, `auth/oidc_auth.lua`, `triggers/notify.lua`, `email/smtp_bz.lua`.

> [!IMPORTANT]
> When changing a contract, update documentation, examples, tests and Python/Lua schemas together — otherwise `lint`/runtime and docs will drift apart.
