---
title: 'Server-Driven UI (sbuiSDK) Components'
description: 'Server-Driven UI component reference: layout primitives, typography, QR codes, copy fields, markdown, datepicker, forms, buttons, dialogs, interpolation and custom actions.'
section: 'sbuisdk'
order: 40
---

## What is Server-Driven UI in SaviorBill?

**Server-Driven UI (sbuiSDK)** lets you describe storefront screens and delivered service cards with declarative JSON manifests — without rebuilding or redeploying the frontend.

- `manifest.layout` — checkout form/storefront screen layout (complements `client_order_form`);
- `manifest.view_layout` — delivered service card in the customer portal (`SBPersonalAccountClient`), opened by the `view_trigger_label` button;
- the client compiles nodes into native React components and interpolates service data via `{{...}}` templates.

Public catalog responses expose the client part of the manifest as `service.manifest`. A service's `public_data` may also return `view_layout` / `view_trigger_label` / `hide_key` — they take priority over the catalog manifest (legacy aliases `view_manifest`, `view_form`, `service_view` are also accepted).

![sbuiSDK Interactive Showcase](/images/docs/sbuisdk-showcase.png)

---

## Shared node properties

Every node is a JSON object with a `"type"` field. Additional supported properties:

| Property | Type | Description |
| :--- | :--- | :--- |
| `id` | `string` | Node identifier (React keys/debugging). |
| `className` | `string` | Extra CSS class. |
| `style` | `object` | Inline CSS styles. |
| `depends_on` | `object` | Visibility rule: `{ "field": "field_id", "equals": ..., "not_equals": ..., "in": [...] }`. Values are compared as strings (`String(...)`). Inactive nodes are not rendered. |
| `props` | `object` | For `qr`/`copy_field`/`key`/`secret`, a fallback property bag (`value`, `label`, `size`, `logo`, `plateRadius`, `qrStyle`, `secret`); direct node fields take priority. |

---

## 1. Layout primitives

### `row` — horizontal container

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

- `gap` — number (px) or CSS value;
- `align`: `start | center | end | stretch`;
- `justify`: `start | center | end | between | around`;
- `wrap`: `boolean`.

### `column` — vertical stack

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

### `card` — panel container

```json
{
  "type": "card",
  "variant": "elevated",
  "header": "VLESS Subscription Parameters",
  "padding": "16px",
  "children": [ ... ]
}
```

- `variant`: `default | elevated | outline | ghost`;
- `header`: card title; `padding`: number px or CSS value.

### `grid` — CSS grid

```json
{
  "type": "grid",
  "columns": "repeat(auto-fit, minmax(240px, 1fr))",
  "gap": 16,
  "children": [ ... ]
}
```

- `columns` — column count (`2`) or CSS `grid-template-columns` (defaults to 2 columns);
- `gap` — number px or CSS value.

### `divider` and `space`

- `divider`: `{ "type": "divider", "orientation": "horizontal" | "vertical" }`;
- `space`: `{ "type": "space", "size": 24 }` — empty spacing (number px or CSS value).

---

## 2. Typography & statuses

### `text`

```json
{
  "type": "text",
  "content": "Secured with TLS 1.3",
  "variant": "body",
  "bold": true,
  "color": "#a1a1aa",
  "align": "left"
}
```

- `variant`: `h1 | h2 | h3 | h4 | body | caption | code | muted`;
- `align`: `left | center | right`; `bold`: `boolean`; `color`: CSS color.

### `badge`

```json
{
  "type": "badge",
  "content": "Active",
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
  "title": "Notice",
  "content": "Your subscription expires in 2 days.",
  "variant": "warning"
}
```

- `variant`: `info | warning | error | success`; renders `content` (falls back to `title`).

---

## 3. Specialized widgets

### `qr` — vector QR code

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

- `value` — string/URL or interpolation template (required);
- `size` — size in px;
- `qrStyle`: `liquid` (smooth droplets), `rounded`, or `classic`;
- `logo`: built-in presets `UNVI`, `UNVIDark`, `UNVILight`, or an SVG URL;
- `logoSize`, `plateRadius`, `errorCorrection` (`L | M | Q | H`), `color`, `backgroundColor`.

### `copy_field` / `key` / `secret` — copy field

```json
{
  "type": "copy_field",
  "label": "Subscription URL",
  "value": "{{public.subscription_url}}",
  "secret": false
}
```

- `value` (or `content`) — copied value/template;
- `label` — label above the field;
- `secret: true` — masks the value and adds a show/hide button;
- aliases: `key` (same as `copy_field`) and `secret` (same as `copy_field` with `secret: true`);
- the copy button shows a “Copied” state.

### `markdown` — markdown block

```json
{
  "type": "markdown",
  "content": "### How to connect\n1. Copy the link\n2. Open the app"
}
```

Rendered by the client `MarkdownContent` component (headings, lists, links, code, etc.).

### `datepicker` — date/time picker

```json
{
  "type": "datepicker",
  "name": "booking_slot",
  "label": "Rental start time",
  "mode": "datetime",
  "minDate": "2026-11-20T00:00:00Z",
  "showPresets": true,
  "required": true
}
```

- `name` — value key in form state/context;
- `mode`: `date | time | datetime | range`;
- `minDate`, `maxDate`, `defaultValue`, `showPresets`, `help`.

### `dialog` — modal dialog

In the customer portal, `dialog` declares modal content and is opened by a button with the `dialog_open` action:

```json
[
  {
    "type": "button",
    "label": "Open guide",
    "variant": "outline",
    "action": "dialog_open",
    "dialogId": "vless-instruction"
  },
  {
    "type": "dialog",
    "dialogId": "vless-instruction",
    "title": "VLESS setup guide",
    "children": [
      { "type": "text", "content": "1. Copy the key or scan the QR code." }
    ]
  }
]
```

