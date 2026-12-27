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

  function columnLetter(index) {
    let n = Number(index) + 1;
    let out = '';
    while (n > 0) {
      const rem = (n - 1) % 26;
      out = String.fromCharCode(65 + rem) + out;
      n = Math.floor((n - 1) / 26);
    }
    return out;
  }

  function knownDayColumns(header) {
    return (header || []).map((name, index) => ({name, index})).filter(item => item.name === 'date' || item.name === 'note' || item.name === 'updated_at' || String(item.name).startsWith('q_'));
  }

  function knownDayValues(values, header) {
    return knownDayColumns(header).map(item => values?.[item.index] ?? '');
  }

  function dayRowRange(row, header) {
    const known = knownDayColumns(header);
    const start = known.length ? known[0].index : 0;
    const end = known.length ? known[known.length - 1].index : 0;
    return 'days!' + columnLetter(start) + row + ':' + columnLetter(end) + row;
  }

  function dayRowUpdates(row, values, header) {
    const known = knownDayColumns(header);
    const contiguous = known.every((item, i) => item.index === i);
    if (contiguous) return [{range: dayRowRange(row, header), majorDimension: 'ROWS', values: [knownDayValues(values, header)]}];
    return known.map(item => ({range: 'days!' + columnLetter(item.index) + row, majorDimension: 'ROWS', values: [[values?.[item.index] ?? '']]}));
  }

  function alignedDayValues(values, header) {
    return (header || []).map((_, index) => values?.[index] ?? '');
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
        const settingsValues = ranges[2]?.values || [];
        return {
          days: sheetApi.rowsToDays(daysValues, questions),
          questions,
          questionsValues,
          settings: sheetApi.rowsToSettings(settingsValues),
          daysValues,
          settingsValues
        };
      },
      async readDaysValues(spreadsheetId) {
        const token = await getToken();
        const params = new URLSearchParams();
        params.append('ranges', 'days');
        params.set('valueRenderOption', 'UNFORMATTED_VALUE');
        params.set('dateTimeRenderOption', 'FORMATTED_STRING');
        const data = await apiFetch(fetchFn, token, 'https://sheets.googleapis.com/v4/spreadsheets/' + spreadsheetId + '/values:batchGet?' + params.toString());
        return data.valueRanges?.[0]?.values || [];
      },
      async patchSpreadsheet(spreadsheetId, remote, snapshot) {
        const token = await getToken();
        const daysDelta = sheetApi.diffDays(remote.daysValues || [], snapshot.days || [], snapshot.questions || []);
        const questionsDelta = sheetApi.diffQuestions(remote.questionsValues || [], snapshot.questions || []);
        const settingsDelta = sheetApi.diffSettings(remote.settingsValues || [], snapshot.settings || {schema_version: sheetApi.SCHEMA_VERSION});
        const data = [];
        const appends = [];
        const deletes = [];

        if (daysDelta.empty) {
          data.push({range: 'days!A1', majorDimension: 'ROWS', values: sheetApi.daysToRows(snapshot.days || [], snapshot.questions || [])});
        } else {
          const currentHeader = (remote.daysValues?.[0] || []).map(v => String(v ?? '').trim());
          daysDelta.addedColumns.forEach((column, i) => {
            const col = columnLetter(currentHeader.length + i);
            data.push({range: 'days!' + col + '1', majorDimension: 'ROWS', values: [[column]]});
          });
          for (const write of daysDelta.columnWrites || []) {
            const col = columnLetter(currentHeader.length + daysDelta.addedColumns.indexOf(write.column));
            for (const cell of write.cells) {
              data.push({range: 'days!' + col + cell.row, majorDimension: 'ROWS', values: [[cell.value]]});
            }
          }
          for (const update of daysDelta.updates) {
            data.push(...dayRowUpdates(update.row, update.values, daysDelta.header));
          }
          deletes.push(...daysDelta.deletes.map(row => ({sheet: 'days', row})));
        }

        if (questionsDelta.empty) {
          data.push({range: 'questions!A1', majorDimension: 'ROWS', values: sheetApi.questionsToRows(snapshot.questions || [])});
        } else {
          for (const update of questionsDelta.updates) {
            data.push({range: 'questions!A' + update.row + ':E' + update.row, majorDimension: 'ROWS', values: [update.values]});
          }
          if (questionsDelta.appends.length) appends.push({range: 'questions!A1', values: questionsDelta.appends});
          deletes.push(...questionsDelta.deletes.map(row => ({sheet: 'questions', row})));
        }

        if (settingsDelta.empty) {
          data.push({range: 'settings!A1', majorDimension: 'ROWS', values: settingsDelta.values});
        } else {
          for (const update of settingsDelta.updates) {
            data.push({range: 'settings!A' + update.row + ':B' + update.row, majorDimension: 'ROWS', values: [update.values]});
          }
        }

        if (data.length) {
          await apiFetch(fetchFn, token, 'https://sheets.googleapis.com/v4/spreadsheets/' + spreadsheetId + '/values:batchUpdate', {
            method: 'POST',
            body: JSON.stringify({valueInputOption: 'RAW', data})
          });
        }
        for (const item of appends) {
          await apiFetch(fetchFn, token, 'https://sheets.googleapis.com/v4/spreadsheets/' + spreadsheetId + '/values/' + item.range + ':append?valueInputOption=RAW&insertDataOption=INSERT_ROWS', {
            method: 'POST',
            body: JSON.stringify({majorDimension: 'ROWS', values: item.values})
          });
        }
        if (deletes.length) {
          const meta = await apiFetch(fetchFn, token, 'https://sheets.googleapis.com/v4/spreadsheets/' + spreadsheetId + '?fields=sheets.properties');
          const ids = Object.fromEntries((meta.sheets || []).map(item => [item.properties?.title, item.properties?.sheetId]));
          const requests = deletes
            .slice()
            .sort((a, b) => b.row - a.row)
            .map(item => ({
              deleteDimension: {
                range: {
                  sheetId: ids[item.sheet],
                  dimension: 'ROWS',
                  startIndex: item.row - 1,
                  endIndex: item.row
                }
              }
            }));
          await apiFetch(fetchFn, token, 'https://sheets.googleapis.com/v4/spreadsheets/' + spreadsheetId + ':batchUpdate', {
            method: 'POST',
            body: JSON.stringify({requests})
          });
        }
        if (!daysDelta.empty) {
          let currentDays = remote.daysValues || [];
          if (daysDelta.deletes.length) currentDays = await this.readDaysValues(spreadsheetId);
          const orderedNow = !sheetApi.daysSheetNeedsReorder(currentDays);
          if (orderedNow && daysDelta.appends.length) {
            const meta = await apiFetch(fetchFn, token, 'https://sheets.googleapis.com/v4/spreadsheets/' + spreadsheetId + '?fields=sheets.properties');
            const daysSheetId = (meta.sheets || []).find(item => item.properties?.title === 'days')?.properties?.sheetId;
            const pending = daysDelta.appends
              .map(values => ({date: String(values[0] || ''), values}))
              .sort((a, b) => a.date.localeCompare(b.date));
            for (const item of pending) {
              const row = sheetApi.dayInsertRow(currentDays, item.date);
              await apiFetch(fetchFn, token, 'https://sheets.googleapis.com/v4/spreadsheets/' + spreadsheetId + ':batchUpdate', {
                method: 'POST',
                body: JSON.stringify({
                  requests: [{
                    insertDimension: {
                      range: {
                        sheetId: daysSheetId,
                        dimension: 'ROWS',
                        startIndex: row - 1,
                        endIndex: row
                      },
                      inheritFromBefore: false
                    }
                  }]
                })
              });
              await apiFetch(fetchFn, token, 'https://sheets.googleapis.com/v4/spreadsheets/' + spreadsheetId + '/values:batchUpdate', {
                method: 'POST',
                body: JSON.stringify({
                  valueInputOption: 'RAW',
                  data: dayRowUpdates(row, item.values, daysDelta.header)
                })
              });
              currentDays = currentDays.slice();
              currentDays.splice(row - 1, 0, item.values);
            }
          } else if (!orderedNow) {
            if (daysDelta.appends.length) {
              const header = daysDelta.header.length ? daysDelta.header : sheetApi.daysToRows([], snapshot.questions || [])[0];
              await apiFetch(fetchFn, token, 'https://sheets.googleapis.com/v4/spreadsheets/' + spreadsheetId + '/values/days!A1:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS', {
                method: 'POST',
                body: JSON.stringify({
                  majorDimension: 'ROWS',
                  values: daysDelta.appends.map(values => alignedDayValues(values, header))
                })
              });
            }
            const latestDays = await this.readDaysValues(spreadsheetId);
            if (sheetApi.daysSheetNeedsReorder(latestDays)) {
              const ordered = sheetApi.orderedDaysSheetRows(latestDays);
              const width = Math.max(1, ...(ordered.map(row => row.length)));
              const lastCol = columnLetter(width - 1);
              if (ordered.length > 1) {
                await apiFetch(fetchFn, token, 'https://sheets.googleapis.com/v4/spreadsheets/' + spreadsheetId + '/values:batchUpdate', {
                  method: 'POST',
                  body: JSON.stringify({
                    valueInputOption: 'RAW',
                    data: [{
                      range: 'days!A2:' + lastCol + ordered.length,
                      majorDimension: 'ROWS',
                      values: ordered.slice(1)
                    }]
                  })
                });
              }
              if ((latestDays || []).length > ordered.length) {
                const clearRange = 'days!A' + (ordered.length + 1) + ':' + lastCol + latestDays.length;
                await apiFetch(fetchFn, token, 'https://sheets.googleapis.com/v4/spreadsheets/' + spreadsheetId + '/values/' + clearRange + ':clear', {
                  method: 'POST',
                  body: JSON.stringify({})
                });
              }
            }
          }
        }
      }
    };
  }

  let codeClient = null;
  let gisPromise = null;
  let pendingReject = null;
  const GIS_SRC = 'https://accounts.google.com/gsi/client';
  const POPUP_FAILED = 'Не удалось открыть окно входа Google.';
  const RECONNECT = 'Нужно снова подключить Google Таблицу.';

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

  function createCodeClient(callback) {
    const id = clientId();
    if (!id) throw new Error('Подключение Google Таблицы пока недоступно.');
    if (!gisReady()) throw new Error('Вход Google ещё загружается. Нажмите ещё раз.');
    codeClient = root.google.accounts.oauth2.initCodeClient({
      client_id: id,
      scope: SCOPE,
      ux_mode: 'popup',
      callback,
      error_callback: rejectPendingGis
    });
    return codeClient;
  }

  async function postGoogleApi(path, body) {
    const fetchFn = root.fetch.bind(root);
    const response = await fetchFn(path, {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XmlHttpRequest'
      },
      body: JSON.stringify(body || {})
    });
    const text = await response.text();
    const data = text ? JSON.parse(text) : {};
    if (!response.ok) {
      const err = new Error(data.error || 'Не удалось подключить Google.');
      err.status = response.status;
      throw err;
    }
    return data;
  }

  function forgetGoogleSession() {
    writeLocal(TOKEN_KEY, null);
    writeLocal(CONNECTED_KEY, false);
  }

  function requestCodeInteractive() {
    return new Promise((resolve, reject) => {
      try {
        pendingReject = reject;
        const client = createCodeClient(response => {
          pendingReject = null;
          if (response.error) {
            reject(new Error(response.error_description || response.error));
            return;
          }
          postGoogleApi('/api/google/code', {code: response.code}).then(data => {
            saveToken(data);
            resolve(data.access_token);
          }).catch(reject);
        });
        client.requestCode();
      } catch (e) {
        pendingReject = null;
        reject(e);
      }
    });
  }

  async function refreshAccessToken() {
    try {
      const data = await postGoogleApi('/api/google/token', {});
      saveToken(data);
      return data.access_token;
    } catch (e) {
      if (e.status === 401) {
        forgetGoogleSession();
        throw new Error(RECONNECT);
      }
      throw e;
    }
  }

  function requestAccessToken(interactive) {
    const existing = currentToken();
    if (existing) return Promise.resolve(existing);
    if (!clientId()) return Promise.reject(new Error('Подключение Google Таблицы пока недоступно.'));
    if (interactive && !readLocal(CONNECTED_KEY, false)) return requestCodeInteractive();
    return refreshAccessToken().catch(err => {
      if (interactive) return requestCodeInteractive();
      throw err;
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
    await requestCodeInteractive();
    return googleStatus();
  }

  async function disconnectGoogle() {
    const token = currentToken();
    try { await postGoogleApi('/api/google/disconnect', {}); } catch {}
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
    await client.patchSpreadsheet(sheet.spreadsheetId, remote, {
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
