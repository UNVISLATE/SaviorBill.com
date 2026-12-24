---
title: 'Встроенные API и функции песочницы LuaWorker'
description: 'Справочник песочницы LuaWorker: HTTP-клиент, JSON, криптография, кэш Valkey, вызовы billing.*, логирование, лимиты и отличия test-run.'
section: 'lua'
order: 30
---

## Окружение песочницы

Скрипты исполняются в изолированном процессе **LuaWorker** (Lua 5.4). Каждый запуск получает свежее окружение `_ENV`; глобальные переменные между задачами не сохраняются.

Доступные глобальные объекты:

| Объект | Назначение |
| :--- | :--- |
| `http` | Синхронный HTTP/HTTPS-клиент и helpers для URL-кодирования. |
| `json` | `cjson`: `json.encode`, `json.decode`. |
| `crypto` | Хеши, HMAC, Base64, URL-кодирование, hex. |
| `cache` | Распределённый key-value кэш в Valkey. |
| `billing` | Внутренние вызовы ядра: `import_keys`, `send_email`. |
| `log` | Сбор логов выполнения (`log`, `log.info`, `log.warn`, `log.error`). |
| `string`, `table`, `math` | Стандартные библиотеки; `string.rep` ограничен по размеру. |
| `os` | Только `os.time()` и `os.date()`. |
| Базовые функции | `tostring`, `tonumber`, `pairs`, `ipairs`, `type`, `error`, `assert`, `pcall`, `xpcall`. |

**Недоступно:** `io.*`, `os.execute`, `os.remove`, `os.rename`, `os.getenv`, `package.*`, `require`, `debug`, `load`, `dofile`, произвольные глобальные модули. Нативные `.so`-модули из `.tar.gz`-бандлов подключаются только при `ALLOW_NATIVE_LUA_MODULES=true` (операторское решение).

### Лимиты исполнения

- **Инструкции:** по умолчанию `50 000 000` на запуск (`LUA_MAX_INSTRUCTIONS`).
- **Строки:** результат `string.rep` не больше `1 048 576` байт (`LUA_MAX_STRING_BYTES`).
- **Память:** мягкий порог `LUA_MEMORY_WARN_MB` (по умолчанию 64 МБ); при превышении выполнение прерывается и сохраняется диагностический дамп.
- **Время:** общий дедлайн задачи (`LUA_CALL_TIMEOUT` / `lua.call_timeout_sec`), проверяется в цикле инструкций, HTTP и `cache.*`.
- **`pcall` / `xpcall`** заменены на безопасные версии: они перехватывают обычные ошибки, но **никогда** не скрывают превышение инструкций, таймаут или лимит памяти.

---

## 1. HTTP-клиент (`http`)

```lua
local resp = http({
  url = "https://api.example.com/v1/users",
  method = "POST",             -- GET (по умолчанию), POST, PUT, PATCH, DELETE
  headers = {
    ["authorization"] = "Bearer " .. token,
    ["content-type"] = "application/json"
  },
  body = json.encode({ name = "John" }),
  timeout = 10,                -- секунд (по умолчанию 15, максимум 30)
  max_bytes = 1048576          -- необязательный лимит размера тела ответа
})

if resp.ok and resp.status == 200 then
  local data = json.decode(resp.body)
else
  error("API error: " .. tostring(resp.status) .. " " .. tostring(resp.error or resp.body))
end
```

Вызов `http.request(options)` эквивалентен `http(options)`.

### Ответ `resp`

| Поле | Тип | Описание |
| :--- | :--- | :--- |
| `ok` | `boolean` | `true` только для HTTP-статуса 2xx (и успешного сетевого обмена). |
| `status` | `number` | HTTP-код ответа (или `0` при сетевой ошибке/блокировке). |
| `headers` | `table` | Заголовки ответа. |
| `body` | `string` | Тело ответа (пустая строка при ошибке). |
| `error` | `string \| nil` | Текст ошибки: таймаут, DNS, TLS, SSRF-блокировка, превышение лимита тела и т.д. |

### Ограничения и безопасность

