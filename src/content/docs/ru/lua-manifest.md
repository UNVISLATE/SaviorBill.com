---
title: 'Спецификация manifest.json для Lua-скриптов'
description: 'Каноническая спецификация манифеста Lua-интеграции SaviorBill: метаданные, типизированные формы settings_form и client_order_form, Server-Driven UI (view_layout), кастомные действия и правила упаковки.'
section: 'lua'
order: 10
---

## Назначение manifest.json

Каждый Lua-скрипт в SaviorBill (модуль выдачи услуги, эквайринг, OAuth-провайдер, триггер или почтовый транспорт) сопровождается декларативным манифестом `manifest.json`.

Манифест решает ключевые задачи:

1. **Регистрация модуля:** уникальный слаг (`slug`), название, описание, автор, версия и список действий (`actions`) для каталога и Hub.
2. **Админ-интерфейс (`settings_form`):** упорядоченный массив полей настроек. Панель администратора автоматически строит из него формы с валидацией — текст, пароли, числа, переключатели, селекты, зависимости от других полей.
3. **Клиентская форма заказа (`client_order_form`):** поля, которые покупатель заполняет при оформлении заказа в витрине. Ядро биллинга авторитетно валидирует ввод и передаёт значения в Lua в `ctx.order.form`.
4. **Server-Driven UI (`layout` и `view_layout`):** декларативная разметка экранов оформления/просмотра услуги (QR-коды, поля копирования, бейджи, инструкции) без пересборки фронтенда.
5. **Кастомные действия услуги (`custom_actions`):** кнопки управления выданной услугой с проверками статуса и step-up подтверждением.
6. **Заготовки и медиа (`prefill`, `media_download`):** метаданные для быстрого создания сущностей и фоновое безопасное скачивание внешних ресурсов через mediaworker.

---

## Runtime-схема и метаданные Hub

Важно различать два уровня:

- **Runtime-схема (`ScriptManifest`)** — то, что валидирует ядро при разборе `manifest.json`. Обязательны `name` и `slug`; `version` по умолчанию `"1.0"`; остальные поля опциональны. Схема разрешает дополнительные ключи (`extra="allow"`).
- **Каталог/Hub** — дополнительно использует поля `id`, `category`, `status`, `verified`, `banner`, `actions`, `tags` и т.п. Они не ломают runtime-валидацию, но нужны для отображения и фильтрации в каталоге.

Для публикации модуля в Hub рекомендуется заполнить как минимум `slug`, `name`, `version`, `actions`, `category`, `description`, `author`, а для боевых модулей — `settings_form` и `view_layout`.

---

## Канонический пример

```json
{
  "slug": "marzban-vless",
  "id": "marzban-vless",
  "name": "Marzban VLESS VPN Delivery",
  "category": "VPN & Proxies",
  "author": "Andrey UNVI",
  "version": "1.0.0",
  "status": "stable",
  "description": "Автоматическая выдача и продление VLESS-подписок через REST API панели Marzban.",
  "actions": ["create", "renew", "freeze", "unfreeze", "stop", "delete"],
  "settings_form": [
    {
      "id": "marzban_domain",
      "type": "text",
      "label": "Домен панели Marzban",
      "placeholder": "panel.example.com",
      "required": true,
      "description": "Домен панели без протокола https://"
    },
    {
      "id": "marzban_user",
      "type": "text",
      "label": "Логин администратора",
      "placeholder": "admin",
      "required": true
    },
    {
      "id": "marzban_pass",
      "type": "password",
      "label": "Пароль администратора",
      "required": true
    },
    {
      "id": "data_limit_gb",
      "type": "number",
      "label": "Лимит трафика (ГБ)",
      "default": 0,
      "min": 0,
      "description": "0 — безлимитный трафик"
    },
    {
      "id": "reset_strategy",
      "type": "select",
      "label": "Стратегия сброса трафика",
      "default": "no_reset",
      "options": [
        { "value": "no_reset", "label": "Без сброса" },
        { "value": "month", "label": "Ежемесячно" },
        { "value": "year", "label": "Ежегодно" }
      ]
    }
  ],
  "client_order_form": [
    {
      "id": "device_type",
      "type": "select",
      "label": "Тип устройства",
      "default": "phone",
      "required": true,
      "options": [
        { "value": "phone", "label": "Телефон" },
        { "value": "router", "label": "Роутер" }
      ]
    },
    {
      "id": "router_model",
      "type": "text",
      "label": "Модель роутера",
      "required": true,
      "depends_on": { "field": "device_type", "equals": "router" }
    }
  ],
  "custom_actions": [
    {
      "key": "custom.reset_traffic",
      "label": "Сбросить трафик",
      "variant": "default",
      "allowed_statuses": ["active"],
      "confirm_text": "Сбросить использованный трафик?",
      "verify": "none"
    }
  ],
  "view_trigger_label": "Инструкция и QR-код",
  "view_layout": {
    "type": "card",
    "variant": "elevated",
    "header": "Подключение VLESS (Xray / Reality)",
    "children": [
      {
        "type": "row",
        "align": "center",
        "justify": "between",
        "children": [
          { "type": "text", "variant": "caption", "content": "VLESS • Reality • TCP Vision" },
          { "type": "badge", "variant": "success", "content": "Активен" }
        ]
      },
      {
        "type": "column",
        "gap": 16,
        "align": "center",
        "children": [
          {
            "type": "qr",
            "value": "{{public.subscription_url}}",
            "size": 180,
            "plateRadius": 18,
            "qrStyle": "liquid",
            "logo": "UNVIDark"
          },
          {
            "type": "copy_field",
            "label": "Ссылка на подписку",
            "value": "{{public.subscription_url}}"
          }
        ]
      }
    ]
  }
}
```

