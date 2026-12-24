-- YooKassa (API v3) Payment Script for SaviorBill
-- Actions: create, callback, check, refund
--
-- Secrets (ctx.payment.provider_data.secrets):
--   shop_id, secret_key, return_url (optional)
--
-- Settings (ctx.payment.provider_data.extra / provider settings):
--   send_receipt, vat_code, payment_subject, payment_mode
--
-- Security: YooKassa webhooks are not signed, so payment status is always
-- re-verified with a server-to-server GET request to the YooKassa API.

local M = {}

local function secrets(ctx)
  return ((ctx.payment or {}).provider_data or {}).secrets or {}
end

local function auth_header(s)
  local credentials = tostring(s.shop_id) .. ":" .. tostring(s.secret_key)
  return "Basic " .. crypto.base64_encode(credentials)
end

local function fetch_status(s, external_id)
  local resp = http({
    url = "https://api.yookassa.ru/v3/payments/" .. http.urlencode(tostring(external_id)),
    method = "GET",
    headers = {
      ["authorization"] = auth_header(s),
      ["accept"] = "application/json",
    },
    timeout = 10,
  })
  if not resp.ok or resp.status ~= 200 then
    return nil, resp
  end
  return json.decode(resp.body) or {}, resp
end

local function verify_payment(ctx, external_id)
  local s = secrets(ctx)
  if not external_id or not s.shop_id or not s.secret_key then
    return { public = {}, private = { ok = false, error = "Missing shop credentials or external_id" } }
  end

  local data, resp = fetch_status(s, external_id)
  if data == nil then
    return {
      public = {},
      private = {
        ok = false,
        error = "Failed to query YooKassa API: " .. tostring(resp and resp.status or "network"),
      },
    }
  end

  local status = data.status
  local amount = data.amount or {}
  local has_amount = amount.value ~= nil and amount.currency ~= nil

  return {
    public = {},
    private = {
      ok = true,
      paid = (status == "succeeded"),
      failed = (status == "canceled"),
      cancelled = (status == "canceled"),
      paid_amount = has_amount and tostring(amount.value) or nil,
      paid_currency = has_amount and string.upper(tostring(amount.currency)) or nil,
      payment_id = (data.metadata or {}).payment_id,
      external_id = data.id or external_id,
      status = status,
      captured_at = data.captured_at,
    },
  }
end

local function do_create(ctx)
  local pay = ctx.payment or {}
  local s = secrets(ctx)

  if s.shop_id == "mock" or s.mock_mode == true then
    local return_target = pay.return_url or s.return_url or "https://demo.saviorbill.com"
    return {
      public = { pay_url = return_target },
      private = {
        external_id = "mock_yk_" .. tostring(pay.id or 0),
        status = "pending",
        is_mock = true,
      },
    }
  end

  assert(s.shop_id and s.secret_key, "YooKassa requires shop_id and secret_key")

  local amount_val = string.format("%.2f", tonumber(pay.amount) or 0)
  local currency = string.upper(tostring(pay.currency or "RUB"))
  local return_target = pay.return_url or s.return_url or "https://example.com/billing"
  local idempotence_key = tostring(ctx.idempotency_key or ("sb_yk_pay_" .. tostring(pay.id or 0)))
  local description = string.format("Payment #%s | SaviorBill", tostring(pay.id or 0))

  local payload = {
    amount = {
      value = amount_val,
      currency = currency,
    },
    capture = true,
    confirmation = {
      type = "redirect",
      return_url = return_target,
    },
    description = description,
    metadata = {
      payment_id = tostring(pay.id or 0),
      user_id = tostring((ctx.user or {}).id or ""),
    },
  }

  -- Optional 54-FZ receipt (required when an online cash register is enabled in YooKassa).
  if s.send_receipt == true or s.send_receipt == "true" then
    local user = ctx.user or {}
    local email = user.email or (pay.customer or {}).email
    local phone = user.phone or (pay.customer or {}).phone

    local customer = {}
    if email and email ~= "" then
      customer.email = tostring(email)
    end
    if phone and phone ~= "" then
      customer.phone = tostring(phone)
    end
    if not customer.email and not customer.phone then
      error("YooKassa 54-FZ receipt requires customer email or phone in user profile")
    end

    payload.receipt = {
      customer = customer,
      items = {
        {
          description = description,
          quantity = "1.00",
          amount = {
            value = amount_val,
            currency = currency,
          },
          vat_code = tonumber(s.vat_code) or 1,
          payment_subject = s.payment_subject or "service",
          payment_mode = s.payment_mode or "full_payment",
        },
      },
    }
  end

  local resp = http({
    url = "https://api.yookassa.ru/v3/payments",
    method = "POST",
    headers = {
      ["authorization"] = auth_header(s),
      ["idempotence-key"] = idempotence_key,
      ["content-type"] = "application/json",
    },
    body = json.encode(payload),
    timeout = 15,
  })

  if not resp.ok or (resp.status ~= 200 and resp.status ~= 201) then
    error("YooKassa create invoice failed (status " .. tostring(resp.status) .. "): " .. tostring(resp.body))
  end

  local data = json.decode(resp.body) or {}
  local redirect_url = (data.confirmation or {}).confirmation_url
  if not redirect_url or redirect_url == "" then
    error("YooKassa response missing confirmation_url")
  end

  return {
    public = { pay_url = redirect_url },
    private = {
      external_id = data.id,
      status = data.status,
    },
  }