- Разрешены только `http://` и `https://` URL. Редиректы отключены (`redirect = false`).
- **SSRF-защита** (по умолчанию включена): блокируются `localhost`, `*.local`, `*.internal`, приватные IPv4/IPv6-диапазоны, IPv4-mapped IPv6, альтернативные формы IP-литералов, URL с `userinfo` (`http://user@host`), а также имена, резолвящиеся в приватные адреса. Отключение возможно только оператором через `LUA_HTTP_BLOCK_PRIVATE=0`, скрипт на это не влияет.
- **TLS:** по умолчанию проверяются цепочка сертификата и hostname. Свой CA-бандл задаёт оператор через `LUA_HTTP_CAFILE` (объединённый PEM с публичными и приватными корнями). `LUA_HTTP_TLS_VERIFY=0` — только явный dev/test opt-out процесса, из скрипта недоступен.
- **Таймауты:** `timeout` по умолчанию 15 с, максимум 30 с; дополнительно ограничивается оставшимся дедлайном задачи.
- **Размер ответа:** по умолчанию не больше 10 МиБ (`LUA_MAX_HTTP_BODY_BYTES`); `max_bytes` может только уменьшить этот лимит. При превышении возвращается `ok = false` с ошибкой.
- Прокси не поддерживается.

### Вспомогательные методы

- **`http.urlencode(value)`** — кодирует строку или таблицу `key=value` в `application/x-www-form-urlencoded` (ключи таблицы сортируются для детерминированности).
  ```lua
  local form = http.urlencode({ username = "admin", password = "p@ss" })
  -- "password=p%40ss&username=admin"
  ```
- **`http.urldecode(str)`** — декодирует percent-encoding (`+` → пробел).
- **`http.parse_form(body)`** — разбирает `a=1&b=2` в таблицу.

> [!NOTE]
> В **test-run** (песочница редактора) `http` заглушен: любой вызов возвращает `{ ok = false, status = 0, body = "", error = "sandboxed: external http disabled" }` и пишет предупреждение в лог. Реальные запросы выполняются только в рабочем LuaWorker.

---

## 2. JSON (`json`)

Библиотека `cjson`: **`json.encode(value)`** и **`json.decode(text)`**.

```lua
local payload = json.encode({ status = "active", count = 5 })
local ok, data = pcall(json.decode, resp.body)
if ok and type(data) == "table" then
  log.info("status", data.status)
end
```

- `json.decode` бросает ошибку на невалидном JSON — оборачивайте в `pcall`, если тело пришло из внешнего источника.
- JSON `null` в `ctx` перед передачей в Lua преобразуется в `nil` (ключи со значением `null` исчезают из таблиц), поэтому работают привычные `value or default`.

---

## 3. Криптография (`crypto`)

Реализация поверх OpenSSL (`luaossl`); hex/base64 — на Lua. Все хеши и HMAC возвращают **hex-строку в нижнем регистре**.

| Функция | Описание |
| :--- | :--- |
| `crypto.md5(s)` | MD5-hex (только для совместимости с легаси-протоколами, не для паролей). |
| `crypto.sha1(s)` | SHA-1-hex. |
| `crypto.sha256(s)` | SHA-256-hex (64 символа). |
| `crypto.sha512(s)` | SHA-512-hex (128 символов). |
| `crypto.hmac_sha256(key, data)` | HMAC-SHA256 hex. |
| `crypto.hmac_sha512(key, data)` | HMAC-SHA512 hex. |
| `crypto.base64_encode(data)` | Кодирование в стандартный Base64. |
| `crypto.base64_decode(b64)` | Декодирование Base64 (не-base64 символы игнорируются). |
| `crypto.url_encode(value)` | Percent-encoding строки или таблицы (как `http.urlencode`). |
| `crypto.url_decode(str)` | Декодирование percent-encoding. |
| `crypto.hex(binary)` | Байты → hex-строка. |

Пример проверки подписи CryptoPay (CryptoBot):

```lua
local secret_key = crypto.sha256(token)
local calculated = crypto.hmac_sha256(secret_key, raw_body)
if string.lower(calculated) ~= string.lower(received_signature) then
  error("invalid webhook signature")
end
```

> [!NOTE]
> В `callback` платёжного скрипта `ctx.request.body` уже разобран в таблицу, а не является сырой строкой. Если провайдер подписывает именно сырое тело запроса, проверяйте платёж через server-to-server API (как в ЮKassa/Platega) — сырой body в контракт не входит.