---

## Корневые поля манифеста

| Поле | Тип | По умолчанию | Назначение |
| :--- | :--- | :---: | :--- |
| `version` | `string` | `"1.0"` | Версия формата манифеста. |
| `name` | `string` | **обязательно** | Название интеграции (1–128 символов). |
| `slug` | `string` | **обязательно** | Уникальный системный идентификатор (`^[a-z0-9_-]+$`, до 64 символов). |
| `description` | `string` | `null` | Описание модуля (до 2048 символов). |
| `author` | `string` | `null` | Автор или студия (до 128 символов). |
| `prefill` | `PrefillConfig` | `null` | Заготовки метаданных для быстрого создания услуги/провайдера. |
| `media_download` | `array<MediaDownloadItem>` | `[]` | Внешние медиа для фонового безопасного скачивания через mediaworker. |
| `settings_form` | `array<FieldDefinition>` | `[]` | Поля формы настроек провайдера/шаблона в Admin UI. |
| `client_order_form` | `array<FieldDefinition>` | `[]` | Поля формы заказа покупателя в витрине. |
| `layout` | `SchemaNode` | `null` | Server-Driven UI макет для формы заказа/витрины. |
| `view_layout` | `SchemaNode` | `null` | Server-Driven UI карточка выданной услуги в кабинете покупателя. |
| `view_trigger_label` | `string` | `null` | Текст кнопки открытия модального просмотра услуги (до 128 символов). |
| `hide_key` | `boolean` | `null` | Скрывает стандартный блок технического ключа в карточке услуги, если используется только `view_layout`. |
| `custom_actions` | `array<CustomActionDef>` | `[]` | Декларативные кастомные действия услуги (`custom.<action>`). |
| `id`, `category`, `status`, `verified`, `banner`, `actions`, `tags` | разные | — | Метаданные каталога/Hub (проходят через `extra="allow"`). `actions` объявляет поддерживаемые действия для выбора в админке. |

---

## Вспомогательные структуры

### `PrefillConfig` (`prefill`)

| Поле | Тип | Ограничения | Назначение |
| :--- | :--- | :--- | :--- |
| `name` | `string` | до 256 | Рекомендуемое название услуги/провайдера. |
| `icon_url` | `string` | до 1024 | URL иконки для загрузки. |
| `description` | `string` | до 4096 | Шаблонное описание. |
| `scopes` | `array<string>` | — | Необходимые скоупы прав. |

### `MediaDownloadItem` (`media_download`)

| Поле | Тип | Обязательность | Назначение |
| :--- | :--- | :---: | :--- |
| `url` | `string` | **Да** | URL внешнего медиа-ресурса (до 2048). |
| `filename` | `string` | **Да** | Имя сохраняемого файла (до 256). |
| `expected_mime` | `string` | Нет | Ожидаемый MIME-тип, например `image/svg+xml` (до 64). |

---

## Спецификация поля `FieldDefinition`

Поля в `settings_form` и `client_order_form` описываются массивом объектов — порядок элементов сохраняется в интерфейсе.

