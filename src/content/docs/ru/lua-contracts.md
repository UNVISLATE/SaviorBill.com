---
title: 'Контракты Lua-скриптов (A–Z)'
description: 'Актуальные контракты SaviorBill для Lua-скриптов: услуги, платежи, OAuth/OIDC, триггеры, почтовый транспорт и источники курсов валют. Входной ctx, действия, возвращаемые поля и правила идемпотентности.'
section: 'lua'
order: 20
---

## Общие правила исполнения

Все интеграции SaviorBill исполняются в изолированном воркере **LuaWorker** (Lua 5.4). Скрипт — это Lua-модуль, возвращающий таблицу с функцией `handle(ctx)`:

```lua
local M = {}

function M.handle(ctx)
  -- обработка ctx.action
  return { public = {}, private = {} }
end

return M
```

- `ctx` — таблица данных задачи, подготовленная ядром (JSON-совместимая). Скрипт не имеет прямого доступа к PostgreSQL.
- Возвращаемый результат — таблица `{ public = {...}, private = {...} }`:
  - **`public`** — публичные данные, которые видит покупатель (ссылки, ключи, URL подписки, SDUI-разметка и т.п.);
  - **`private`** — внутренние данные ядра; не показывайте их покупателю и не храните в них секреты «как в сейфе».
- Для сервисных скриптов дополнительно поддерживаются поля верхнего уровня `state`, `expires_at`, `poll`; для платёжных — `ok`, `error`, `retryable`. Фактический набор полей, который возвращает runtime (`luaworker/src/handlers.lua::run_script`): `ok`, `public`, `private`, `status`, `state`, `poll`, `error`, `retryable`, `expires_at`, `next_run`, `logs`.
- `run_script` всегда возвращает **логи** (`log(...)`), даже при ошибке/таймауте. Не логируйте секреты, токены, подписи и полные платёжные payload'ы.
- У задачи есть общий дедлайн (`LUA_CALL_TIMEOUT` / `lua.call_timeout_sec`), проверяемый в инструкциях, HTTP и `cache.*`. Мягкий порог памяти — `LUA_MEMORY_WARN_MB` (по умолчанию 64 МБ). При превышении или ошибке сохраняется диагностический дамп формата A (traceback/стек, пик памяти, инструкции, длительность, логи, `ctx` с замаскированными секретами); срок хранения — `lua.diagnostics_retention_days`.
- Окружение (`_ENV`) и модуль создаются заново на каждый запуск; глобальные переменные между задачами не сохраняются. Чанк кэшируется по SHA-256 в пределах процесса воркера.
- **Fail-closed:** пропавший или повреждённый файл скрипта — это ошибка исполнения. Нельзя тихо переключаться на другую версию/скрипт или возвращать пустой результат.
- **Идемпотентность:** `ctx.idempotency_key` стабилен при retry/reclaim. Скрипт обязан не создавать повторный внешний ресурс/платёж/возврат при том же ключе.

---

## 1. Скрипт услуги (`kind = "service"`)

Управляет жизненным циклом выданной услуги: VPN-подписки, VPS, лицензии, игрового сервера и т.д.

### Поддерживаемые действия (`ctx.action`)

| Действие | Когда вызывается |
| :--- | :--- |
| `create` | Первичная выдача после оплаты заказа или ручного гранта. |
| `renew` | Продление услуги (платёж, списание с баланса, автопродление). |
| `reconfigure` | Изменение конфигурации без смены тарифа (`old_config`/`new_config`). |
| `upgrade` | Мгновенное повышение тарифа/конфигурации с доплатой. |
| `freeze` | Заморозка (временно отключить доступ). |
| `unfreeze` | Разморозка после оплаты/восстановления. |
| `start` | Запуск остановленной услуги (если поддерживается). |
| `stop` | Остановка услуги без удаления. |
| `delete` | Удаление услуги и освобождение внешних ресурсов. |
| `poll` | Периодический опрос асинхронной выдачи (`state = "provisioning"`). |
| `custom.<key>` | Кастомное действие из `custom_actions` манифеста/настроек услуги. |

Действия, которые реально поддерживает скрипт, объявляются в его списке `actions` (манифест/запись Lua-скрипта). `create` обязателен для сервисного скрипта.

### Контекст `ctx`

