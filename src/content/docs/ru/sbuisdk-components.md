---
title: 'Компоненты Server-Driven UI (sbuiSDK)'
description: 'Справочник компонентов Server-Driven UI: layout-примитивы, типографика, QR, поля копирования, markdown, datepicker, формы, кнопки, диалоги, интерполяция и кастомные действия.'
section: 'sbuisdk'
order: 40
---

## Что такое Server-Driven UI в SaviorBill

**Server-Driven UI (sbuiSDK)** позволяет описывать интерфейс витрины и карточки выданной услуги декларативным JSON-манифестом, без сборки и деплоя клиентского фронтенда.

- `manifest.layout` — макет формы заказа/экрана оформления (дополняет `client_order_form`);
- `manifest.view_layout` — карточка выданной услуги в личном кабинете (`SBPersonalAccountClient`); открывается по кнопке `view_trigger_label`;
- клиент компилирует узлы в нативные React-компоненты и автоматически подставляет данные услуги через интерполяцию `{{...}}`.

Публичные ответы каталога отдают клиентскую часть манифеста в поле `service.manifest`. В `public_data` услуги также можно вернуть `view_layout` / `view_trigger_label` / `hide_key` — они имеют приоритет над манифестом каталога (поддерживаются и legacy-алиасы `view_manifest`, `view_form`, `service_view`).

![Интерактивная витрина карточек sbuiSDK](/images/docs/sbuisdk-showcase.png)

---

## Общие свойства узлов

Каждый узел — JSON-объект с полем `"type"`. Дополнительно поддерживаются:

| Свойство | Тип | Описание |
| :--- | :--- | :--- |
| `id` | `string` | Идентификатор узла (для React-ключей и отладки). |
| `className` | `string` | Дополнительный CSS-класс. |
| `style` | `object` | Inline CSS-стили. |
| `depends_on` | `object` | Условие видимости: `{ "field": "id_поля", "equals": ..., "not_equals": ..., "in": [...] }`. Сравнение значений строковое (`String(...)`). Неактивный узел не рендерится. |
| `props` | `object` | Для `qr`/`copy_field`/`key`/`secret` допустим fallback-объект свойств (`value`, `label`, `size`, `logo`, `plateRadius`, `qrStyle`, `secret`); прямые поля узла имеют приоритет. |

---

## 1. Layout-примитивы

### `row` — горизонтальный контейнер

```json
{
  "type": "row",
  "gap": 16,
  "align": "center",
  "justify": "between",
  "wrap": false,
  "children": [ ... ]
}
```

- `gap` — число (px) или CSS-значение;
- `align`: `start | center | end | stretch`;
- `justify`: `start | center | end | between | around`;
- `wrap`: `boolean`.

### `column` — вертикальный стек

```json
{
  "type": "column",
  "gap": 12,
  "align": "stretch",
  "justify": "start",
  "children": [ ... ]
}
```

- `align`: `start | center | end | stretch`; `justify`: `start | center | end | between`.

### `card` — карточка-панель

```json
{
  "type": "card",
  "variant": "elevated",
  "header": "Параметры подписки VLESS",
  "padding": "16px",
  "children": [ ... ]
}
```

- `variant`: `default | elevated | outline | ghost`;
- `header`: заголовок карточки; `padding`: отступ (число px или CSS-значение).

### `grid` — сетка

```json
{
  "type": "grid",
  "columns": "repeat(auto-fit, minmax(240px, 1fr))",
  "gap": 16,
  "children": [ ... ]
}
```

- `columns` — число колонок (`2`) или CSS `grid-template-columns` (по умолчанию 2 колонки);
- `gap` — число px или CSS-значение.

### `divider` и `space`

- `divider`: `{ "type": "divider", "orientation": "horizontal" | "vertical" }`;
- `space`: `{ "type": "space", "size": 24 }` — пустой отступ (число px или CSS-значение).

---

## 2. Типографика и статусы

### `text`

```json
{
  "type": "text",
  "content": "Данные защищены протоколом TLS 1.3",
  "variant": "body",
  "bold": true,
  "color": "#a1a1aa",
  "align": "left"
}
```

- `variant`: `h1 | h2 | h3 | h4 | body | caption | code | muted`;
- `align`: `left | center | right`; `bold`: `boolean`; `color`: CSS-цвет.

### `badge`

```json
{
  "type": "badge",
  "content": "Активен",
  "variant": "success",
  "size": "sm"
}
```

- `variant`: `primary | success | warning | danger | neutral`;
- `size`: `sm | md`.

