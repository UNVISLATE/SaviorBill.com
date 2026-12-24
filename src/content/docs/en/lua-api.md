---
title: 'Built-in LuaWorker Sandbox APIs & Functions'
description: 'LuaWorker sandbox reference: HTTP client, JSON, cryptography, Valkey cache, billing.* hooks, logging, execution limits and test-run differences.'
section: 'lua'
order: 30
---

## Sandbox environment

Scripts execute inside an isolated **LuaWorker** process (Lua 5.4). Every run gets a fresh `_ENV`; global variables do not persist between tasks.

Available global objects:

| Object | Purpose |
| :--- | :--- |
| `http` | Synchronous HTTP/HTTPS client and URL-encoding helpers. |
| `json` | `cjson`: `json.encode`, `json.decode`. |
| `crypto` | Hashes, HMAC, Base64, URL encoding, hex. |
| `cache` | Distributed Valkey-backed key-value cache. |
| `billing` | Internal core calls: `import_keys`, `send_email`. |
| `log` | Execution log collector (`log`, `log.info`, `log.warn`, `log.error`). |
| `string`, `table`, `math` | Standard libraries; `string.rep` is size-limited. |
| `os` | Only `os.time()` and `os.date()`. |
| Base functions | `tostring`, `tonumber`, `pairs`, `ipairs`, `type`, `error`, `assert`, `pcall`, `xpcall`. |

**Unavailable:** `io.*`, `os.execute`, `os.remove`, `os.rename`, `os.getenv`, `package.*`, `require`, `debug`, `load`, `dofile`, arbitrary global modules. Native `.so` modules from `.tar.gz` bundles are loaded only when `ALLOW_NATIVE_LUA_MODULES=true` (an operator decision).

### Execution limits

- **Instructions:** default `50,000,000` per run (`LUA_MAX_INSTRUCTIONS`).
- **Strings:** `string.rep` result is limited to `1,048,576` bytes (`LUA_MAX_STRING_BYTES`).
- **Memory:** soft limit `LUA_MEMORY_WARN_MB` (default 64 MB); exceeding it aborts execution and saves a diagnostic dump.
- **Time:** per-task deadline (`LUA_CALL_TIMEOUT` / `lua.call_timeout_sec`), enforced in the instruction hook, HTTP calls and `cache.*`.
- **`pcall` / `xpcall`** are safe wrappers: they catch regular errors but **never** swallow instruction-limit, timeout or memory-limit sentinels.

---

## 1. HTTP client (`http`)

```lua
local resp = http({
  url = "https://api.example.com/v1/users",
  method = "POST",             -- GET (default), POST, PUT, PATCH, DELETE
  headers = {
    ["authorization"] = "Bearer " .. token,
    ["content-type"] = "application/json"
  },
  body = json.encode({ name = "John" }),
  timeout = 10,                -- seconds (default 15, max 30)
  max_bytes = 1048576          -- optional response body size cap
})

if resp.ok and resp.status == 200 then
  local data = json.decode(resp.body)
else
  error("API error: " .. tostring(resp.status) .. " " .. tostring(resp.error or resp.body))
end
```

`http.request(options)` is equivalent to `http(options)`.

### Response `resp`

| Field | Type | Description |
| :--- | :--- | :--- |
| `ok` | `boolean` | `true` only for HTTP 2xx status (and successful network exchange). |
| `status` | `number` | HTTP status code (or `0` on network error/block). |
| `headers` | `table` | Response headers. |
| `body` | `string` | Response body (empty string on error). |
| `error` | `string \| nil` | Error text: timeout, DNS, TLS, SSRF block, body limit, etc. |

### Restrictions & security

- Only `http://` and `https://` URLs are allowed. Redirects are disabled (`redirect = false`).
- **SSRF protection** (enabled by default): blocks `localhost`, `*.local`, `*.internal`, private IPv4/IPv6 ranges, IPv4-mapped IPv6, alternative IP literal encodings, URLs with `userinfo` (`http://user@host`), and hostnames resolving to private addresses. It can only be disabled by the operator via `LUA_HTTP_BLOCK_PRIVATE=0`; scripts cannot override it.
- **TLS:** certificate chain and hostname are verified by default. The operator supplies a custom CA bundle via `LUA_HTTP_CAFILE` (combined PEM with public and private roots). `LUA_HTTP_TLS_VERIFY=0` is an explicit process-level dev/test opt-out and is not available to scripts.
- **Timeouts:** `timeout` defaults to 15 s, max 30 s, additionally bounded by the remaining task deadline.
- **Response size:** default max 10 MiB (`LUA_MAX_HTTP_BODY_BYTES`); `max_bytes` can only lower this cap. Exceeding it returns `ok = false` with an error.
- Proxy is not supported.

### Helper methods

- **`http.urlencode(value)`** — encodes a string or a table as `application/x-www-form-urlencoded` (table keys are sorted for determinism).
  ```lua
  local form = http.urlencode({ username = "admin", password = "p@ss" })
  -- "password=p%40ss&username=admin"
  ```
- **`http.urldecode(str)`** — decodes percent-encoding (`+` → space).
- **`http.parse_form(body)`** — parses `a=1&b=2` into a table.

> [!NOTE]
> In **test-run** (the editor sandbox), `http` is stubbed: every call returns `{ ok = false, status = 0, body = "", error = "sandboxed: external http disabled" }` and logs a warning. Real requests happen only in the production LuaWorker.

---

## 2. JSON (`json`)

`cjson` library: **`json.encode(value)`** and **`json.decode(text)`**.

```lua
local payload = json.encode({ status = "active", count = 5 })
local ok, data = pcall(json.decode, resp.body)
if ok and type(data) == "table" then
  log.info("status", data.status)
end
```

