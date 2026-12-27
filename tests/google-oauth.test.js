'use strict';
const {describe, it, beforeEach} = require('node:test');
const assert = require('node:assert/strict');
const {handleCode, handleToken, handleDisconnect, COOKIE_NAME} = require('../lib/google-oauth.js');

function mockRes() {
  return {
    statusCode: 200,
    headers: {},
    body: null,
    status(code) { this.statusCode = code; return this; },
    json(obj) { this.body = obj; return this; },
    setHeader(key, value) { this.headers[key] = value; },
    getHeader(key) { return this.headers[key]; }
  };
}

function cookieValue(header) {
  const match = String(header || '').match(new RegExp('(?:^|,\\s*)' + COOKIE_NAME + '=([^;]+)'));
  return match ? decodeURIComponent(match[1]) : '';
}

describe('google oauth api', () => {
  const env = {
    GOOGLE_CLIENT_ID: 'client.apps.googleusercontent.com',
    GOOGLE_CLIENT_SECRET: 'secret-1'
  };

  beforeEach(() => {
    process.env.GOOGLE_CLIENT_ID = env.GOOGLE_CLIENT_ID;
    process.env.GOOGLE_CLIENT_SECRET = env.GOOGLE_CLIENT_SECRET;
  });

  it('rejects a code exchange without the popup CSRF header', async () => {
    const res = mockRes();
    await handleCode({
      method: 'POST',
      headers: {origin: 'https://dogsday.vercel.app', host: 'dogsday.vercel.app'},
      body: {code: 'abc'}
    }, res, {fetchImpl: async () => { throw new Error('should not call Google'); }});
    assert.equal(res.statusCode, 403);
  });

  it('exchanges the auth code, stores the refresh token in an HttpOnly cookie, and returns only the access token', async () => {
    const calls = [];
    const res = mockRes();
    await handleCode({
      method: 'POST',
      headers: {
        origin: 'https://dogsday.vercel.app',
        host: 'dogsday.vercel.app',
        'x-requested-with': 'XmlHttpRequest',
        'x-forwarded-proto': 'https'
      },
      body: {code: 'auth-code-1'}
    }, res, {
      fetchImpl: async (url, options = {}) => {
        calls.push({url: String(url), body: String(options.body || '')});
        return {
          ok: true,
          status: 200,
          json: async () => ({access_token: 'access-1', expires_in: 3599, refresh_token: 'refresh-1'})
        };
      }
    });
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.access_token, 'access-1');
    assert.equal(res.body.refresh_token, undefined);
    assert.equal(calls[0].url, 'https://oauth2.googleapis.com/token');
    assert.match(calls[0].body, /grant_type=authorization_code/);
    assert.match(calls[0].body, /code=auth-code-1/);
    assert.match(calls[0].body, /redirect_uri=https%3A%2F%2Fdogsday.vercel.app/);
    assert.match(calls[0].body, /client_secret=secret-1/);
    const setCookie = String(res.headers['Set-Cookie'] || '');
    assert.match(setCookie, new RegExp(COOKIE_NAME + '='));
    assert.match(setCookie, /HttpOnly/);
    assert.match(setCookie, /Secure/);
    assert.match(setCookie, /SameSite=Lax/);
    assert.equal(cookieValue(setCookie), 'refresh-1');
  });

  it('refreshes an access token from the HttpOnly cookie', async () => {
    const calls = [];
    const res = mockRes();
    await handleToken({
      method: 'POST',
      headers: {
        origin: 'https://dogsday.vercel.app',
        host: 'dogsday.vercel.app',
        'x-requested-with': 'XmlHttpRequest',
        cookie: COOKIE_NAME + '=refresh-1'
      },
      cookies: {[COOKIE_NAME]: 'refresh-1'},
      body: {}
    }, res, {
      fetchImpl: async (url, options = {}) => {
        calls.push({url: String(url), body: String(options.body || '')});
        return {
          ok: true,
          status: 200,
          json: async () => ({access_token: 'access-2', expires_in: 3599})
        };
      }
    });
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.access_token, 'access-2');
    assert.equal(res.body.refresh_token, undefined);
    assert.match(calls[0].body, /grant_type=refresh_token/);
    assert.match(calls[0].body, /refresh_token=refresh-1/);
  });

  it('asks to reconnect when the refresh cookie is missing', async () => {
    const res = mockRes();
    await handleToken({
      method: 'POST',
      headers: {
        origin: 'https://dogsday.vercel.app',
        host: 'dogsday.vercel.app',
        'x-requested-with': 'XmlHttpRequest'
      },
      cookies: {},
      body: {}
    }, res, {fetchImpl: async () => { throw new Error('should not call Google'); }});
    assert.equal(res.statusCode, 401);
    assert.equal(res.body.error, 'Нужно снова подключить Google Таблицу.');
  });

  it('clears the refresh cookie on disconnect', async () => {
    const res = mockRes();
    await handleDisconnect({
      method: 'POST',
      headers: {
        origin: 'https://dogsday.vercel.app',
        host: 'dogsday.vercel.app',
        'x-requested-with': 'XmlHttpRequest',
        cookie: COOKIE_NAME + '=refresh-1'
      },
      cookies: {[COOKIE_NAME]: 'refresh-1'},
      body: {}
    }, res, {
      fetchImpl: async () => ({ok: true, status: 200, json: async () => ({})})
    });
    assert.equal(res.statusCode, 200);
    const setCookie = String(res.headers['Set-Cookie'] || '');
    assert.match(setCookie, new RegExp(COOKIE_NAME + '='));
    assert.match(setCookie, /Max-Age=0/);
  });
});
