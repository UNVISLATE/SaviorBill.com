---
title: 'manifest.json Specification for Lua Integrations'
description: 'Canonical manifest specification for SaviorBill Lua scripts: metadata, typed settings_form and client_order_form schemas, Server-Driven UI (view_layout), custom actions and packaging rules.'
section: 'lua'
order: 10
---

## What is manifest.json?

Every Lua script in SaviorBill (service delivery module, payment gateway, OAuth provider, trigger or mail transport) ships with a declarative `manifest.json` file.

The manifest serves several key purposes:

1. **Module registration:** unique slug (`slug`), display name, description, author, version and action list (`actions`) for the catalog and Hub.
2. **Admin UI (`settings_form`):** an ordered array of configuration fields. The admin panel automatically renders validated forms — text, passwords, numbers, toggles, selects and conditional fields.
3. **Client checkout form (`client_order_form`):** fields customers fill in on the storefront. The billing core validates input authoritatively and passes it to Lua as `ctx.order.form`.
4. **Server-Driven UI (`layout` and `view_layout`):** declarative layouts for checkout/service views (QR codes, copy fields, badges, instructions) without rebuilding the frontend.
5. **Custom service actions (`custom_actions`):** buttons for managing a delivered service with status checks and step-up verification.
6. **Prefills and media (`prefill`, `media_download`):** quick-entity metadata and safe background downloading of external resources via mediaworker.

---

## Runtime schema vs Hub metadata

Two layers are worth distinguishing:

- **Runtime schema (`ScriptManifest`)** — validated by the core when parsing `manifest.json`. `name` and `slug` are required; `version` defaults to `"1.0"`; all other fields are optional. The schema allows extra keys (`extra="allow"`).
- **Catalog/Hub** — additionally consumes `id`, `category`, `status`, `verified`, `banner`, `actions`, `tags`, etc. These do not fail runtime validation, but are used for catalog display and filtering.

To publish a module to the Hub, fill in at least `slug`, `name`, `version`, `actions`, `category`, `description`, `author`; production modules should also provide `settings_form` and `view_layout`.

---

## Canonical example

```json
{
  "slug": "marzban-vless",
  "id": "marzban-vless",
  "name": "Marzban VLESS VPN Delivery",
  "category": "VPN & Proxies",
  "author": "Andrey UNVI",
  "version": "1.0.0",
  "status": "stable",
  "description": "Automated VLESS subscription provisioning and renewal via the Marzban panel REST API.",
  "actions": ["create", "renew", "freeze", "unfreeze", "stop", "delete"],
  "settings_form": [
    {
      "id": "marzban_domain",
      "type": "text",
      "label": "Marzban Panel Domain",
      "placeholder": "panel.example.com",
      "required": true,
      "description": "Panel hostname without https://"
    },
    {
      "id": "marzban_user",
      "type": "text",
      "label": "Admin Username",
      "placeholder": "admin",
      "required": true
    },
    {
      "id": "marzban_pass",
      "type": "password",
      "label": "Admin Password",
      "required": true
    },
    {
      "id": "data_limit_gb",
      "type": "number",
      "label": "Traffic Limit (GB)",
      "default": 0,
      "min": 0,
      "description": "0 = unlimited traffic"
    },
    {
      "id": "reset_strategy",
      "type": "select",
      "label": "Traffic Reset Interval",
      "default": "no_reset",
      "options": [
        { "value": "no_reset", "label": "No reset" },
        { "value": "month", "label": "Monthly" },
        { "value": "year", "label": "Annually" }
      ]
    }
  ],
  "client_order_form": [
    {
      "id": "device_type",
      "type": "select",
      "label": "Device type",
      "default": "phone",
      "required": true,
      "options": [
        { "value": "phone", "label": "Phone" },
        { "value": "router", "label": "Router" }
      ]
    },
    {
      "id": "router_model",
      "type": "text",
      "label": "Router model",
      "required": true,
      "depends_on": { "field": "device_type", "equals": "router" }
    }
  ],
  "custom_actions": [
    {
      "key": "custom.reset_traffic",
      "label": "Reset traffic",
      "variant": "default",
      "allowed_statuses": ["active"],
      "confirm_text": "Reset used traffic?",
      "verify": "none"
    }
  ],
  "view_trigger_label": "Setup Guide & QR",
  "view_layout": {
    "type": "card",
    "variant": "elevated",
    "header": "VLESS Subscription Connection",
    "children": [
      {
        "type": "row",
        "align": "center",
        "justify": "between",
        "children": [
          { "type": "text", "variant": "caption", "content": "VLESS • Reality • TCP Vision" },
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
            "label": "Subscription Link",
            "value": "{{public.subscription_url}}"
          }
        ]
      }
    ]
  }
}
```