### `alert`

```json
{
  "type": "alert",
  "title": "Внимание",
  "content": "Срок действия подписки истекает через 2 дня.",
  "variant": "warning"
}
```

- `variant`: `info | warning | error | success`; отображается `content` (если пусто — `title`).

---

## 3. Специализированные виджеты

### `qr` — векторный QR-код

```json
{
  "type": "qr",
  "value": "{{public.subscription_url}}",
  "size": 180,
  "plateRadius": 18,
  "qrStyle": "liquid",
  "logo": "UNVIDark",
  "logoSize": 36,
  "errorCorrection": "M",
  "color": "#ffffff",
  "backgroundColor": "#09090b"
}
```

- `value` — строка/URL или шаблон интерполяции (обязательно);
- `size` — размер, px;
- `qrStyle`: `liquid` (плавные капли), `rounded` (закруглённые модули) или `classic`;
- `logo`: встроенные пресеты `UNVI`, `UNVIDark`, `UNVILight` или URL SVG;
- `logoSize`, `plateRadius`, `errorCorrection` (`L | M | Q | H`), `color`, `backgroundColor`.

### `copy_field` / `key` / `secret` — поле с копированием

```json
{
  "type": "copy_field",
  "label": "Ссылка на подписку",
  "value": "{{public.subscription_url}}",
  "secret": false
}
```

- `value` (или `content`) — копируемое значение/шаблон;
- `label` — подпись над полем;
- `secret: true` — маскирует значение и показывает кнопку «показать/скрыть»;
- алиасы: `key` (как `copy_field`) и `secret` (как `copy_field` с `secret: true`);
- кнопка копирования показывает состояние «Скопировано».

### `markdown` — markdown-блок

```json
{
  "type": "markdown",
  "content": "### Как подключиться\n1. Скопируйте ссылку\n2. Откройте приложение"
}
```

Рендерится клиентским `MarkdownContent` (заголовки, списки, ссылки, код и т.п.).

### `datepicker` — выбор даты/времени

```json
{
  "type": "datepicker",
  "name": "booking_slot",
  "label": "Время начала аренды",
  "mode": "datetime",
  "minDate": "2026-11-20T00:00:00Z",
  "showPresets": true,
  "required": true
}
```

- `name` — ключ значения в состоянии формы/контексте;
- `mode`: `date | time | datetime | range`;
- `minDate`, `maxDate`, `defaultValue`, `showPresets`, `help`.

### `dialog` — модальное окно

В личном кабинете `dialog` объявляет содержимое модального окна, а открывается кнопкой с действием `dialog_open`:

```json
[
  {
    "type": "button",
    "label": "Открыть инструкцию",
    "variant": "outline",
    "action": "dialog_open",
    "dialogId": "vless-instruction"
  },
  {
    "type": "dialog",
    "dialogId": "vless-instruction",
    "title": "Инструкция по настройке VLESS",
    "children": [
      { "type": "text", "content": "1. Скопируйте ключ или отсканируйте QR-код." }
    ]
  }
]
```

- `dialogId` — идентификатор, связывающий кнопку и окно;
- `title`, `description`, `children`, опционально `actions` (кнопки футера).

### `button` и `action_button`

`button` — универсальная кнопка; `action_button` — кнопка кастомного действия услуги (`custom_actions`).

```json
{
  "type": "button",
  "label": "Оформить заказ",
  "variant": "primary",
  "action": "submit"
}
```

- `variant`: `primary | secondary | danger | ghost | outline`;
- `action` для `button`: `submit`, `reset`, `link` (открывает `url`), `dialog_open` (открывает `dialog` с указанным `dialogId`), `instruction` / `markdown` (открывает инструкцию услуги), `copy` (копирует `copy_value` / `value`);
- безопасные схемы для `link`: `http://`, `https://`, `v2raytun://`, `happ://`, `hiddify://`, `streisand://`; остальные отклоняются.

```json
{
  "type": "action_button",
  "action_key": "custom.reset_traffic",
  "label": "Сбросить трафик",
  "variant": "danger",
  "disabled": false
}
```

- `action_key` обязан соответствовать шаблону `^custom\.[a-z][a-z0-9_]{1,31}$` и существовать в `custom_actions` услуги;
- `variant`: `default | primary | danger`.

---

## 4. Элементы форм

Используются в `manifest.layout` и в `client_order_form` (поля `client_order_form` витрина сама преобразует в соответствующие контролы).

### `input` и `password`