| Поле | Тип | Описание |
| :--- | :--- | :--- |
| `action` | `string` | Текущее действие жизненного цикла. |
| `idempotency_key` | `string` | Для `create`: `usvc:<id>:create`. Для операций: `usvc:<id>:<action>:op:<operation_id>`. Стабилен при повторах и reclaim. |
| `lua` | `table` | `{ id, slug, name, kind, actions, settings }` — метаданные шаблона и его `settings`. |
| `user` | `table` | `{ id, login, email, is_active, is_verified, role, role_id, balance, bonus_balance, created_at, last_login, service, payment }`. `service` — конкретная услуга пользователя: `{ id, service_id, payment_id, status, price, discount, duration, actions, expires_at, public_data, private_data, product_key, product_kind, params }`. `payment` — id платежа или `nil`. Денежные значения приходят строками. |
| `service` | `table` | Эталон из каталога: `{ id, slug, name, description, catalog_id, price, currency, price_type, pricing_config, delivery, lua_script_id, duration, actions, params, settings, is_active }`. `settings` — **эффективные** настройки (после слияния с тарифом/компонентами); `actions` — из Lua-скрипта. |
| `order` | `table` | `{ amount, currency, tier, group, components, form, old_config?, new_config? }`. `tier`/`group` — объекты (например, `tier = { code, title, duration_seconds }`), `components` — нормализованные значения конструктора, `form` — значения `client_order_form`. |
| `payment` | `table \| nil` | Снимок связанного платежа (см. поля `ctx.payment` в разделе платежей), если действие инициировано платежом. |

> [!NOTE]
> `ctx.service.settings` имеет приоритет над `ctx.lua.settings`. Наследование из шаблона допустимо только для явно необязательных ключей; отсутствие обязательного ключа должно приводить к ошибке, а не подменяться случайным `or default`.