---

## Root manifest fields

| Field | Type | Default | Purpose |
| :--- | :--- | :---: | :--- |
| `version` | `string` | `"1.0"` | Manifest format version. |
| `name` | `string` | **required** | Integration title (1–128 chars). |
| `slug` | `string` | **required** | Unique internal identifier (`^[a-z0-9_-]+$`, up to 64 chars). |
| `description` | `string` | `null` | Module description (up to 2048 chars). |
| `author` | `string` | `null` | Author or studio (up to 128 chars). |
| `prefill` | `PrefillConfig` | `null` | Prefill metadata for quick service/provider creation. |
| `media_download` | `array<MediaDownloadItem>` | `[]` | External media for safe background download via mediaworker. |
| `settings_form` | `array<FieldDefinition>` | `[]` | Admin UI settings form fields. |
| `client_order_form` | `array<FieldDefinition>` | `[]` | Storefront checkout form fields. |
| `layout` | `SchemaNode` | `null` | Server-Driven UI layout for checkout/storefront screens. |
| `view_layout` | `SchemaNode` | `null` | Server-Driven UI card for a delivered service in the customer portal. |
| `view_trigger_label` | `string` | `null` | Label for the modal trigger button (up to 128 chars). |
| `hide_key` | `boolean` | `null` | Hides the default raw key block when only `view_layout` is used. |
| `custom_actions` | `array<CustomActionDef>` | `[]` | Declarative custom service actions (`custom.<action>`). |
| `id`, `category`, `status`, `verified`, `banner`, `actions`, `tags` | various | — | Catalog/Hub metadata (accepted via `extra="allow"`). `actions` declares supported actions for admin selection. |

---

## Helper structures

### `PrefillConfig` (`prefill`)

| Field | Type | Constraints | Purpose |
| :--- | :--- | :--- | :--- |
| `name` | `string` | up to 256 | Suggested service/provider name. |
| `icon_url` | `string` | up to 1024 | Icon URL to download. |
| `description` | `string` | up to 4096 | Template description. |
| `scopes` | `array<string>` | — | Required permission scopes. |

### `MediaDownloadItem` (`media_download`)

| Field | Type | Required | Purpose |
| :--- | :--- | :---: | :--- |
| `url` | `string` | **Yes** | External media URL (up to 2048). |
| `filename` | `string` | **Yes** | Saved filename (up to 256). |
| `expected_mime` | `string` | No | Expected MIME type, e.g. `image/svg+xml` (up to 64). |

---

## `FieldDefinition` specification

Fields in `settings_form` and `client_order_form` are arrays of objects — element order is preserved in the UI.