```json
{
  "type": "input",
  "name": "steam_login",
  "label": "Логин аккаунта Steam",
  "placeholder": "player_login",
  "required": true,
  "help": "Только латиница, цифры и _",
  "validation": {
    "min_length": 3,
    "max_length": 32,
    "regex": "^[a-zA-Z0-9_]+$",
    "regex_error": "Недопустимые символы"
  }
}
```

- `name` — ключ поля (обязателен для форм);
- `type`: `input` или `password`; `label`, `placeholder`, `defaultValue`, `help`, `required`, `validation`.

### `number`

```json
{
  "type": "number",
  "name": "amount_rub",
  "label": "Сумма пополнения (₽)",
  "min": 100,
  "max": 50000,
  "step": 50,
  "defaultValue": 1000,
  "placeholder": "1000",
  "help": "Кратна 50 ₽",
  "required": true
}
```

### `select`

```json
{
  "type": "select",
  "name": "server_location",
  "label": "Локация сервера",
  "default": "nl-ams",
  "options": [
    { "value": "nl-ams", "label": "Нидерланды (Амстердам)" },
    { "value": "de-fra", "label": "Германия (Франкфурт)" }
  ]
}
```

- `options`: `[{ "value", "label", "description?" }]`; `default`, `placeholder`, `help`.

### `toggle`

```json
{
  "type": "toggle",
  "name": "auto_renew",
  "label": "Автопродление с баланса",
  "default": true,
  "help": "Продлевать автоматически"
}
```

> [!NOTE]
> Тип поля `checkbox` доступен в `client_order_form` (в витрине отображается переключателем). В узлах `layout`/`view_layout` используйте `toggle`.

---

## 5. Интерполяция данных

Строки в ключах `content`, `value`, `url`, `label`, `header`, `footer`, `logo`, `copy_value`, `placeholder`, `title`, `description` (включая вложенный `props`) поддерживают шаблоны `{{путь.к.значению}}`.

Доступный контекст в карточке выданной услуги:

| Ключ | Значение |
| :--- | :--- |
| `{{public.<field>}}` | Поля из `public_data` услуги (а также без префикса: `{{<field>}}`). |
| `{{public_data.<field>}}` | То же, что `public`. |
| `{{order_config.<field>}}` | Снимок `order_config` услуги. |
| `{{key}}` | Извлечённый ключ доставки (`extractedKey`) или `public.key`. |
| `{{instruction_md}}` | Текст инструкции услуги. |
| `{{id}}`, `{{status}}`, `{{expires_at}}` | ID услуги, статус, отформатированная дата окончания. |
| `{{service.id}}`, `{{service.name}}` | Эталонная услуга каталога. |
| `{{order.id}}`, `{{order.status}}`, `{{order.created_at}}`, `{{order.expires_at}}` | Данные заказа/выданной услуги. |

- Если путь не найден или значение `null`, подставляется пустая строка; объекты сериализуются в JSON.
- `view_trigger_label` задаёт текст кнопки открытия карточки; `hide_key: true` скрывает стандартный блок ключа.

---

## 6. Условная реактивность (`depends_on`)

```json
{
  "type": "input",
  "name": "telegram_chat_id",
  "label": "ID чата Telegram",
  "required": true,
  "depends_on": {
    "field": "delivery_method",
    "equals": "telegram"
  }
}
```

Поддерживаются `equals`, `not_equals` и `in` (массив значений). Сравнение строковое, поэтому `true` и `"true"` считаются равными.

---

## Практический пример: карточка выданного VLESS-ключа

```json
{
  "type": "card",
  "variant": "elevated",
  "header": "Подключение VLESS (Xray / Reality)",
  "children": [
    {
      "type": "row",
      "justify": "between",
      "align": "center",
      "children": [
        { "type": "text", "variant": "caption", "content": "Frankfurt • Порт 443" },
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
        },
        {
          "type": "row",
          "gap": 8,
          "justify": "center",
          "children": [
            {
              "type": "button",
              "label": "Открыть в Happ",
              "variant": "primary",
              "action": "link",
              "url": "{{public.subscription_url}}"
            },
            {
              "type": "button",
              "label": "Инструкция",
              "variant": "outline",
              "action": "dialog_open",
              "dialogId": "vless-help"
            }
          ]
        }
      ]
    },
    {
      "type": "dialog",
      "dialogId": "vless-help",
      "title": "Как подключиться",
      "children": [
        { "type": "markdown", "content": "1. Скопируйте ссылку или отсканируйте QR.\n2. Импортируйте профиль в приложение." }
      ]
    }
  ]
}
```