---

## 4. Кэш (`cache`)

Распределённый key-value кэш в Valkey. Ключи автоматически получают общий префикс `LUA_CACHE_PREFIX` (по умолчанию `luacache:`), поэтому добавляйте собственный namespace (`"marzban:token:" .. domain`).

| Функция | Описание |
| :--- | :--- |
| `cache.get(key)` | Вернуть строку или `nil`. |
| `cache.set(key, value, ttl?)` | Сохранить строку (значение приводится к строке); `ttl` в секундах, опционально. |
| `cache.del(key)` | Удалить ключ. |
| `cache.incr(key)` | Атомарно увеличить целочисленный счётчик на 1 и вернуть новое значение. |

```lua
local token = cache.get("admin_token:" .. domain)
if not token then
  token = fetch_token()
  cache.set("admin_token:" .. domain, token, 1800)
end
```

Соединение с Valkey открывается лениво по первому обращению и закрывается после завершения задачи. Таймаут операций — `LUA_CACHE_TIMEOUT_SEC` (по умолчанию 2 с), дополнительно ограничен дедлайном задачи. При недоступности Valkey операции выбрасывают ошибку.

---

## 5. Внутренние вызовы ядра (`billing`)

### `billing.import_keys(service_or_slug, keys)`

Импортирует массив цифровых ключей в услугу (по числовому `id` или `slug`). Пустые/нестроковые элементы пропускаются; пустой список — ошибка.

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

Возврат: `{ ok = true, imported = N, duplicates = M, available_total = K }` или `{ ok = false, error = "..." }`. Использует сервисный токен `LUA_SERVICE_TOKEN` / `LUA_SERVICE_TOKEN_FILE` и внутренний endpoint billing.

### `billing.send_email(opts)`

Отправляет письмо через настроенный в ядре почтовый транспорт с рендерингом Jinja2-шаблона.

| Поле `opts` | Обязательность | Описание |
| :--- | :---: | :--- |
| `to` | Да | Email получателя. |
| `template` | Да | Slug или ID шаблона из админки. |
| `context` | Нет | Таблица переменных для Jinja2-контекста. |
| `from_email` | Нет | Переопределить адрес отправителя. |
| `from_name` | Нет | Переопределить имя отправителя. |

Возврат: `{ ok = true }` или `{ ok = false, error = "..." }`.

```lua
billing.send_email({
  to = "buyer@example.com",
  template = "vpn_welcome_instructions",
  context = { username = "user_42", subscription_url = "https://..." }
})
```

В test-run оба метода заглушены: `import_keys` возвращает успешные счётчики, `send_email` — `{ ok = true }`, а вызовы пишутся в лог.

---

## 6. Логирование (`log`)

Записи собираются воркером в массив `logs` (поля `ts`, `level`, `msg`), возвращаются в результате `run_script` как при успехе, так и при ошибке/таймауте, сохраняются в Valkey `lua:log:{cid}` (TTL `LUA_LOG_TTL`, по умолчанию 3600 с) и архивируются в `task_archive.logs`.

```lua
log("Скрипт запущен для действия: " .. tostring(ctx.action)) -- = log.info
log.info("Авторизация успешна")
log.warn("Повторный запрос после таймаута")
log.error("Ошибка создания пользователя: " .. tostring(err))
```

Аргументы склеиваются через пробел, как `print`. **Никогда** не логируйте секреты, токены, `Authorization`, подписи и полные тела платёжных вебхуков.

---

## 7. Отладка и диагностика

- `lint` проверяет синтаксис и наличие `handle(ctx)` без выполнения.
- `test-run` исполняет код с переданным `ctx` и заглушенным `http`.
- Логи по `cid`: `GET /api/v1/admin/lua/executions/{cid}/logs`.
- При ошибке/таймауте/превышении памяти сохраняется диагностический дамп формата A (`PRIVATE_DATA_DIR/lua_diagnostics`): стек, пик памяти, инструкции, длительность, логи и `ctx` с замаскированными секретами (`secret`, `password`, `token`, `authorization`, `cookie`, `api_key`, `signature` и т.п.).
