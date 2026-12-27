'use strict';
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else Object.assign(root, api);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  const sheetApi = typeof module === 'object' && module.exports ? require('./sheet.js') : root;
  const SCOPE = 'https://www.googleapis.com/auth/drive.file';
  const TOKEN_KEY = 'dog-days:google-token';
  const SHEET_KEY = 'dog-days:spreadsheet';
  const CONNECTED_KEY = 'dog-days:google-connected';

  function readLocal(key, fallback) {
    try {
      const store = root.localStorage;
      if (!store) return fallback;
      const v = store.getItem(key);
      return v === null ? fallback : JSON.parse(v);
    } catch {
      return fallback;
    }
  }
  function writeLocal(key, value) {
    try { root.localStorage?.setItem(key, JSON.stringify(value)); } catch {}
  }

  function clientId() {
    return String(root.DOG_DAYS_CONFIG?.googleClientId || '').trim();
  }

  function spreadsheetUrl(id) {
    return id ? 'https://docs.google.com/spreadsheets/d/' + id : '';
  }

  async function apiFetch(fetchImpl, token, url, options = {}) {
    const headers = Object.assign({Authorization: 'Bearer ' + token}, options.headers || {});
    if (options.body && !headers['Content-Type']) headers['Content-Type'] = 'application/json';
    const response = await fetchImpl(url, {...options, headers});
    const text = await response.text();
    const data = text ? JSON.parse(text) : {};
    if (!response.ok) {
      const err = new Error(data.error?.message || ('Google API ' + response.status));
      err.status = response.status;
      throw err;
    }
    return data;
  }

  function driveQueryValue(value) {
    return String(value || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'");
  }

  function createSheetsClient({fetchImpl, getToken}) {
    const fetchFn = fetchImpl || root.fetch.bind(root);
    return {
      async findSpreadsheet(title) {
        const token = await getToken();
        const name = title || 'Собачьи дни';
        const params = new URLSearchParams({
          q: "mimeType = 'application/vnd.google-apps.spreadsheet' and name = '" + driveQueryValue(name) + "' and trashed = false",
          orderBy: 'modifiedTime desc',
          pageSize: '20',
          fields: 'files(id,name,modifiedTime)',
          spaces: 'drive'
        });
        const data = await apiFetch(fetchFn, token, 'https://www.googleapis.com/drive/v3/files?' + params.toString());
        const files = [...(data.files || [])].sort((a, b) => String(b.modifiedTime || '').localeCompare(String(a.modifiedTime || '')));
        const match = files[0];
        if (!match?.id) return null;
        return {spreadsheetId: match.id, spreadsheetUrl: spreadsheetUrl(match.id)};
      },
      async createSpreadsheet(title) {
        const token = await getToken();
        return apiFetch(fetchFn, token, 'https://sheets.googleapis.com/v4/spreadsheets', {
          method: 'POST',
          body: JSON.stringify({
            properties: {title: title || 'Собачьи дни'},
            sheets: [
              {properties: {title: 'days'}},
              {properties: {title: 'questions'}},
              {properties: {title: 'settings'}}
            ]
          })
        });
      },
      async readSpreadsheet(spreadsheetId) {
        const token = await getToken();
        const params = new URLSearchParams();
        params.append('ranges', 'days');
        params.append('ranges', 'questions');
        params.append('ranges', 'settings');
        params.set('valueRenderOption', 'UNFORMATTED_VALUE');
        params.set('dateTimeRenderOption', 'FORMATTED_STRING');
        const data = await apiFetch(fetchFn, token, 'https://sheets.googleapis.com/v4/spreadsheets/' + spreadsheetId + '/values:batchGet?' + params.toString());
        const ranges = data.valueRanges || [];
        const questionsValues = ranges[1]?.values || [];
        const questions = sheetApi.rowsToQuestions(questionsValues);
        const daysValues = ranges[0]?.values || [];
        return {
          days: sheetApi.rowsToDays(daysValues, questions),
          questions,
          questionsValues,
          settings: sheetApi.rowsToSettings(ranges[2]?.values || []),
          daysValues
        };
      },
      async writeSpreadsheet(spreadsheetId, snapshot) {
        const token = await getToken();
        const days = sheetApi.daysToRows(snapshot.days || [], snapshot.questions || []);
        const questions = sheetApi.questionsToRows(snapshot.questions || []);
        const settings = sheetApi.settingsToRows(snapshot.settings || {schema_version: sheetApi.SCHEMA_VERSION});
        await apiFetch(fetchFn, token, 'https://sheets.googleapis.com/v4/spreadsheets/' + spreadsheetId + '/values/days!A:ZZ:clear', {method: 'POST', body: '{}'});
        await apiFetch(fetchFn, token, 'https://sheets.googleapis.com/v4/spreadsheets/' + spreadsheetId + '/values/questions!A:ZZ:clear', {method: 'POST', body: '{}'});
        await apiFetch(fetchFn, token, 'https://sheets.googleapis.com/v4/spreadsheets/' + spreadsheetId + '/values/settings!A:ZZ:clear', {method: 'POST', body: '{}'});
        return apiFetch(fetchFn, token, 'https://sheets.googleapis.com/v4/spreadsheets/' + spreadsheetId + '/values:batchUpdate', {
          method: 'POST',
          body: JSON.stringify({
            valueInputOption: 'RAW',
            data: [
              {range: 'days!A1', majorDimension: 'ROWS', values: days},
              {range: 'questions!A1', majorDimension: 'ROWS', values: questions},
              {range: 'settings!A1', majorDimension: 'ROWS', values: settings}
            ]
          })
        });
      }
    };
  }

  let tokenClient = null;
  let tokenClientId = '';
  let gisPromise = null;
  let pendingReject = null;
  const GIS_SRC = 'https://accounts.google.com/gsi/client';
  const POPUP_FAILED = 'Не удалось открыть окно входа Google.';

  function gisReady() {
    return !!root.google?.accounts?.oauth2;
  }

  function loadGis() {
    if (gisReady()) return Promise.resolve();
    if (gisPromise) return gisPromise;
    gisPromise = new Promise((ok, fail) => {
      const done = () => gisReady() ? ok() : fail(new Error('Не удалось загрузить вход Google.'));
      const existing = root.document?.querySelector?.('script[src="' + GIS_SRC + '"]');
      if (existing) {
        existing.addEventListener('load', done);
        existing.addEventListener('error', () => fail(new Error('Не удалось загрузить вход Google.')));
        if (gisReady()) ok();
        return;
      }
      const script = root.document.createElement('script');
      script.src = GIS_SRC;
      script.async = true;
      script.onload = done;
      script.onerror = () => fail(new Error('Не удалось загрузить вход Google.'));
      root.document.head.append(script);
    });
    return gisPromise;
  }

  function rejectPendingGis(err) {
    if (!pendingReject) return;
    const reject = pendingReject;
    pendingReject = null;
    if (err?.type === 'popup_failed_to_open') reject(new Error(POPUP_FAILED));
    else if (err?.type === 'popup_closed') reject(new Error('Вход Google отменён.'));
    else reject(new Error('Не удалось подключить Google.'));
  }

  function currentToken() {
    const saved = readLocal(TOKEN_KEY, null);
    if (!saved?.access_token || !saved.expires_at) return null;
    if (Date.now() > saved.expires_at - 30000) return null;
    return saved.access_token;
  }

  function saveToken(response) {
    writeLocal(TOKEN_KEY, {
      access_token: response.access_token,
      expires_at: Date.now() + Number(response.expires_in || 3600) * 1000
    });
    writeLocal(CONNECTED_KEY, true);
  }

  function ensureTokenClient() {
    const id = clientId();
    if (!id) throw new Error('Подключение Google Таблицы пока недоступно.');
    if (!gisReady()) throw new Error('Вход Google ещё загружается. Нажмите ещё раз.');
    if (!tokenClient || tokenClientId !== id) {
      tokenClient = root.google.accounts.oauth2.initTokenClient({
        client_id: id,
        scope: SCOPE,
        callback: () => {},
        error_callback: rejectPendingGis
      });
      tokenClientId = id;
    }
    return tokenClient;
  }

  function requestAccessToken(interactive) {
    return new Promise((resolve, reject) => {
      try {
        const existing = currentToken();
        if (existing) return resolve(existing);
        const client = ensureTokenClient();
        pendingReject = reject;
        client.callback = response => {
          pendingReject = null;
          if (response.error) reject(new Error(response.error_description || response.error));
          else {
            saveToken(response);
            resolve(response.access_token);
          }
        };
        client.requestAccessToken({prompt: interactive ? 'consent' : ''});
      } catch (e) {
        pendingReject = null;
        reject(e);
      }
    });
  }

  function googleStatus() {
    const sheet = readLocal(SHEET_KEY, null);
    return {
      configured: !!clientId(),
      connected: !!readLocal(CONNECTED_KEY, false),
      spreadsheetId: sheet?.spreadsheetId || '',
      spreadsheetUrl: sheet?.spreadsheetUrl || spreadsheetUrl(sheet?.spreadsheetId),
      hasToken: !!currentToken()
    };
  }

  async function connectGoogle() {
    await requestAccessToken(true);
    return googleStatus();
  }

  async function disconnectGoogle() {
    const token = currentToken();
    writeLocal(TOKEN_KEY, null);
    writeLocal(CONNECTED_KEY, false);
    writeLocal(SHEET_KEY, null);
    if (token && root.google?.accounts?.oauth2?.revoke) {
      await new Promise(ok => root.google.accounts.oauth2.revoke(token, ok));
    }
  }

  async function syncWithGoogle({store, questions, questionsDirty = false, settings, interactive = false, onRemotePrefs} = {}) {
    if (!clientId()) return {ok: false, reason: 'no-client-id'};
    if (!readLocal(CONNECTED_KEY, false) && !interactive) return {ok: false, reason: 'disconnected'};
    if (root.navigator && root.navigator.onLine === false) return {ok: false, reason: 'offline'};
    const token = await requestAccessToken(interactive);
    const client = createSheetsClient({getToken: async () => token});
    let sheet = readLocal(SHEET_KEY, null);
    if (!sheet?.spreadsheetId) {
      const title = settings?.name || 'Собачьи дни';
      const found = await client.findSpreadsheet(title);
      if (found?.spreadsheetId) sheet = found;
      else {
        const created = await client.createSpreadsheet(title);
        sheet = {spreadsheetId: created.spreadsheetId, spreadsheetUrl: created.spreadsheetUrl || spreadsheetUrl(created.spreadsheetId)};
      }
      writeLocal(SHEET_KEY, sheet);
    }
    const remote = await client.readSpreadsheet(sheet.spreadsheetId);
    const remoteDataRows = (remote.daysValues || []).slice(1).filter(row => Array.isArray(row) && row.some(cell => String(cell ?? '').trim() !== ''));
    if (remoteDataRows.length && !(remote.days || []).length) {
      throw new Error('Не удалось прочитать даты из таблицы.');
    }
    const local = await store.loadDays();
    const pending = await store.pendingDeletes();
    const merged = sheetApi.mergeDays(local, remote.days, pending);
    let mergedQuestions = questions || remote.questions || [];
    if (!questionsDirty) {
      const parsedQuestions = sheetApi.parseQuestionsSheet(remote.questionsValues || []);
      if (!parsedQuestions.empty) mergedQuestions = parsedQuestions.questions;
    }
    if (remote.settings?.name && onRemotePrefs) onRemotePrefs({name: remote.settings.name, cards: mergedQuestions});
    await client.writeSpreadsheet(sheet.spreadsheetId, {
      days: merged.map(e => ({...e, dirty: false})),
      questions: mergedQuestions,
      settings: {name: settings?.name || remote.settings?.name || 'Собачьи дни', schema_version: sheetApi.SCHEMA_VERSION}
    });
    await store.replaceDays(merged.map(e => ({...e, dirty: false})));
    await store.clearPendingDeletes();
    return {ok: true, spreadsheetId: sheet.spreadsheetId, spreadsheetUrl: sheet.spreadsheetUrl, days: await store.loadDays(), questions: mergedQuestions};
  }

  return {
    SCOPE,
    createSheetsClient,
    clientId,
    googleStatus,
    connectGoogle,
    disconnectGoogle,
    syncWithGoogle,
    requestAccessToken,
    spreadsheetUrl,
    loadGis
  };
  if (root.document) loadGis().catch(() => {});
});
