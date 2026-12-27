'use strict';

const COOKIE_NAME = 'dogdays_google_refresh';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const REVOKE_URL = 'https://oauth2.googleapis.com/revoke';
const COOKIE_MAX_AGE = 60 * 60 * 24 * 180;

function header(req, name) {
  const headers = req.headers || {};
  const key = Object.keys(headers).find(item => item.toLowerCase() === name.toLowerCase());
  return key ? headers[key] : '';
}

function parseCookies(req) {
  if (req.cookies && typeof req.cookies === 'object' && Object.keys(req.cookies).length) return req.cookies;
  const out = {};
  String(header(req, 'cookie') || '').split(';').forEach(part => {
    const index = part.indexOf('=');
    if (index === -1) return;
    const key = part.slice(0, index).trim();
    const value = part.slice(index + 1).trim();
    if (key) out[key] = decodeURIComponent(value);
  });
  return out;
}

function requestOrigin(req) {
  const origin = String(header(req, 'origin') || '').trim().replace(/\/$/, '');
  if (origin) return origin;
  const proto = String(header(req, 'x-forwarded-proto') || 'https').split(',')[0].trim() || 'https';
  const host = String(header(req, 'x-forwarded-host') || header(req, 'host') || '').split(',')[0].trim();
  return host ? proto + '://' + host : '';
}

function isSecureRequest(req) {
  const proto = String(header(req, 'x-forwarded-proto') || '').split(',')[0].trim();
  if (proto) return proto === 'https';
  return requestOrigin(req).startsWith('https://');
}

function readBody(req) {
  const body = req.body;
  if (!body) return {};
  if (typeof body === 'string') {
    try { return JSON.parse(body); } catch {
      return Object.fromEntries(new URLSearchParams(body));
    }
  }
  return body;
}

function clientCreds() {
  return {
    clientId: String(process.env.GOOGLE_CLIENT_ID || '').trim(),
    clientSecret: String(process.env.GOOGLE_CLIENT_SECRET || '').trim()
  };
}

function setRefreshCookie(res, req, value, maxAge) {
  const parts = [
    COOKIE_NAME + '=' + encodeURIComponent(value || ''),
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    'Max-Age=' + maxAge
  ];
  if (isSecureRequest(req)) parts.push('Secure');
  res.setHeader('Set-Cookie', parts.join('; '));
}

function assertBrowserPost(req, res) {
  if ((req.method || 'GET') !== 'POST') {
    res.status(405).json({error: 'Метод не поддерживается.'});
    return false;
  }
  if (String(header(req, 'x-requested-with') || '').toLowerCase() !== 'xmlhttprequest') {
    res.status(403).json({error: 'Некорректный запрос.'});
    return false;
  }
  const origin = String(header(req, 'origin') || '').trim();
  const host = String(header(req, 'x-forwarded-host') || header(req, 'host') || '').split(',')[0].trim();
  if (origin) {
    try {
      if (new URL(origin).host !== host) {
        res.status(403).json({error: 'Некорректный запрос.'});
        return false;
      }
    } catch {
      res.status(403).json({error: 'Некорректный запрос.'});
      return false;
    }
  }
  return true;
}

async function googleForm(fetchImpl, url, params) {
  const response = await fetchImpl(url, {
    method: 'POST',
    headers: {'Content-Type': 'application/x-www-form-urlencoded'},
    body: new URLSearchParams(params).toString()
  });
  const data = await response.json();
  return {response, data};
}

async function handleCode(req, res, opts = {}) {
  if (!assertBrowserPost(req, res)) return;
  const {clientId, clientSecret} = clientCreds();
  if (!clientId || !clientSecret) {
    res.status(500).json({error: 'Подключение Google Таблицы пока недоступно.'});
    return;
  }
  const code = String(readBody(req).code || '').trim();
  if (!code) {
    res.status(400).json({error: 'Не удалось подключить Google.'});
    return;
  }
  const fetchImpl = opts.fetchImpl || fetch;
  let response;
  let data;
  try {
    ({response, data} = await googleForm(fetchImpl, TOKEN_URL, {
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: requestOrigin(req),
      grant_type: 'authorization_code'
    }));
  } catch {
    res.status(502).json({error: 'Не удалось подключить Google.'});
    return;
  }
  if (!response.ok || !data.access_token) {
    res.status(400).json({error: data.error_description || data.error || 'Не удалось подключить Google.'});
    return;
  }
  if (!data.refresh_token) {
    res.status(400).json({error: 'Google не выдал долгий доступ. Отзовите доступ приложения в аккаунте Google и подключите таблицу снова.'});
    return;
  }
  setRefreshCookie(res, req, data.refresh_token, COOKIE_MAX_AGE);
  res.status(200).json({access_token: data.access_token, expires_in: data.expires_in || 3600});
}

async function handleToken(req, res, opts = {}) {
  if (!assertBrowserPost(req, res)) return;
  const {clientId, clientSecret} = clientCreds();
  if (!clientId || !clientSecret) {
    res.status(500).json({error: 'Подключение Google Таблицы пока недоступно.'});
    return;
  }
  const refreshToken = String(parseCookies(req)[COOKIE_NAME] || '').trim();
  if (!refreshToken) {
    res.status(401).json({error: 'Нужно снова подключить Google Таблицу.'});
    return;
  }
  const fetchImpl = opts.fetchImpl || fetch;
  let response;
  let data;
  try {
    ({response, data} = await googleForm(fetchImpl, TOKEN_URL, {
      refresh_token: refreshToken,
      client_id: clientId,
      client_secret: clientSecret,
      grant_type: 'refresh_token'
    }));
  } catch {
    res.status(502).json({error: 'Не удалось обновить доступ Google.'});
    return;
  }
  if (!response.ok || !data.access_token) {
    setRefreshCookie(res, req, '', 0);
    res.status(401).json({error: 'Нужно снова подключить Google Таблицу.'});
    return;
  }
  if (data.refresh_token) setRefreshCookie(res, req, data.refresh_token, COOKIE_MAX_AGE);
  res.status(200).json({access_token: data.access_token, expires_in: data.expires_in || 3600});
}

async function handleDisconnect(req, res, opts = {}) {
  if (!assertBrowserPost(req, res)) return;
  const refreshToken = String(parseCookies(req)[COOKIE_NAME] || '').trim();
  const fetchImpl = opts.fetchImpl || fetch;
  if (refreshToken) {
    try {
      await fetchImpl(REVOKE_URL, {
        method: 'POST',
        headers: {'Content-Type': 'application/x-www-form-urlencoded'},
        body: new URLSearchParams({token: refreshToken}).toString()
      });
    } catch {}
  }
  setRefreshCookie(res, req, '', 0);
  res.status(200).json({ok: true});
}

module.exports = {
  COOKIE_NAME,
  handleCode,
  handleToken,
  handleDisconnect
};