end

local function do_callback(ctx)
  local req = ctx.request or {}
  local body = req.body or {}
  -- ctx.request.body is already parsed (JSON object or form dictionary).
  local obj = body.object or {}
  local external_id = obj.id or body.external_id or body.id
  if not external_id then
    error("YooKassa webhook missing object.id")
  end
  return verify_payment(ctx, external_id)
end

local function do_check(ctx)
  local pay = ctx.payment or {}
  local external_id = pay.external_id or ((pay.private_data or {}).external_id)
  if not external_id then
    return { public = {}, private = { ok = false, error = "No external_id to check" } }
  end
  return verify_payment(ctx, external_id)
end

local function do_refund(ctx)
  local pay = ctx.payment or {}
  local s = secrets(ctx)
  assert(s.shop_id and s.secret_key, "YooKassa requires shop_id and secret_key")
  local external_id = pay.external_id or ((pay.private_data or {}).external_id)
  assert(external_id, "Missing external_id for refund")

  local amount_val = string.format("%.2f", tonumber(pay.amount) or 0)
  local currency = string.upper(tostring(pay.currency or "RUB"))
  local idempotence_key = tostring(ctx.idempotency_key or ("sb_yk_rf_" .. tostring(pay.id or 0)))

  local resp = http({
    url = "https://api.yookassa.ru/v3/refunds",
    method = "POST",
    headers = {
      ["authorization"] = auth_header(s),
      ["idempotence-key"] = idempotence_key,
      ["content-type"] = "application/json",
    },
    body = json.encode({
      payment_id = tostring(external_id),
      amount = {
        value = amount_val,
        currency = currency,
      },
    }),
    timeout = 15,
  })

  local ok = resp.ok and (resp.status == 200 or resp.status == 201)
  local data = ok and (json.decode(resp.body) or {}) or {}
  return {
    public = {},
    private = {
      ok = ok,
      refunded = (data.status == "succeeded"),
      failed = (not ok) or data.status == "canceled",
      external_id = data.id or external_id,
      refund_id = data.id,
      status = data.status,
      error = (not ok) and ("YooKassa refund failed: " .. tostring(resp.status) .. " " .. tostring(resp.body)) or nil,
    },
  }
end

local _DISPATCH = {
  create = do_create,
  callback = do_callback,
  check = do_check,
  refund = do_refund,
}

function M.handle(ctx)
  local fn = _DISPATCH[ctx.action or "create"]
  if fn == nil then
    return { public = {}, private = { ok = false, error = "unknown action" } }
  end
  return fn(ctx)
end

return M