| Свойство | Тип | По умолчанию | Описание |
| :--- | :--- | :---: | :--- |
| `id` | `string` | **обязательно** | Ключ поля (`^[a-zA-Z0-9_.-]+$`, 1–64). Попадает в `ctx.order.form.<id>` или `settings[id]`. |
| `type` | `FieldType` | `"text"` | Тип контрола (см. таблицу ниже). |
| `label` | `string` | **обязательно** | Заголовок поля (1–256). |
| `placeholder` | `string` | `null` | Подсказка внутри поля (до 256). |
| `description` | `string` | `null` | Пояснение под полем (до 1024). |
| `required` | `boolean` | `false` | Обязательность заполнения. |
| `default` | `any` | `null` | Значение по умолчанию. |
| `min` / `max` | `number` | `null` | Мин/макс для `number` и `range`; `min <= max`. |
| `step` | `number` | `null` | Шаг (`> 0`); для `number`/`range` проверяется кратность относительно `min`. |
| `regex` | `string` | `null` | Регулярное выражение для строковых полей (до 512). |
| `regex_error` | `string` | `null` | Текст ошибки при несовпадении с `regex` (до 256). |
| `min_length` | `integer` | `null` | Минимальная длина строки (`>= 0`). |
| `max_length` | `integer` | `null` | Максимальная длина строки (`>= 1`). |
| `options` | `array<FieldOption>` | `null` | Варианты выбора для `select`; **обязательны** при `type: "select"`. |
| `depends_on` | `FieldCondition` | `null` | Условие видимости поля. |

### `FieldOption` (`options`)

| Поле | Тип | Обязательность | Описание |
| :--- | :--- | :---: | :--- |
| `value` | `string` | **Да** | Уникальное значение опции (1–128). |
| `label` | `string` | **Да** | Отображаемый текст (1–256). |
| `price_delta` | `decimal` | Нет (0) | Дельта стоимости для опции. |

### Поддерживаемые типы `FieldType`

| Тип | Контрол | Особенности |
| :--- | :--- | :--- |
| `text` | Однострочный ввод | Строка; поддерживает `min_length`, `max_length`, `regex`. |
| `password` | Маскированный ввод | Секрет шифруется при хранении в SaviorBill. |
| `number` | Числовой ввод | `min`, `max`, `step`; в `client_order_form` валидируется как Decimal. |
| `range` | Слайдер | Числовой диапазон; в витрине может отображаться как числовое поле с шагом. |
| `select` | Выпадающий список | Обязателен непустой `options`. |
| `toggle` | Переключатель | Булево значение (`true`/`false`). |
| `checkbox` | Чекбокс | Булево значение; в форме заказа витрины рендерится переключателем. |
| `datetime` | Дата и время | Строка ISO 8601 (не короче 10 символов). |
| `textarea` | Многострочный текст | SSH-ключи, конфиги, сертификаты; поддерживает `min_length`/`max_length`/`regex`. |

### Реактивные условия `depends_on` (`FieldCondition`)

| Поле | Тип | Описание |
| :--- | :--- | :--- |
| `field` | `string` | `id` родительского поля (1–128). |
| `equals` | `any` | Значение должно строго совпадать (bool/строка `"true"`/`"false"` нормализуются). |
| `not_equals` | `any` | Значение не должно совпадать. |
| `in` | `array<any>` | Значение должно входить в список (внутренний алиас `in_values`). |
| `not_in` | `array<any>` | Значение не должно входить в список (алиас `not_in_values`). |

```json
{
  "id": "vat_code",
  "type": "select",
  "label": "Ставка НДС",
  "default": "1",
  "options": [
    { "value": "1", "label": "Без НДС" },
    { "value": "4", "label": "НДС 20%" }
  ],
  "depends_on": { "field": "send_receipt", "equals": true }
}
```

Правила серверной валидации `client_order_form` (`src/services/manifest.py`):

- неактивные поля (не прошедшие `depends_on`) пропускаются и не требуются;
- пустое обязательное поле → ошибка `400 form_validation_failed` с указанием `field`;
- пустое необязательное поле с `default` → подставляется `default`;
- `text`/`password`/`textarea` обрезаются по краям, проверяются `min_length`, `max_length`, `regex`;
- `number`/`range` парсятся как Decimal, проверяются `min`, `max`, кратность `step` от `min`;
- `select` принимает только значения из `options`;
- `toggle` понимает `true/false`, `"true"/"false"`, `"1"/"0"`, `"yes"/"no"`, `"on"/"off"`;
- `datetime` проверяется на ISO-строку (длина ≥ 10).

---

## Кастомные действия (`custom_actions`)

Каждый элемент — `CustomActionDef`:

| Поле | Тип | По умолчанию | Описание |
| :--- | :--- | :---: | :--- |
| `key` | `string` | **обязательно** | Идентификатор вида `custom.<action>`, шаблон `^custom\.[a-z][a-z0-9_]{1,31}$`, длина 8–38. |
| `label` | `string` | **обязательно** | Название кнопки/пункта меню (до 128). |
| `variant` | `string` | `"default"` | Стиль: `default`, `primary` или `danger`. |
| `allowed_statuses` | `array<string>` | `["active"]` | Статусы услуги, в которых действие доступно. |
| `confirm_text` | `string` | `null` | Текст подтверждения перед выполнением (до 512). |
| `verify` | `string` | `"none"` | Step-up проверка: `none`, `2fa`, `email`, `2fa_or_email`. |

