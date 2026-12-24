-- Marzban VLESS Service Script for SaviorBill
-- Actions: create, renew, reconfigure, upgrade, freeze, unfreeze, start, stop, delete
--
-- Settings priority: ctx.service.settings overrides ctx.lua.settings.
-- Required for live mode: marzban_domain, marzban_user, marzban_pass.
-- Mock mode: mock_mode=true or marzban_domain="mock".

local M = {}

local function get_settings(ctx)
  local out = {}
  local tpl = (ctx.lua or {}).settings or {}
  for k, v in pairs(tpl) do out[k] = v end
  local svc = (ctx.service or {}).settings or {}
  for k, v in pairs(svc) do out[k] = v end
  return out
end

local function panel_url(s)
  local domain = tostring(s.marzban_domain or "")
  domain = domain:gsub("^https?://", ""):gsub("/+$", "")
  return "https://" .. domain
end

local function duration_seconds(ctx)
  local usvc_dur = ((ctx.user or {}).service or {}).duration
  local tier = (ctx.order or {}).tier
  local tier_dur = type(tier) == "table" and tier.duration_seconds or nil
  local svc_dur = (ctx.service or {}).duration
  local set_dur = get_settings(ctx).duration

  return tonumber(usvc_dur)
      or tonumber(tier_dur)
      or tonumber(svc_dur)
      or tonumber(set_dur)
      or 0
end

local function is_mock(s)
  return s.mock_mode == true
    or s.mock_mode == "true"
    or s.marzban_domain == "mock"
    or s.marzban_domain == "mock-panel.example.com"
end

local function calc_expire_ts(ctx)
  local ttl = duration_seconds(ctx)
  if ttl <= 0 then return 0 end
  local now = os.time()
  local base = now
  local current = tonumber(((ctx.user or {}).service or {}).expires_at)
  if current and current > now then
    base = current
  end
  return base + ttl
end

local function data_limit_bytes(s)
  local gb = tonumber(s.data_limit_gb) or 0
  if gb <= 0 then return 0 end
  return math.floor(gb * 1024 * 1024 * 1024)
end