| Property | Type | Default | Description |
| :--- | :--- | :---: | :--- |
| `id` | `string` | **required** | Field key (`^[a-zA-Z0-9_.-]+$`, 1–64). Lands in `ctx.order.form.<id>` or `settings[id]`. |
| `type` | `FieldType` | `"text"` | Control type (see table below). |
| `label` | `string` | **required** | Field title (1–256). |
| `placeholder` | `string` | `null` | Placeholder text (up to 256). |
| `description` | `string` | `null` | Hint under the field (up to 1024). |
| `required` | `boolean` | `false` | Whether the field must be filled. |
| `default` | `any` | `null` | Default value. |
| `min` / `max` | `number` | `null` | Min/max for `number` and `range`; `min <= max`. |
| `step` | `number` | `null` | Step (`> 0`); for `number`/`range` the value is checked as a multiple relative to `min`. |
| `regex` | `string` | `null` | String validation regex (up to 512). |
| `regex_error` | `string` | `null` | Error message when `regex` fails (up to 256). |
| `min_length` | `integer` | `null` | Minimum string length (`>= 0`). |
| `max_length` | `integer` | `null` | Maximum string length (`>= 1`). |
| `options` | `array<FieldOption>` | `null` | Select options; **required** when `type: "select"`. |
| `depends_on` | `FieldCondition` | `null` | Conditional visibility rule. |

### `FieldOption` (`options`)

| Field | Type | Required | Description |
| :--- | :--- | :---: | :--- |
| `value` | `string` | **Yes** | Unique option value (1–128). |
| `label` | `string` | **Yes** | Display label (1–256). |
| `price_delta` | `decimal` | No (0) | Price delta for this option. |

### Supported `FieldType` values

| Type | Control | Notes |
| :--- | :--- | :--- |
| `text` | Single-line input | String; supports `min_length`, `max_length`, `regex`. |
| `password` | Masked input | Secret is encrypted when stored in SaviorBill. |
| `number` | Numeric input | `min`, `max`, `step`; validated as Decimal in `client_order_form`. |
| `range` | Slider | Numeric range; may render as a stepped numeric field in the storefront. |
| `select` | Dropdown | Non-empty `options` is required. |
| `toggle` | Switch | Boolean (`true`/`false`). |
| `checkbox` | Checkbox | Boolean; rendered as a toggle in the storefront checkout form. |
| `datetime` | Date and time | ISO 8601 string (at least 10 chars). |
| `textarea` | Multi-line input | SSH keys, configs, certificates; supports `min_length`/`max_length`/`regex`. |

### Conditional visibility `depends_on` (`FieldCondition`)

| Field | Type | Description |
| :--- | :--- | :--- |
| `field` | `string` | Parent field `id` (1–128). |
| `equals` | `any` | Parent value must strictly match (booleans and `"true"`/`"false"` strings are normalized). |
| `not_equals` | `any` | Parent value must not match. |
| `in` | `array<any>` | Parent value must be in the list (internal alias `in_values`). |
| `not_in` | `array<any>` | Parent value must not be in the list (alias `not_in_values`). |

```json
{
  "id": "vat_code",
  "type": "select",
  "label": "VAT Rate",
  "default": "1",
  "options": [
    { "value": "1", "label": "No VAT" },
    { "value": "4", "label": "VAT 20%" }
  ],
  "depends_on": { "field": "send_receipt", "equals": true }
}
```

Server-side validation rules for `client_order_form` (`src/services/manifest.py`):

- inactive fields (failed `depends_on`) are skipped and not required;
- empty required field → `400 form_validation_failed` with the offending `field`;
- empty optional field with `default` → `default` is applied;
- `text`/`password`/`textarea` are trimmed and checked against `min_length`, `max_length`, `regex`;
- `number`/`range` are parsed as Decimal and checked against `min`, `max` and `step` multiples relative to `min`;
- `select` accepts only values from `options`;
- `toggle` understands `true/false`, `"true"/"false"`, `"1"/"0"`, `"yes"/"no"`, `"on"/"off"`;
- `datetime` must be an ISO string (length ≥ 10).

---

## Custom actions (`custom_actions`)

Each item is a `CustomActionDef`:

