-- CryptoBot (CryptoPay API) Payment Script for SaviorBill
-- Actions: create, callback, check
--
-- Settings (ctx.payment.provider_data.secrets):
--   api_token       - CryptoPay API token
--   network         - "mainnet" | "testnet"
--   currency_type   - "fiat" | "crypto"
--   accepted_assets - CSV list of accepted crypto assets for fiat invoices
--
-- Security: webhook payload is not trusted blindly. Callback and check always
-- re-read the authoritative invoice status from the CryptoPay API.

local M = {}

local function secrets(ctx)
  return ((ctx.payment or {}).provider_data or {}).secrets or {}
end

local function base_api_url(s)
  if s.network == "testnet" then
    return "https://testnet-pay.crypt.bot/api"
  end
  return "https://pay.crypt.bot/api"
end

local function api_request(s, endpoint, method, body_tbl)
  assert(s.api_token and s.api_token ~= "", "CryptoBot requires api_token")
  local req = {
    url = base_api_url(s) .. "/" .. endpoint,
    method = method or "GET",
    headers = {
      ["Crypto-Pay-API-Token"] = tostring(s.api_token),
      ["Content-Type"] = "application/json",
      ["Accept"] = "application/json",
    },
    timeout = 15,
  }
  if body_tbl then
    req.body = json.encode(body_tbl)
  end

  local resp = http(req)
  if not resp.ok or resp.status ~= 200 then
    error("CryptoBot API error (" .. tostring(resp.status) .. "): " .. tostring(resp.body))
  end

  local data = json.decode(resp.body) or {}
  if not data.ok then
    error("CryptoBot API returned not ok: " .. tostring(data.error or resp.body))
  end
  return data.result
end

local function get_invoice(s, invoice_id)
  local result = api_request(s, "getInvoices?invoice_ids=" .. http.urlencode(tostring(invoice_id)), "GET")
  local items = (result or {}).items or {}
  if #items == 0 then
    return nil
  end
  return items[1]
end

local function invoice_to_result(inv, fallback_external_id)
  local status = tostring(inv.status or "")
  local paid = (status == "paid")
  local failed = (status == "expired" or status == "cancelled" or status == "canceled")

  local paid_amount = nil
  local paid_currency = nil
  if inv.fiat and inv.fiat ~= "" then
    -- Fiat invoice: billing expects the invoice amount in fiat currency.
    paid_currency = string.upper(tostring(inv.fiat))
    if inv.amount ~= nil then
      paid_amount = tostring(inv.amount)
    end
  else
    local asset = inv.asset or inv.paid_asset
    if asset and asset ~= "" then
      paid_currency = string.upper(tostring(asset))
    end
    local amount = inv.paid_amount or inv.amount
    if amount ~= nil then
      paid_amount = tostring(amount)
    end
  end

  local internal_id = nil
  if inv.payload ~= nil and tostring(inv.payload) ~= "" then
    internal_id = tonumber(inv.payload) or inv.payload
  end

  return {
    public = {},
    private = {
      ok = true,
      paid = paid,
      failed = failed,
      cancelled = failed,
      paid_amount = paid_amount,
      paid_currency = paid_currency,
      payment_id = internal_id,
      external_id = tostring(inv.invoice_id or fallback_external_id or ""),
      status = status,
      paid_asset = inv.paid_asset,
    },
  }
end

local function do_create(ctx)
  local pay = ctx.payment or {}
  local s = secrets(ctx)

  if s.api_token == "mock" or s.mock_mode == true then
    local mock_url = "https://t.me/CryptoBot?start=mock_" .. tostring(pay.id or 0)
    return {
      public = { pay_url = mock_url },
      private = {
        external_id = "mock_inv_" .. tostring(pay.id or 0),
        status = "active",
        is_mock = true,
      },
    }
  end

  assert(s.api_token and s.api_token ~= "", "CryptoBot requires api_token")

  -- Retry/reclaim idempotency: reuse the created invoice for the same key.
  local cache_key = "cryptobot:create:" .. tostring(ctx.idempotency_key or pay.id or 0)
  local cached = cache.get(cache_key)
  if cached and cached ~= "" then
    local ok_cached, saved = pcall(json.decode, cached)
    if ok_cached and type(saved) == "table" and (saved.public or {}).pay_url then
      return saved
    end
  end

  local amount_val = string.format("%.2f", tonumber(pay.amount) or 0)
  local currency = string.upper(tostring(pay.currency or "RUB"))
  local curr_type = s.currency_type or "fiat"

  local payload = {
    amount = amount_val,
    description = string.format("Order #%s | SaviorBill", tostring(pay.id or 0)),
    payload = tostring(pay.id or 0),
    paid_btn_name = "callback",
  }
  if pay.return_url and pay.return_url ~= "" then
    payload.paid_btn_url = pay.return_url
  end

  if curr_type == "fiat" then
    payload.currency_type = "fiat"
    payload.fiat = currency
    payload.accepted_assets = s.accepted_assets or "USDT,TON,BTC,ETH,LTC,TRX"
  else
    payload.currency_type = "crypto"
    payload.asset = currency
  end

  local result = api_request(s, "createInvoice", "POST", payload)
  local invoice_id = result.invoice_id
  local pay_url = result.mini_app_invoice_url or result.bot_invoice_url or result.web_app_invoice_url
  if not invoice_id or not pay_url then
    error("CryptoBot createInvoice response missing invoice_id or invoice URL")
  end

  local out = {
    public = { pay_url = pay_url },
    private = {
      external_id = tostring(invoice_id),
      status = result.status or "active",
    },
  }
  pcall(function()
    cache.set(cache_key, json.encode(out), 86400)
  end)
  return out
end

local function do_callback(ctx)
  local s = secrets(ctx)
  local body = (ctx.request or {}).body or {}
  local payload = body.payload
  if type(payload) ~= "table" then
    payload = {}
  end
  local invoice_id = payload.invoice_id or body.invoice_id or body.external_id
  if not invoice_id or tostring(invoice_id) == "" then
    return { public = {}, private = { ok = false, error = "CryptoBot webhook missing invoice_id" } }
  end

  -- Authoritative server-to-server verification instead of trusting webhook fields.
  local ok_call, inv = pcall(get_invoice, s, invoice_id)
  if not ok_call or inv == nil then
    return { public = {}, private = { ok = false, error = "CryptoBot invoice verification failed" } }
  end
  return invoice_to_result(inv, invoice_id)
end

local function do_check(ctx)
  local pay = ctx.payment or {}
  local s = secrets(ctx)
  local external_id = pay.external_id or ((pay.private_data or {}).external_id)
  if not external_id then
    return { public = {}, private = { ok = false, error = "No external_id for check" } }
  end

  local ok_call, inv = pcall(get_invoice, s, external_id)
  if not ok_call then
    return { public = {}, private = { ok = false, error = tostring(inv) } }
  end
  if inv == nil then
    return { public = {}, private = { ok = false, error = "Invoice not found in CryptoBot" } }
  end
  return invoice_to_result(inv, external_id)
end

local _DISPATCH = {
  create = do_create,
  callback = do_callback,
  check = do_check,
}

function M.handle(ctx)
  local fn = _DISPATCH[ctx.action or "create"]
  if fn == nil then
    return { public = {}, private = { ok = false, error = "unknown action: " .. tostring(ctx.action) } }
  end
  return fn(ctx)
end

return M