- Дубликаты `key` отклоняются при сохранении настроек услуги.
- Покупатель запускает действие через `POST /api/v1/user/services/{id}/action` с `action: "custom.<action>"` (ответ `202 Accepted` + `Operation`).
- Для `verify: "email"` / `"2fa_or_email"` доступен запрос кода: `POST /api/v1/user/services/{id}/action/challenge`.
- В Lua-скрипт приходит `ctx.action = "custom.<action>"`; в SDUI-разметке кнопку можно отрисовать узлом `action_button` с `action_key`.

---

## Доступ к настройкам в Lua

Действует двухуровневая модель:

1. **Настройки шаблона (`ctx.lua.settings`)** — общие для всех услуг/провайдеров, использующих скрипт (например, учётные данные панели Marzban или ключи эквайринга в `ctx.payment.provider_data.secrets`).
2. **Настройки конкретной услуги (`ctx.service.settings`)** — параметры позиции каталога; имеют приоритет над настройками шаблона для одинаковых ключей.

```lua
local function get_settings(ctx)
  local out = {}
  for k, v in pairs((ctx.lua or {}).settings or {}) do out[k] = v end
  for k, v in pairs((ctx.service or {}).settings or {}) do out[k] = v end
  return out
end
```

Значения `client_order_form` приходят в `ctx.order.form.<id>`:

```lua
function M.handle(ctx)
  if ctx.action == "create" then
    local device = ctx.order.form.device_type or "phone"
    local model = ctx.order.form.router_model
    -- ...
  end
end
```

> [!IMPORTANT]
> Обязательные настройки проверяйте явно (`assert`/`error`), не скрывайте их через `or default`: отсутствие обязательного ключа должно приводить к ошибке, а не к тихой работе с неверной конфигурацией.

---

## Server-Driven UI: `view_layout` и `layout`

- **`layout`** — макет формы заказа/витрины (если `client_order_form` недостаточно).
- **`view_layout`** — карточка выданной услуги в личном кабинете покупателя; открывается по кнопке `view_trigger_label`.
- **Интерполяция** — строки вида `{{public.subscription_url}}` подставляются из `public`-данных услуги. Также доступны `public_data`, `order_config`, `key`, `instruction_md`, `id`, `status`, `expires_at`, `service.*`, `order.*`.
- **`hide_key: true`** — скрывает стандартный блок технического ключа, если всё отображение реализовано через `view_layout`.
- **`props`** — для совместимости свойства компонентов (`value`, `label`, `size`, `logo`, `plateRadius`, `qrStyle`) можно задавать как напрямую в узле, так и внутри `props`; клиент объединяет оба варианта (прямые поля имеют приоритет).
- Полный перечень компонентов и параметров — в [Компоненты Server-Driven UI (sbuiSDK)](/docs/sbuisdk-components).

```json
{
  "view_trigger_label": "Доступ к подписке",
  "hide_key": true,
  "view_layout": {
    "type": "card",
    "variant": "elevated",
    "header": "Подключение VLESS",
    "children": [
      {
        "type": "qr",
        "value": "{{public.subscription_url}}",
        "size": 160,
        "qrStyle": "liquid",
        "logo": "UNVIDark"
      },
      {
        "type": "copy_field",
        "label": "Ссылка на подписку",
        "value": "{{public.subscription_url}}"
      }
    ]
  }
}
```

---

## Правила упаковки интеграции

Для публикации в Hub или импорта архивом в панель управления файлы упаковываются в `.zip`-архив:

```text
marzban-vless.zip
├── manifest.json      # Обязательный манифест
├── service.lua        # Исполняемый Lua-модуль (или payment.lua / auth.lua / ...)
└── README.md          # Описание интеграции
```

- Файлы должны лежать **в корне архива**, без вложенной папки верхнего уровня.
- Имя Lua-файла может быть любым, если скрипт зарегистрирован в SaviorBill; в Hub-архиве используйте понятное имя (`service.lua`, `payment.lua`, `auth.lua`).
- Lua-модуль обязан возвращать таблицу с функцией `handle(ctx)` (см. [Контракты Lua-скриптов](/docs/lua-contracts)).
- `manifest.json` должен быть валидным JSON без комментариев и висячих запятых.
- Для проекта в Hub можно добавить баннер и метаданные (`banner`, `verified`, `category`, `actions`).

Пример упакованного модуля из каталога Hub:

<div data-hub-card="marzban-vless-beta" data-lang="ru"></div>