- `dialogId` links the trigger button and the dialog;
- `title`, `description`, `children`, optional `actions` (footer buttons).

### `button` and `action_button`

`button` is a generic action button; `action_button` triggers a custom service action (`custom_actions`).

```json
{
  "type": "button",
  "label": "Proceed to checkout",
  "variant": "primary",
  "action": "submit"
}
```

- `variant`: `primary | secondary | danger | ghost | outline`;
- `button` actions: `submit`, `reset`, `link` (opens `url`), `dialog_open` (opens dialog by `dialogId`), `instruction` / `markdown` (opens service instructions), `copy` (copies `copy_value` / `value`);
- safe schemes for `link`: `http://`, `https://`, `v2raytun://`, `happ://`, `hiddify://`, `streisand://`; others are rejected.

```json
{
  "type": "action_button",
  "action_key": "custom.reset_traffic",
  "label": "Reset traffic",
  "variant": "danger",
  "disabled": false
}
```

- `action_key` must match `^custom\.[a-z][a-z0-9_]{1,31}$` and exist in the service `custom_actions`;
- `variant`: `default | primary | danger`.

---

## 4. Form controls

Used in `manifest.layout` and `client_order_form` (`client_order_form` fields are automatically mapped by the storefront to the appropriate controls).

### `input` and `password`

```json
{
  "type": "input",
  "name": "steam_login",
  "label": "Steam account username",
  "placeholder": "player_login",
  "required": true,
  "help": "Latin letters, digits and _ only",
  "validation": {
    "min_length": 3,
    "max_length": 32,
    "regex": "^[a-zA-Z0-9_]+$",
    "regex_error": "Invalid characters"
  }
}
```

- `name` — field key (required for forms);
- `type`: `input` or `password`; `label`, `placeholder`, `defaultValue`, `help`, `required`, `validation`.

### `number`

```json
{
  "type": "number",
  "name": "amount_rub",
  "label": "Top-up amount (RUB)",
  "min": 100,
  "max": 50000,
  "step": 50,
  "defaultValue": 1000,
  "placeholder": "1000",
  "help": "Multiple of 50 RUB",
  "required": true
}
```

### `select`

```json
{
  "type": "select",
  "name": "server_location",
  "label": "Server location",
  "default": "nl-ams",
  "options": [
    { "value": "nl-ams", "label": "Netherlands (Amsterdam)" },
    { "value": "de-fra", "label": "Germany (Frankfurt)" }
  ]
}
```

- `options`: `[{ "value", "label", "description?" }]`; `default`, `placeholder`, `help`.

### `toggle`

```json
{
  "type": "toggle",
  "name": "auto_renew",
  "label": "Auto-renew from balance",
  "default": true,
  "help": "Renew automatically"
}
```

> [!NOTE]
> The `checkbox` field type is supported in `client_order_form` (rendered as a toggle in the storefront). In `layout`/`view_layout` nodes use `toggle`.

---

## 5. Data interpolation

Strings in `content`, `value`, `url`, `label`, `header`, `footer`, `logo`, `copy_value`, `placeholder`, `title`, `description` (including inside `props`) support `{{path.to.value}}` templates.

Context available inside a delivered service card:

| Key | Value |
| :--- | :--- |
| `{{public.<field>}}` | Fields from service `public_data` (also without prefix: `{{<field>}}`). |
| `{{public_data.<field>}}` | Same as `public`. |
| `{{order_config.<field>}}` | Service `order_config` snapshot. |
| `{{key}}` | Extracted delivery key or `public.key`. |
| `{{instruction_md}}` | Service instruction text. |
| `{{id}}`, `{{status}}`, `{{expires_at}}` | Service ID, status, formatted expiration date. |
| `{{service.id}}`, `{{service.name}}` | Catalog service reference. |
| `{{order.id}}`, `{{order.status}}`, `{{order.created_at}}`, `{{order.expires_at}}` | Order/delivered service data. |

- Missing paths or `null` values become an empty string; objects are JSON-serialized.
- `view_trigger_label` sets the button label that opens the card; `hide_key: true` hides the default technical key block.

---

## 6. Dynamic reactivity (`depends_on`)

```json
{
  "type": "input",
  "name": "telegram_chat_id",
  "label": "Telegram chat ID",
  "required": true,
  "depends_on": {
    "field": "delivery_method",
    "equals": "telegram"
  }
}
```

`equals`, `not_equals` and `in` (array) are supported. Comparison is string-based, so `true` and `"true"` match.

---

## Practical example: delivered VLESS key card

```json
{
  "type": "card",
  "variant": "elevated",
  "header": "VLESS Connection (Xray / Reality)",
  "children": [
    {
      "type": "row",
      "justify": "between",
      "align": "center",
      "children": [
        { "type": "text", "variant": "caption", "content": "Frankfurt • Port 443" },
        { "type": "badge", "variant": "success", "content": "Active" }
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
          "label": "Subscription URL",
          "value": "{{public.subscription_url}}"
        },
        {
          "type": "row",
          "gap": 8,
          "justify": "center",
          "children": [
            {
              "type": "button",
              "label": "Open in Happ",
              "variant": "primary",
              "action": "link",
              "url": "{{public.subscription_url}}"
            },
            {
              "type": "button",
              "label": "Setup guide",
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
      "title": "How to connect",
      "children": [
        { "type": "markdown", "content": "1. Copy the link or scan the QR code.\n2. Import the profile into your app." }
      ]
    }
  ]
}
```