| Field | Type | Default | Description |
| :--- | :--- | :---: | :--- |
| `key` | `string` | **required** | Identifier `custom.<action>`, pattern `^custom\.[a-z][a-z0-9_]{1,31}$`, length 8–38. |
| `label` | `string` | **required** | Button/menu label (up to 128). |
| `variant` | `string` | `"default"` | Style: `default`, `primary` or `danger`. |
| `allowed_statuses` | `array<string>` | `["active"]` | Service statuses where the action is available. |
| `confirm_text` | `string` | `null` | Confirmation text before execution (up to 512). |
| `verify` | `string` | `"none"` | Step-up verification: `none`, `2fa`, `email`, `2fa_or_email`. |

- Duplicate `key` values are rejected when saving service settings.
- Customers trigger the action via `POST /api/v1/user/services/{id}/action` with `action: "custom.<action>"` (`202 Accepted` + `Operation`).
- For `verify: "email"` or `"2fa_or_email"`, a verification code can be requested via `POST /api/v1/user/services/{id}/action/challenge`.
- The Lua script receives `ctx.action = "custom.<action>"`; in SDUI use an `action_button` node with `action_key`.

---

## Accessing settings in Lua

Two-level settings model:

1. **Template settings (`ctx.lua.settings`)** — shared across all services/providers using the script (e.g. Marzban panel credentials; payment provider secrets arrive separately in `ctx.payment.provider_data.secrets`).
2. **Per-service settings (`ctx.service.settings`)** — catalog item settings; take priority over template settings for equal keys.

```lua
local function get_settings(ctx)
  local out = {}
  for k, v in pairs((ctx.lua or {}).settings or {}) do out[k] = v end
  for k, v in pairs((ctx.service or {}).settings or {}) do out[k] = v end
  return out
end
```

`client_order_form` values arrive in `ctx.order.form.<id>`:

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
> Validate required settings explicitly (`assert`/`error`) instead of hiding them behind `or default`: a missing required key must fail rather than silently run with broken configuration.

---

## Server-Driven UI: `view_layout` and `layout`

- **`layout`** — layout for the storefront checkout form (when `client_order_form` is not enough).
- **`view_layout`** — delivered service card in the customer portal; opened by the `view_trigger_label` button.
- **Interpolation** — strings like `{{public.subscription_url}}` are filled from the service `public` data. The context also exposes `public_data`, `order_config`, `key`, `instruction_md`, `id`, `status`, `expires_at`, `service.*`, `order.*`.
- **`hide_key: true`** — hides the default technical key box when the view is fully rendered by `view_layout`.
- **`props`** — for compatibility, component properties (`value`, `label`, `size`, `logo`, `plateRadius`, `qrStyle`) may be placed directly on the node or inside `props`; the client merges both (direct fields win).
- Full component and property reference: [Server-Driven UI (sbuiSDK) Components](/en/docs/sbuisdk-components).

```json
{
  "view_trigger_label": "Subscription Access",
  "hide_key": true,
  "view_layout": {
    "type": "card",
    "variant": "elevated",
    "header": "VLESS Connection",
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
        "label": "Subscription link",
        "value": "{{public.subscription_url}}"
      }
    ]
  }
}
```

---

## Integration packaging rules

To publish to the Hub or import an archive into the admin panel, package files into a `.zip` archive:

```text
marzban-vless.zip
├── manifest.json      # Required manifest
├── service.lua        # Executable Lua module (or payment.lua / auth.lua / ...)
└── README.md          # Integration description
```

- Files must be **at the archive root**, with no nested top-level folder.
- The Lua filename can be arbitrary once registered in SaviorBill; in a Hub archive use a descriptive name (`service.lua`, `payment.lua`, `auth.lua`).
- The Lua module must return a table with a `handle(ctx)` function (see [Lua Script Contracts](/en/docs/lua-contracts)).
- `manifest.json` must be valid JSON without comments or trailing commas.
- Hub projects can add presentation metadata (`banner`, `verified`, `category`, `actions`).

Packaged module example from the Hub catalog:

<div data-hub-card="marzban-vless-beta" data-lang="en"></div>