- `json.decode` raises an error on invalid JSON — wrap it in `pcall` when the body comes from an external source.
- JSON `null` inside `ctx` is converted to `nil` before Lua executes (keys with `null` values disappear from tables), so the usual `value or default` works.

---

## 3. Cryptography (`crypto`)

Implemented on top of OpenSSL (`luaossl`); hex/base64 are pure Lua. Every hash and HMAC returns a **lowercase hex string**.

| Function | Description |
| :--- | :--- |
| `crypto.md5(s)` | MD5 hex (legacy protocol compatibility only, never for passwords). |
| `crypto.sha1(s)` | SHA-1 hex. |
| `crypto.sha256(s)` | SHA-256 hex (64 chars). |
| `crypto.sha512(s)` | SHA-512 hex (128 chars). |
| `crypto.hmac_sha256(key, data)` | HMAC-SHA256 hex. |
| `crypto.hmac_sha512(key, data)` | HMAC-SHA512 hex. |
| `crypto.base64_encode(data)` | Standard Base64 encoding. |
| `crypto.base64_decode(b64)` | Base64 decoding (non-base64 chars are ignored). |
| `crypto.url_encode(value)` | Percent-encoding for a string or table (same as `http.urlencode`). |
| `crypto.url_decode(str)` | Percent-decoding. |
| `crypto.hex(binary)` | Bytes → hex string. |

CryptoPay (CryptoBot) signature check example:

```lua
local secret_key = crypto.sha256(token)
local calculated = crypto.hmac_sha256(secret_key, raw_body)
if string.lower(calculated) ~= string.lower(received_signature) then
  error("invalid webhook signature")
end
```

> [!NOTE]
> In a payment `callback`, `ctx.request.body` is already parsed into a table, not a raw string. If a provider signs the exact raw request body, verify the payment via a server-to-server API call (as with YooKassa/Platega) — the raw body is not part of the contract.

---

## 4. Cache (`cache`)

Distributed key-value cache in Valkey. Keys automatically receive the `LUA_CACHE_PREFIX` prefix (default `luacache:`), so use your own namespace (`"marzban:token:" .. domain`).

| Function | Description |
| :--- | :--- |
| `cache.get(key)` | Return a string or `nil`. |
| `cache.set(key, value, ttl?)` | Store a string (value is converted to string); optional `ttl` in seconds. |
| `cache.del(key)` | Delete the key. |
| `cache.incr(key)` | Atomically increment an integer counter by 1 and return the new value. |

```lua
local token = cache.get("admin_token:" .. domain)
if not token then
  token = fetch_token()
  cache.set("admin_token:" .. domain, token, 1800)
end
```

The Valkey connection opens lazily on first use and closes when the task finishes. Operation timeout is `LUA_CACHE_TIMEOUT_SEC` (default 2 s), additionally bounded by the task deadline. Operations raise a Lua error when Valkey is unavailable.

---

## 5. Internal core calls (`billing`)

### `billing.import_keys(service_or_slug, keys)`

Imports an array of digital keys into a service (by numeric `id` or `slug`). Empty/non-string elements are skipped; an empty list is an error.

```lua
local res = billing.import_keys("steam-gift-cards", {
  "XXXX-YYYY-ZZZZ-0001",
  "XXXX-YYYY-ZZZZ-0002"
})
if res.ok then
  log.info("imported", res.imported, "duplicates", res.duplicates)
else
  error(res.error or "import_keys failed")
end
```

Returns `{ ok = true, imported = N, duplicates = M, available_total = K }` or `{ ok = false, error = "..." }`. Uses the `LUA_SERVICE_TOKEN` / `LUA_SERVICE_TOKEN_FILE` service token and the internal billing endpoint.

### `billing.send_email(opts)`

Sends an email through the core-configured mail transport with Jinja2 template rendering.

| `opts` field | Required | Description |
| :--- | :---: | :--- |
| `to` | Yes | Recipient email. |
| `template` | Yes | Template slug or ID from the admin panel. |
| `context` | No | Jinja2 context variables table. |
| `from_email` | No | Override sender address. |
| `from_name` | No | Override sender name. |

Returns `{ ok = true }` or `{ ok = false, error = "..." }`.

```lua
billing.send_email({
  to = "buyer@example.com",
  template = "vpn_welcome_instructions",
  context = { username = "user_42", subscription_url = "https://..." }
})
```

In test-run both methods are stubbed: `import_keys` returns success counters, `send_email` returns `{ ok = true }`, and calls are written to the log.

---

## 6. Logging (`log`)

Worker entries are collected into a `logs` array (`ts`, `level`, `msg`), returned in the `run_script` result on both success and error/timeout, stored in Valkey `lua:log:{cid}` (TTL `LUA_LOG_TTL`, default 3600 s) and archived in `task_archive.logs`.

```lua
log("Script started for action: " .. tostring(ctx.action)) -- = log.info
log.info("Authorization succeeded")
log.warn("Retrying request after timeout")
log.error("User creation failed: " .. tostring(err))
```

Arguments are joined with spaces like `print`. **Never** log secrets, tokens, `Authorization` headers, signatures or full payment webhook bodies.

---

## 7. Debugging & diagnostics

- `lint` checks syntax and the presence of `handle(ctx)` without executing the code.
- `test-run` executes with a supplied `ctx` and stubbed `http`.
- Logs by `cid`: `GET /api/v1/admin/lua/executions/{cid}/logs`.
- On error/timeout/memory threshold a format A diagnostic dump is saved (`PRIVATE_DATA_DIR/lua_diagnostics`): stack, peak memory, instructions, duration, logs and `ctx` with masked secrets (`secret`, `password`, `token`, `authorization`, `cookie`, `api_key`, `signature`, etc.).