### Возвращаемый результат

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
  expires_at = 1772592000,   -- Unix timestamp (сек), опционально
  -- для асинхронной выдачи (state = "provisioning"):
  poll = { action = "poll", interval_sec = 15, max_attempts = 20, backoff = "exponential" }
}
```

- `public` и `private` объединяются с ранее сохранёнными `public_data` / `private_data` (возвращайте только новые/изменённые ключи, но следите, чтобы ключи вроде `username` не терялись, если вы рассчитываете на их наличие в `ctx.user.service.private_data`).
- `state`:
  - `active` — услуга активна;
  - `frozen` — заморожена;
  - `stopped` — остановлена/удалена;
  - `cancelled` — отменена;
  - `provisioning` — асинхронная выдача ещё идёт; вместе с ним можно вернуть `poll = { action?, interval_sec?, max_attempts?, backoff? }`. Планировщик периодически вызывает указанное действие (по умолчанию `poll`); `interval_sec` ограничивается 5–300, `max_attempts` — 1–60, `backoff` — `fixed` или `exponential`. Когда выдача завершена, верните итоговый `state` (`active`/`stopped`).
- Если `state` не указан, ядро выставит: `stop`/`delete` → `stopped`, `freeze` → `frozen`, `start`/`unfreeze`/`poll` → `active`.
- `expires_at` — Unix-время истечения в секундах; ядро перепланирует `svc_expire`/`svc_auto_renew`.
- `ok = false` + `error` в результате приводит к ошибке применения (для сервисных действий); внешние ошибки обычно поднимаются через `error("...")`.

> [!TIP]
> Для идемпотентности `create` можно кэшировать результат по `ctx.idempotency_key` в `cache` или проверять существование внешнего ресурса по стабильному имени, вычисленному из `ctx.user.id`/`ctx.user.service.id`.

---

## 2. Платёжный шлюз (`kind = "payment"`)

Один action-driven скрипт обслуживает весь платёжный поток: создание счёта, вебхук, перепроверку и возврат.

### Жизненный цикл и особенности

1. `POST /api/v1/user/purchases/create` (и сервисные покупки) создаёт `pending`-платёж и операцию `payment.create`; HTTP отвечает `201 Created` + `operation_id`, а `pay_url` появляется в `GET /api/v1/user/purchases/{id}` и по SSE `payment.updated`. Lua `create` исполняется worker'ом вне DB-транзакции.
2. Вебхук принимается на `GET|POST /api/v1/callback/payment/{slug}`. Lua `callback` исполняется **до** открытия DB-транзакции; `ctx.payment` и `ctx.user` — заглушки (`id = 0`), реальный платёж определяется по ответу скрипта (`private.payment_id` или `private.external_id`).
3. `check` запускается планировщиком (плановый recheck pending-платежей) или вручную админом; выполняется вне DB-транзакции. Ручной recheck/refund возвращают `202 Accepted` + `Operation`.
4. `refund` выполняется worker'ом вне DB-транзакции.

### Поддерживаемые действия

| Действие | Обязательное | Назначение |
| :--- | :---: | :--- |
| `create` | Да | Создать счёт/инвойс у провайдера и вернуть ссылку на оплату. |
| `callback` | Да | Проверить входящий вебхук/возврат и вернуть статус платежа. |
| `check` | Нет | Перепроверить статус платежа через API провайдера. |
| `refund` | Нет | Вернуть средства через API провайдера. |

### Контекст `ctx`

| Поле | Описание |
| :--- | :--- |
| `action` | `create`, `callback`, `check` или `refund`. |
| `idempotency_key` | `pay:<id>:<action>` — стабилен для retry/reclaim операций `create`/`check`/`refund`. Для `callback` `payment.id = 0` (заглушка), поэтому идемпотентность вебхука обеспечивайте сами. |
| `lua` | `{ id, slug, name, kind, actions, settings }`. |
| `user` | `{ id, login, email, is_active, is_verified, role, role_id, balance, bonus_balance, created_at, last_login, service = nil, payment = nil }`. Для `callback` — заглушка (`id = 0`, `login = ""`). |
| `payment` | `{ id, account_id, provider, amount, currency, base_amount, base_currency, fx_rate, status, target, user_svc_id, external_id, return_url, public_data, private_data, created_at, paid_at, provider_data }`. |
| `payment.provider_data` | `{ slug, title, currency, currencies, enabled, secrets, extra }` — секреты провайдера (расшифрованы) в `secrets`, несекретные параметры в `extra`. |
| `request` | Только для `callback`: `{ method, ip, headers, query, body }`. `headers` — в нижнем регистре; `query` — словарь query-параметров; `body` — **уже разобранный словарь** (JSON-объект или form-urlencoded), а не сырая строка. |

**Валюты и суммы (важно):**

- `payment.amount` / `payment.currency` — сумма и валюта **в валюте провайдера**, уже сконвертированные ядром по зафиксированному курсу.
- `payment.base_amount` / `payment.base_currency` — исходная сумма и базовая валюта инстанса; `payment.fx_rate` — зафиксированный курс.
- В `callback` и `check` скрипт должен вернуть фактически подтверждённые провайдером `private.paid_amount` и `private.paid_currency` (в валюте провайдера). Если `paid_amount`/`paid_currency` не вернуть, ядро применит legacy-fallback по сумме/валюте счёта — новые скрипты должны возвращать их всегда.
- Если `paid_currency` не совпадает с валютой платежа, платёж уходит в `review` (`currency_mismatch`). Невалидная/неположительная сумма или недоплата для `service`/`renew`/`upgrade` также переводят платёж в `review`.
- Ядро само конвертирует `paid_amount` обратно в базовую валюту по зафиксированному `fx_rate`.

### Возвращаемые форматы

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

- Каноническое поле ссылки — `public.pay_url` (ядро также понимает `payment_url`/`url` как алиасы и нормализует их в `pay_url`).
- Используйте `ctx.idempotency_key` как ключ идемпотентности провайдера (если он поддерживается) и возвращайте стабильный `external_id` при повторах.
- Прокидывайте `payment.id` в metadata/payload провайдера, чтобы `callback` мог найти платёж.

**`callback` и `check`:**

```lua
return {
  public = {},
  private = {
    ok = true,                    -- false -> HTTP 401 на callback (провайдер повторит)
    paid = true,                  -- оплата подтверждена
    failed = false,               -- отказ/отмена (или cancelled = true)
    paid_amount = "950.00",       -- фактически оплачено в валюте провайдера
    paid_currency = "RUB",        -- должна совпадать с валютой платежа
    payment_id = 8901,            -- внутренний id платежа (если известен)
    external_id = "inv_12345",    -- id платежа у провайдера
    status = "succeeded"
  }
}
```

- `private.ok = false` → callback отвечает `401` (провайдер повторит доставку). Если вы хотите подтвердить получение, но сообщить, что платёж не оплачен, верните `ok = true, paid = false`.
- `private.paid = true` → ядро проводит платёж идемпотентно: для `target=balance` зачисляет на баланс, для `target=service` создаёт операцию `service.create` + outbox, для `renew`/`upgrade` — соответствующие операции.
- `private.failed = true` (или `cancelled = true`) → платёж переводится в `failed`/`cancelled`, резерв промокода освобождается, публикуются события `payment.failed`/`payment.cancelled`.
- Ответ общего callback-endpoint — JSON модели `Payment`; не рассчитывайте на произвольный provider-specific ACK в теле ответа.
- `callback` обязан быть идемпотентным: повторный вебхук с тем же статусом не должен вызывать повторный бизнес-эффект.
- Тело вебхука приходит словарём (`ctx.request.body.object.id` и т.п.). Сырая строка тела недоступна; для проверки подписи/статуса перепроверяйте платёж server-to-server через API провайдера (как в `yookassa_payment.lua` и `platega_payment.lua`).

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

- `ok = true, refunded = true` — возврат подтверждён; `ok = false` или `failed = true` без `refunded` — операция возврата завершится ошибкой/уйдёт в `review` по правилам обработки операций.
- Используйте `ctx.idempotency_key` для идемпотентности возврата у провайдера.

---

## 3. OAuth / OIDC (`kind = "auth"`)

Вход через внешних провайдеров (Google, GitHub, Telegram, Discord, корпоративный OIDC).

### Действия

- `start` — построить URL авторизации провайдера.
- `callback` — обменять `code` на токены/профиль пользователя.

### Контекст `ctx`

| Поле | Описание |
| :--- | :--- |
| `action` | `start` или `callback`. |
| `lua` | `{ id, slug, name, kind, actions, settings }`. |
| `provider` | `{ slug, title, scopes, secrets, extra }` — `secrets` содержит `client_id`, `client_secret`, URL-ы endpoints и т.п.; `scopes` — строка scope. |
| `redirect_uri` | Callback-URL SaviorBill для этого провайдера. |
| `state` | Антифрод-метка: для `start` положите в URL, для `callback` сверяйте (ядро уже проверило state при восстановлении из Valkey). |
| `code` | Код авторизации (только `callback`). |
| `nonce` | Nonce для OIDC (только `start`): если поддерживается, передайте в authorize-запросе. |
| `expected_nonce` | Ожидаемый nonce (только `callback`): сверяйте с claim `nonce` из `id_token`, если используете OIDC. |
| `request` | Опционально: данные входящего callback-запроса (`LuaRequest`). |

### Возвращаемые форматы

- `start`:
  ```lua
  return { public = { authorize_url = "https://accounts.google.com/o/oauth2/v2/auth?..." } }
  ```
- `callback`:
  ```lua
  return {
    private = {
      ok = true,
      sub = "gh_9812401",              -- обязательный стабильный id пользователя
      email = "dev@unvi.xyz",
      email_verified = true,           -- влияет на выдачу роли user/guest
      name = "Andrey UNVI",
      picture = "https://avatars.githubusercontent.com/u/9812401",
      raw = { ... }                    -- сырой профиль провайдера
    }
  }
  ```

Если `ok` не `true` или отсутствует `sub`, ядро отвечает `401` «failed to fetch user profile».

> [!WARNING]
> Не доверяйте `email_verified` из непроверенных источников: неподтверждённый email даёт роль `guest`. При OIDC всегда проверяйте `nonce` (`ctx.expected_nonce`) при наличии `id_token`. Не принимайте `redirect_uri`/адреса из клиентских параметров без проверки.

---

## 4. Триггер (`kind = "trigger"`)

Связывает доменное событие (`user.registered`, `payment.paid`, `payment.failed`, `service.delivered`, `service.auto_renew.failed`, ...) с Lua-действием.

### Контекст `ctx`

```lua
{
  event = "payment.paid",
  config = { webhook_url = "https://...", message = "..." }, -- конфигурация действия триггера из админки
  data = { payment_id = 452, user_id = 104, amount = "150.00", currency = "RUB" },
  lua = { id = 7, slug = "notify", name = "Notifier", kind = "trigger", actions = {}, settings = { ... } }
}
```

- События доставляются через transactional event-outbox (`scheduled_tasks(task_kind="trigger_event")`): retry/backoff/DLQ; внешние вызовы (Lua/SMTP) выполняются вне DB-транзакции.
- Если вебхук не настроен и это допустимо контрактом, скрипт может вернуть успешный no-op. Внешняя ошибка должна подниматься через `error("...")`, чтобы событие ушло в повтор, а не потерялось.
- Возврат: `{ public = {}, private = { ok = true, ... } }`.

---

## 5. Почтовый транспорт (`kind = "email"`)

Позволяет отправлять письма через сторонний HTTP API (smtp.bz, Resend, Brevo и т.п.), когда SMTP недоступен или заблокирован. Выбирается в настройках почты (`mail.driver = "lua"`, `mail.lua_script_id`).

### Контекст `ctx`

```lua
{
  action = "send", -- "send" | "test"
  email = {
    to = "client@example.com",
    subject = "Order #104 activated",
    body = "<h1>...</h1>", -- html или plain text
    is_html = true,
    from_email = "no-reply@example.com",
    from_name = "SaviorBill Shop"
  },
  config = { endpoint = "https://api.smtp.bz/v1/smtp/send" }, -- несекретные параметры (может быть пустым)
  lua = { id, slug, name, kind, actions, settings }
}
```

- Возврат: `{ ok = true }` при успехе или `{ ok = false, error = "текст ошибки" }`; при `ok = false` отправка письма завершится ошибкой.
- Секреты/ключи API нельзя зашивать в код: храните их в настройках скрипта (`ctx.lua.settings`) или в `config`, если они передаются администратором.
- Пример: `examples/lua/email/smtp_bz.lua`.

---

## 6. Источник курсов валют (`kind = "generic"`)

Если готовых источников (ЦБ РФ, Frankfurter, ExchangeRate-API и др.) недостаточно, курсы может отдавать Lua-скрипт. Подключается в **Настройки → Валюта и курсы** как источник типа «Lua-скрипт» с указанием `slug`.

### Контракт

Скрипт вызывается с `ctx = { action = "rates" }` (в текущей реализации ядро передаёт только `action`) и возвращает:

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

- Ключ — ISO-код валюты (регистр приводится к верхнему); **значение — сколько базовой валюты стоит одна единица указанной** (при базовой `RUB`: `USD = "95.5"` означает 1 USD = 95.5 RUB).
- Значения передавайте **строками**: у Lua один числовой тип (double), строки сохраняют точность.
- Базовую валюту к самой себе указывать не нужно; невалидные значения (`<= 0`, не число) отбрасываются; пустой список — ошибка.
- Ошибку сообщайте через `error("...")` — текст попадёт в проверку в админке и в лог.
- Результат кэшируется ядром в Valkey на `billing.fx.cache_ttl_sec` (по умолчанию 900 сек), поэтому свой `cache` внутри скрипта обычно не нужен.

---

## 7. Проверка и отладка

1. **Lint** в редакторе админки или `POST /api/v1/admin/lua/lint` — проверяет синтаксис и наличие `handle(ctx)` без побочных эффектов.
2. **Test-run** — запуск в песочнице с подставленным `ctx`: `http` там заглушен (всегда возвращает `ok=false`), `billing.import_keys`/`send_email` возвращают успешные заглушки. Удобно для проверки логики и формата ответа.
3. **Логи по cid:** `GET /api/v1/admin/lua/executions/{cid}/logs`; логи также сохраняются в `task_archive.logs` и диагностических дампах.
4. **Диагностика** формата A доступна в админке и в `PRIVATE_DATA_DIR/lua_diagnostics`; `ctx` в дампе очищен от секретов.
5. **Готовые примеры:** [`examples/lua/`](https://github.com/UNVISLATE/SaviorBill/tree/master/examples/lua) — `services/marzban_vpn.lua`, `payments/yookassa_payment.lua`, `payments/platega_payment.lua`, `auth/oidc_auth.lua`, `triggers/notify.lua`, `email/smtp_bz.lua`.

> [!IMPORTANT]
> Для изменений контракта обновляйте одновременно документацию, примеры, тесты и Python/Lua-схемы — иначе `lint`/runtime и документация разойдутся.