local function gen_random_suffix(seed, len)
  math.randomseed((tonumber(seed) or 0) + os.time())
  local chars = "abcdefghijklmnopqrstuvwxyz0123456789"
  local out = {}
  for _ = 1, len do
    local idx = math.random(1, #chars)
    out[#out + 1] = string.sub(chars, idx, idx)
  end
  return table.concat(out)
end

local function resolve_username(ctx)
  local priv = ((ctx.user or {}).service or {}).private_data or {}
  if priv.username and priv.username ~= "" then
    return tostring(priv.username)
  end
  local uid = (ctx.user or {}).id or 0
  return string.format("sb_%s_%s", tostring(uid), gen_random_suffix(uid, 6))
end

local function auth_headers(token)
  return {
    ["Authorization"] = "Bearer " .. tostring(token),
    ["Content-Type"] = "application/json",
  }
end

local function token_cache_key(s)
  return "marzban_token:" .. tostring(s.marzban_domain) .. ":" .. tostring(s.marzban_user)
end

local function get_admin_token(s)
  local cache_key = token_cache_key(s)
  local cached = cache.get(cache_key)
  if cached and cached ~= "" then
    return cached
  end

  local body_str = http.urlencode({
    username = tostring(s.marzban_user),
    password = tostring(s.marzban_pass),
    grant_type = "password",
  })

  local resp = http({
    url = panel_url(s) .. "/api/admin/token",
    method = "POST",
    headers = { ["Content-Type"] = "application/x-www-form-urlencoded" },
    body = body_str,
    timeout = 10,
  })

  if not resp.ok or resp.status ~= 200 then
    error("Marzban auth failed (status " .. tostring(resp.status) .. "): " .. tostring(resp.body))
  end

  local data = json.decode(resp.body) or {}
  local token = data.access_token
  if not token then
    error("Marzban auth failed: access_token not found in response")
  end

  cache.set(cache_key, token, 1800)
  return token
end

local function marzban_request(s, method, path, body_tbl)
  local token = get_admin_token(s)
  local req = {
    url = panel_url(s) .. path,
    method = method,
    headers = auth_headers(token),
    timeout = 15,
  }
  if body_tbl then
    req.body = json.encode(body_tbl)
  end

  local resp = http(req)
  if resp.status == 401 then
    cache.del(token_cache_key(s))
    req.headers = auth_headers(get_admin_token(s))
    resp = http(req)
  end
  return resp
end

local function vless_inbounds(s, token)
  local resp = http({
    url = panel_url(s) .. "/api/inbounds",
    method = "GET",
    headers = auth_headers(token),
    timeout = 15,
  })
  local tags = {}
  if resp.ok and resp.status == 200 then
    local data = json.decode(resp.body) or {}
    for _, inbound in ipairs(data.vless or {}) do
      if inbound.tag then
        tags[#tags + 1] = inbound.tag
      end
    end
  end
  return tags
end

local function format_output(user_data, username, exp, base_url)
  local sub = user_data.subscription_url or ""
  if sub ~= "" and not sub:match("^https?://") then
    sub = tostring(base_url or ""):gsub("/+$", "") .. "/" .. sub:gsub("^/+", "")
  end
  return {
    public = {
      subscription_url = sub,
      subscription = sub,
      username = username,
      node_type = "VLESS",
    },
    private = {
      username = username,
      marzban_status = user_data.status or "active",
      data_limit = user_data.data_limit,
    },
    state = "active",
    expires_at = (exp and exp > 0) and exp or nil,
  }
end

local function with_action_cache(ctx, fn)
  local key = ctx.idempotency_key and ("marzban:action:" .. tostring(ctx.idempotency_key)) or nil
  if key then
    local cached = cache.get(key)
    if cached and cached ~= "" then
      local ok, saved = pcall(json.decode, cached)
      if ok and type(saved) == "table" then
        return saved
      end
    end
  end
  local result = fn()
  if key and result then
    pcall(function() cache.set(key, json.encode(result), 86400) end)
  end
  return result
end

local function do_create(ctx)
  local s = get_settings(ctx)
  local username = resolve_username(ctx)
  local token = get_admin_token(s)
  local exp = calc_expire_ts(ctx)
  local inbounds = vless_inbounds(s, token)

  local payload = {
    username = username,
    status = "active",
    expire = (exp > 0) and exp or 0,
    data_limit = data_limit_bytes(s),
    data_limit_reset_strategy = s.reset_strategy or "no_reset",
    proxies = { vless = { flow = "" } },
    inbounds = { vless = inbounds },
    note = "SaviorBill: " .. tostring((ctx.user or {}).login or ""),
  }

  local resp = marzban_request(s, "POST", "/api/user", payload)
  if resp.status == 409 then
    -- The user may already exist after a partially successful attempt.
    local existing = marzban_request(s, "GET", "/api/user/" .. http.urlencode(username))
    if existing.ok and existing.status == 200 then
      local data = json.decode(existing.body) or {}
      return format_output(data, username, exp, panel_url(s))
    end
  end
  if not resp.ok or (resp.status ~= 200 and resp.status ~= 201) then
    error("Marzban user creation error (" .. tostring(resp.status) .. "): " .. tostring(resp.body))
  end

  local user_data = json.decode(resp.body) or {}
  local out = format_output(user_data, username, exp, panel_url(s))
  log.info("marzban user created", username)
  return out
end

local function do_update(ctx)
  local s = get_settings(ctx)
  local username = resolve_username(ctx)
  local exp = calc_expire_ts(ctx)
  local token = get_admin_token(s)
  local payload = {
    status = "active",
    expire = (exp > 0) and exp or 0,
    data_limit = data_limit_bytes(s),
    data_limit_reset_strategy = s.reset_strategy or "no_reset",
    proxies = { vless = { flow = "" } },
    inbounds = { vless = vless_inbounds(s, token) },
  }
  local resp = marzban_request(s, "PUT", "/api/user/" .. http.urlencode(username), payload)
  if not resp.ok or resp.status ~= 200 then
    error("Marzban update error (" .. tostring(resp.status) .. "): " .. tostring(resp.body))
  end
  local user_data = json.decode(resp.body) or {}
  return format_output(user_data, username, exp, panel_url(s))
end

local function do_set_status(ctx, new_state, enabled)
  local s = get_settings(ctx)
  local username = resolve_username(ctx)
  local resp = marzban_request(s, "PUT", "/api/user/" .. http.urlencode(username), {
    status = enabled and "active" or "disabled",
  })
  if not resp.ok or resp.status ~= 200 then
    error("Marzban status update error (" .. tostring(resp.status) .. "): " .. tostring(resp.body))
  end
  local out = {
    public = { username = username },
    private = { username = username, marzban_status = enabled and "active" or "disabled" },
    state = new_state,
  }
  if enabled then
    local current = tonumber(((ctx.user or {}).service or {}).expires_at)
    if current and current > 0 then
      out.expires_at = current
    end
  end
  return out
end

local function do_delete(ctx)
  local s = get_settings(ctx)
  local username = resolve_username(ctx)
  local resp = marzban_request(s, "DELETE", "/api/user/" .. http.urlencode(username))
  if resp.status == 404 or (resp.ok and (resp.status == 200 or resp.status == 204)) then
    return {
      public = {},
      private = { username = username, marzban_status = "removed", deleted = true },
      state = "stopped",
    }
  end
  error("Marzban delete error (" .. tostring(resp.status) .. "): " .. tostring(resp.body))
end

function M.handle(ctx)
  local act = ctx.action or "create"
  local s = get_settings(ctx)
  local username = resolve_username(ctx)

  if is_mock(s) then
    if act == "create" or act == "renew" or act == "reconfigure" or act == "upgrade" then
      local exp = calc_expire_ts(ctx)
      local domain = (s.marzban_domain and s.marzban_domain ~= "" and s.marzban_domain ~= "mock")
        and tostring(s.marzban_domain):gsub("^https?://", ""):gsub("/+$", "")
        or "mock-vless.saviorbill.com"
      local sub_url = string.format("https://%s/sub/%s", domain, gen_random_suffix(username, 24))
      return {
        public = {
          subscription_url = sub_url,
          subscription = sub_url,
          username = username,
          node_type = "VLESS",
        },
        private = {
          username = username,
          marzban_status = "active",
          data_limit = data_limit_bytes(s),
          is_mock = true,
        },
        state = "active",
        expires_at = (exp and exp > 0) and exp or nil,
      }
    elseif act == "freeze" then
      return {
        public = { username = username },
        private = { username = username, marzban_status = "disabled", is_mock = true },
        state = "frozen",
      }
    elseif act == "unfreeze" or act == "start" then
      local current = tonumber(((ctx.user or {}).service or {}).expires_at)
      return {
        public = { username = username },
        private = { username = username, marzban_status = "active", is_mock = true },
        state = "active",
        expires_at = (current and current > 0) and current or nil,
      }
    elseif act == "stop" or act == "delete" then
      return {
        public = {},
        private = { username = username, marzban_status = act == "delete" and "removed" or "disabled", is_mock = true },
        state = "stopped",
      }
    end
    error("Unsupported service action: " .. tostring(act))
  end

  assert(s.marzban_domain and s.marzban_user and s.marzban_pass,
    "Missing required Marzban panel credentials (marzban_domain/marzban_user/marzban_pass)")

  if act == "create" then
    return with_action_cache(ctx, function() return do_create(ctx) end)
  elseif act == "renew" or act == "reconfigure" or act == "upgrade" then
    return with_action_cache(ctx, function() return do_update(ctx) end)
  elseif act == "freeze" then
    return with_action_cache(ctx, function() return do_set_status(ctx, "frozen", false) end)
  elseif act == "unfreeze" or act == "start" then
    return with_action_cache(ctx, function() return do_set_status(ctx, "active", true) end)
  elseif act == "stop" then
    return with_action_cache(ctx, function() return do_set_status(ctx, "stopped", false) end)
  elseif act == "delete" then
    return with_action_cache(ctx, function() return do_delete(ctx) end)
  end
  error("Unsupported service action: " .. tostring(act))
end

return M
