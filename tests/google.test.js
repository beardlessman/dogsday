'use strict';
const {describe, it, beforeEach} = require('node:test');
const assert = require('node:assert/strict');
const {createSheetsClient, clientId, requestAccessToken, syncWithGoogle} = require('../google.js');

function sheetMeta() {
  return {
    sheets: [
      {properties: {sheetId: 11, title: 'days'}},
      {properties: {sheetId: 22, title: 'questions'}},
      {properties: {sheetId: 33, title: 'settings'}}
    ]
  };
}

function isSheetMetaUrl(url) {
  return /\/spreadsheets\/[^/?]+(\?|$)/.test(String(url)) && !String(url).includes('/values');
}
const {createMemoryBackend, createDayStore} = require('../storage.js');

function jsonResponse(body, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
    text: async () => JSON.stringify(body)
  };
}

describe('google sheets client', () => {
  it('creates a spreadsheet with days, questions and settings sheets', async () => {
    const calls = [];
    const fetchImpl = async (url, options = {}) => {
      calls.push({url, method: options.method || 'GET', body: options.body ? JSON.parse(options.body) : null});
      return jsonResponse({spreadsheetId: 'sheet-1', spreadsheetUrl: 'https://docs.google.com/spreadsheets/d/sheet-1'});
    };
    const client = createSheetsClient({fetchImpl, getToken: async () => 'token'});
    const created = await client.createSpreadsheet('Собачьи дни');
    assert.equal(created.spreadsheetId, 'sheet-1');
    assert.equal(calls[0].url, 'https://sheets.googleapis.com/v4/spreadsheets');
    assert.deepEqual(calls[0].body.sheets.map(s => s.properties.title), ['days', 'questions', 'settings']);
  });

  it('reads the three sheets and skips writes when the snapshot already matches', async () => {
    const calls = [];
    const fetchImpl = async (url, options = {}) => {
      calls.push({url: String(url), method: options.method || 'GET', body: options.body ? JSON.parse(options.body) : null});
      if (String(url).includes('values:batchGet')) {
        return jsonResponse({
          valueRanges: [
            {values: [['date', 'note', 'q_good', 'updated_at'], ['2026-12-24', 'из таблицы', 'TRUE', '2026-12-24T12:00:00.000Z']]},
            {values: [['id', 'title', 'yes', 'no', 'order'], ['good', 'Как прошёл твой день?', 'Хорошо', 'Плохо', '1']]},
            {values: [['key', 'value'], ['name', 'Собачьи дни'], ['schema_version', '1']]}
          ]
        });
      }
      if (isSheetMetaUrl(url)) return jsonResponse(sheetMeta());
      return jsonResponse({totalUpdatedCells: 8});
    };
    const client = createSheetsClient({fetchImpl, getToken: async () => 'token'});
    const remote = await client.readSpreadsheet('sheet-1');
    assert.equal(remote.days[0].text, 'из таблицы');
    assert.equal(remote.questions[0].id, 'good');
    assert.equal(remote.settings.name, 'Собачьи дни');
    const read = calls.find(c => c.url.includes('values:batchGet'));
    assert.ok(read);
    assert.match(read.url, /valueRenderOption=UNFORMATTED_VALUE/);
    assert.match(read.url, /dateTimeRenderOption=FORMATTED_STRING/);
    await client.patchSpreadsheet('sheet-1', remote, {
      days: remote.days,
      questions: remote.questions,
      settings: {name: 'Собачьи дни', schema_version: 1}
    });
    assert.equal(calls.some(c => c.url.includes('A:ZZ:clear')), false);
    assert.equal(calls.some(c => c.url.includes('values:batchUpdate')), false);
    assert.equal(calls.some(c => c.url.includes(':append')), false);
  });

  it('reads a remote serial date and keeps the day', async () => {
    const fetchImpl = async (url) => {
      if (String(url).includes('values:batchGet')) {
        return jsonResponse({
          valueRanges: [
            {values: [['date', 'note', 'q_good', 'updated_at'], [46380, 'из таблицы', 'TRUE', '2026-12-24T12:00:00.000Z']]},
            {values: [['id', 'title', 'yes', 'no', 'order'], ['good', 'Как прошёл твой день?', 'Хорошо', 'Плохо', '1']]},
            {values: [['key', 'value'], ['name', 'Собачьи дни'], ['schema_version', '1']]}
          ]
        });
      }
      return jsonResponse({totalUpdatedCells: 8});
    };
    const client = createSheetsClient({fetchImpl, getToken: async () => 'token'});
    const remote = await client.readSpreadsheet('sheet-1');
    assert.equal(remote.days.length, 1);
    assert.equal(remote.days[0].date, '2026-12-24');
    assert.equal(remote.days[0].text, 'из таблицы');
  });
});

describe('google client id', () => {
  const store = {};
  beforeEach(() => {
    for (const key of Object.keys(store)) delete store[key];
    global.localStorage = {
      getItem: key => Object.prototype.hasOwnProperty.call(store, key) ? store[key] : null,
      setItem: (key, value) => { store[key] = String(value); }
    };
    global.DOG_DAYS_CONFIG = {googleClientId: ''};
  });

  it('reads the baked-in Client ID from config.js', () => {
    global.DOG_DAYS_CONFIG = {googleClientId: ' from-config.apps.googleusercontent.com '};
    assert.equal(clientId(), 'from-config.apps.googleusercontent.com');
  });

  it('ignores a Client ID saved in localStorage', () => {
    global.DOG_DAYS_CONFIG = {googleClientId: 'from-config.apps.googleusercontent.com'};
    store['dog-days:google-client-id'] = JSON.stringify('saved.apps.googleusercontent.com');
    assert.equal(clientId(), 'from-config.apps.googleusercontent.com');
  });
});

describe('google token popup', () => {
  const store = {};
  let codeConfig = null;
  let requested = 0;
  let fetchCalls = [];

  beforeEach(() => {
    for (const key of Object.keys(store)) delete store[key];
    codeConfig = null;
    requested = 0;
    fetchCalls = [];
    global.localStorage = {
      getItem: key => Object.prototype.hasOwnProperty.call(store, key) ? store[key] : null,
      setItem: (key, value) => { store[key] = String(value); }
    };
    global.DOG_DAYS_CONFIG = {googleClientId: 'click-' + Date.now() + '-' + Math.random().toString(16).slice(2) + '.apps.googleusercontent.com'};
    global.google = {
      accounts: {
        oauth2: {
          initCodeClient(config) {
            codeConfig = config;
            return {
              requestCode() { requested += 1; }
            };
          }
        }
      }
    };
    global.fetch = async (url, options = {}) => {
      fetchCalls.push({url: String(url), method: options.method || 'GET', headers: options.headers || {}, body: options.body || '', credentials: options.credentials});
      if (String(url) === '/api/google/code') {
        return jsonResponse({access_token: 'token-1', expires_in: 3600});
      }
      if (String(url) === '/api/google/token') {
        return jsonResponse({access_token: 'token-refreshed', expires_in: 3600});
      }
      return jsonResponse({error: 'unexpected'}, 500);
    };
  });

  it('calls requestCode before returning to the click handler', async () => {
    const pending = requestAccessToken(true);
    assert.equal(requested, 1);
    await codeConfig.callback({code: 'auth-code-1'});
    const token = await pending;
    assert.equal(token, 'token-1');
    assert.equal(fetchCalls[0].url, '/api/google/code');
    assert.equal(fetchCalls[0].credentials, 'same-origin');
    assert.equal(fetchCalls[0].headers['X-Requested-With'], 'XmlHttpRequest');
    assert.match(String(fetchCalls[0].body), /auth-code-1/);
    assert.equal(JSON.parse(store['dog-days:google-token']).access_token, 'token-1');
  });

  it('refreshes an expired access token without opening the Google popup', async () => {
    store['dog-days:google-connected'] = JSON.stringify(true);
    store['dog-days:google-token'] = JSON.stringify({access_token: 'old', expires_at: Date.now() - 1000});
    const token = await requestAccessToken(false);
    assert.equal(token, 'token-refreshed');
    assert.equal(requested, 0);
    assert.equal(fetchCalls[0].url, '/api/google/token');
    assert.equal(fetchCalls[0].credentials, 'same-origin');
  });

  it('does not open the Google popup for a background sync when refresh fails', async () => {
    store['dog-days:google-connected'] = JSON.stringify(true);
    global.fetch = async () => jsonResponse({error: 'Нужно снова подключить Google Таблицу.'}, 401);
    await assert.rejects(requestAccessToken(false), {message: 'Нужно снова подключить Google Таблицу.'});
    assert.equal(requested, 0);
  });

  it('rejects with a toast message when the Google popup fails to open', async () => {
    const pending = requestAccessToken(true);
    codeConfig.error_callback({type: 'popup_failed_to_open'});
    await assert.rejects(pending, {message: 'Не удалось открыть окно входа Google.'});
  });

  it('asks to connect Google without mentioning a settings Client ID', async () => {
    global.DOG_DAYS_CONFIG = {googleClientId: ''};
    await assert.rejects(requestAccessToken(true), {message: 'Подключение Google Таблицы пока недоступно.'});
  });
});

describe('google spreadsheet reuse', () => {
  const local = {};
  let store;

  function sheetPayload() {
    return {
      valueRanges: [
        {values: [['date', 'note', 'q_good', 'updated_at']]},
        {values: [['id', 'title', 'yes', 'no', 'order'], ['good', 'Как прошёл твой день?', 'Хорошо', 'Плохо', '1']]},
        {values: [['key', 'value'], ['name', 'Собачьи дни'], ['schema_version', '1']]}
      ]
    };
  }

  beforeEach(async () => {
    for (const key of Object.keys(local)) delete local[key];
    global.localStorage = {
      getItem: key => Object.prototype.hasOwnProperty.call(local, key) ? local[key] : null,
      setItem: (key, value) => { local[key] = String(value); }
    };
    global.DOG_DAYS_CONFIG = {googleClientId: 'reuse.apps.googleusercontent.com'};
    local['dog-days:google-connected'] = JSON.stringify(true);
    local['dog-days:google-token'] = JSON.stringify({access_token: 'token', expires_at: Date.now() + 3600000});
    store = createDayStore(createMemoryBackend());
    await store.open();
  });

  it('reuses an existing accessible spreadsheet when localStorage has no id', async () => {
    const calls = [];
    global.fetch = async (url, options = {}) => {
      calls.push({url: String(url), method: options.method || 'GET'});
      if (String(url).includes('googleapis.com/drive/v3/files')) {
        return jsonResponse({
          files: [
            {id: 'older-sheet', name: 'Собачьи дни', modifiedTime: '2026-12-20T10:00:00.000Z'},
            {id: 'newer-sheet', name: 'Собачьи дни', modifiedTime: '2026-12-24T10:00:00.000Z'}
          ]
        });
      }
      if (String(url).includes('values:batchGet')) return jsonResponse(sheetPayload());
      if (isSheetMetaUrl(url)) return jsonResponse(sheetMeta());
      return jsonResponse({spreadsheetId: 'created-sheet', totalUpdatedCells: 4});
    };
    const result = await syncWithGoogle({
      store,
      questions: [{id: 'good', title: 'Как прошёл твой день?', yes: 'Хорошо', no: 'Плохо'}],
      settings: {name: 'Собачьи дни', schema_version: 1}
    });
    assert.equal(result.ok, true);
    assert.equal(result.spreadsheetId, 'newer-sheet');
    assert.equal(JSON.parse(local['dog-days:spreadsheet']).spreadsheetId, 'newer-sheet');
    assert.equal(calls.some(call => call.url === 'https://sheets.googleapis.com/v4/spreadsheets' && call.method === 'POST'), false);
    assert.ok(calls.some(call => call.url.includes('/spreadsheets/newer-sheet/')));
  });

  it('creates a spreadsheet only when no accessible file is found', async () => {
    const calls = [];
    global.fetch = async (url, options = {}) => {
      calls.push({url: String(url), method: options.method || 'GET', body: options.body ? JSON.parse(options.body) : null});
      if (String(url).includes('googleapis.com/drive/v3/files')) return jsonResponse({files: []});
      if (String(url) === 'https://sheets.googleapis.com/v4/spreadsheets' && (options.method || 'GET') === 'POST') {
        return jsonResponse({spreadsheetId: 'created-sheet', spreadsheetUrl: 'https://docs.google.com/spreadsheets/d/created-sheet'});
      }
      if (String(url).includes('values:batchGet')) return jsonResponse(sheetPayload());
      if (isSheetMetaUrl(url)) return jsonResponse(sheetMeta());
      return jsonResponse({totalUpdatedCells: 4});
    };
    const result = await syncWithGoogle({
      store,
      questions: [{id: 'good', title: 'Как прошёл твой день?', yes: 'Хорошо', no: 'Плохо'}],
      settings: {name: 'Собачьи дни', schema_version: 1}
    });
    assert.equal(result.ok, true);
    assert.equal(result.spreadsheetId, 'created-sheet');
    assert.equal(JSON.parse(local['dog-days:spreadsheet']).spreadsheetId, 'created-sheet');
    assert.equal(calls.filter(call => call.url === 'https://sheets.googleapis.com/v4/spreadsheets' && call.method === 'POST').length, 1);
  });
});

describe('google empty device sync', () => {
  const local = {};
  let store;

  beforeEach(async () => {
    for (const key of Object.keys(local)) delete local[key];
    global.localStorage = {
      getItem: key => Object.prototype.hasOwnProperty.call(local, key) ? local[key] : null,
      setItem: (key, value) => { local[key] = String(value); }
    };
    global.DOG_DAYS_CONFIG = {googleClientId: 'sync.apps.googleusercontent.com'};
    local['dog-days:google-connected'] = JSON.stringify(true);
    local['dog-days:google-token'] = JSON.stringify({access_token: 'token', expires_at: Date.now() + 3600000});
    local['dog-days:spreadsheet'] = JSON.stringify({spreadsheetId: 'sheet-1', spreadsheetUrl: 'https://docs.google.com/spreadsheets/d/sheet-1'});
    store = createDayStore(createMemoryBackend());
    await store.open();
  });

  it('keeps a remote serial-date row when a new device journal is empty', async () => {
    const calls = [];
    global.fetch = async (url, options = {}) => {
      calls.push({url: String(url), method: options.method || 'GET', body: options.body ? JSON.parse(options.body) : null});
      if (String(url).includes('values:batchGet')) {
        return jsonResponse({
          valueRanges: [
            {values: [['date', 'note', 'q_good', 'updated_at'], [46380, 'тест с Mac', 'TRUE', '2026-12-24T12:00:00.000Z']]},
            {values: [['id', 'title', 'yes', 'no', 'order'], ['good', 'Как прошёл твой день?', 'Хорошо', 'Плохо', '1']]},
            {values: [['key', 'value'], ['name', 'Собачьи дни'], ['schema_version', '1']]}
          ]
        });
      }
      return jsonResponse({totalUpdatedCells: 8});
    };
    const result = await syncWithGoogle({
      store,
      questions: [{id: 'good', title: 'Как прошёл твой день?', yes: 'Хорошо', no: 'Плохо'}],
      settings: {name: 'Собачьи дни', schema_version: 1}
    });
    assert.equal(result.ok, true);
    assert.equal(result.days.length, 1);
    assert.equal(result.days[0].date, '2026-12-24');
    assert.equal(result.days[0].text, 'тест с Mac');
    assert.equal(calls.some(call => call.url.includes('A:ZZ:clear')), false);
    const daysWrite = calls.find(call => call.url.includes('values:batchUpdate') && call.body?.data?.some(item => String(item.range).startsWith('days!') && item.values?.length > 1));
    assert.equal(daysWrite, undefined);
  });

  it('does not clear the days sheet when remote data rows parse to zero days', async () => {
    const calls = [];
    global.fetch = async (url, options = {}) => {
      calls.push({url: String(url), method: options.method || 'GET', body: options.body ? JSON.parse(options.body) : null});
      if (String(url).includes('values:batchGet')) {
        return jsonResponse({
          valueRanges: [
            {values: [['date', 'note', 'q_good', 'updated_at'], ['not-a-date', 'строка есть', 'TRUE', '2026-12-24T12:00:00.000Z']]},
            {values: [['id', 'title', 'yes', 'no', 'order'], ['good', 'Как прошёл твой день?', 'Хорошо', 'Плохо', '1']]},
            {values: [['key', 'value'], ['name', 'Собачьи дни'], ['schema_version', '1']]}
          ]
        });
      }
      return jsonResponse({totalUpdatedCells: 8});
    };
    await assert.rejects(
      syncWithGoogle({
        store,
        questions: [{id: 'good', title: 'Как прошёл твой день?', yes: 'Хорошо', no: 'Плохо'}],
        settings: {name: 'Собачьи дни', schema_version: 1}
      }),
      {message: 'Не удалось прочитать даты из таблицы.'}
    );
    assert.equal(calls.some(call => call.url.includes('days!A:ZZ:clear')), false);
    assert.equal(calls.some(call => call.url.includes('values:batchUpdate')), false);
    assert.equal((await store.loadDays()).length, 0);
  });
});

describe('google questions sync', () => {
  const local = {};
  let store;
  const localQuestions = [{id: 'good', title: 'Локальный вопрос', yes: 'Да', no: 'Нет'}];

  function payload(questionRows) {
    return {
      valueRanges: [
        {values: [['date', 'note', 'q_good', 'updated_at']]},
        {values: questionRows},
        {values: [['key', 'value'], ['name', 'Собачьи дни'], ['schema_version', '1']]}
      ]
    };
  }

  beforeEach(async () => {
    for (const key of Object.keys(local)) delete local[key];
    global.localStorage = {
      getItem: key => Object.prototype.hasOwnProperty.call(local, key) ? local[key] : null,
      setItem: (key, value) => { local[key] = String(value); }
    };
    global.DOG_DAYS_CONFIG = {googleClientId: 'questions.apps.googleusercontent.com'};
    local['dog-days:google-connected'] = JSON.stringify(true);
    local['dog-days:google-token'] = JSON.stringify({access_token: 'token', expires_at: Date.now() + 3600000});
    local['dog-days:spreadsheet'] = JSON.stringify({spreadsheetId: 'sheet-1', spreadsheetUrl: 'https://docs.google.com/spreadsheets/d/sheet-1'});
    store = createDayStore(createMemoryBackend());
    await store.open();
  });

  it('takes remote questions when local questions are clean', async () => {
    const calls = [];
    global.fetch = async (url, options = {}) => {
      calls.push({url: String(url), method: options.method || 'GET', body: options.body ? JSON.parse(options.body) : null});
      if (String(url).includes('values:batchGet')) {
        return jsonResponse(payload([
          ['id', 'title', 'yes', 'no', 'order'],
          ['good', 'Вопрос из таблицы', 'Хорошо', 'Плохо', '1']
        ]));
      }
      return jsonResponse({totalUpdatedCells: 8});
    };
    const result = await syncWithGoogle({
      store,
      questions: localQuestions,
      questionsDirty: false,
      settings: {name: 'Собачьи дни', schema_version: 1}
    });
    assert.equal(result.questions[0].title, 'Вопрос из таблицы');
    assert.equal(calls.some(call => call.url.includes('A:ZZ:clear')), false);
    const questionsWrite = calls.find(call => call.url.includes('values:batchUpdate') && call.body?.data?.some(item => String(item.range).startsWith('questions!')));
    assert.equal(questionsWrite, undefined);
  });

  it('keeps local questions when they are dirty', async () => {
    const calls = [];
    global.fetch = async (url, options = {}) => {
      calls.push({url: String(url), method: options.method || 'GET', body: options.body ? JSON.parse(options.body) : null});
      if (String(url).includes('values:batchGet')) {
        return jsonResponse(payload([
          ['id', 'title', 'yes', 'no', 'order'],
          ['good', 'Вопрос из таблицы', 'Хорошо', 'Плохо', '1']
        ]));
      }
      return jsonResponse({totalUpdatedCells: 8});
    };
    const result = await syncWithGoogle({
      store,
      questions: localQuestions,
      questionsDirty: true,
      settings: {name: 'Собачьи дни', schema_version: 1}
    });
    assert.equal(result.questions[0].title, 'Локальный вопрос');
    const write = calls.find(call => call.url.includes('values:batchUpdate'));
    assert.ok(write);
    const questionsWrite = write.body.data.find(item => item.range.startsWith('questions!'));
    assert.equal(questionsWrite.range, 'questions!A2:E2');
    assert.equal(questionsWrite.values[0][1], 'Локальный вопрос');
    assert.equal(calls.some(call => call.url.includes('A:ZZ:clear')), false);
  });

  it('does not clear the sheet when remote questions are invalid', async () => {
    const calls = [];
    global.fetch = async (url, options = {}) => {
      calls.push({url: String(url), method: options.method || 'GET', body: options.body ? JSON.parse(options.body) : null});
      if (String(url).includes('values:batchGet')) {
        return jsonResponse(payload([
          ['id', 'title', 'yes', 'no', 'order'],
          ['good', '', 'Хорошо', 'Плохо', '1']
        ]));
      }
      return jsonResponse({totalUpdatedCells: 8});
    };
    await assert.rejects(
      syncWithGoogle({
        store,
        questions: localQuestions,
        questionsDirty: false,
        settings: {name: 'Собачьи дни', schema_version: 1}
      }),
      {message: 'Не удалось прочитать вопросы из таблицы.'}
    );
    assert.equal(calls.some(call => call.url.includes('questions!A:ZZ:clear')), false);
    assert.equal(calls.some(call => call.url.includes('values:batchUpdate')), false);
  });

  it('keeps local questions when the remote questions sheet is empty', async () => {
    const calls = [];
    global.fetch = async (url, options = {}) => {
      calls.push({url: String(url), method: options.method || 'GET', body: options.body ? JSON.parse(options.body) : null});
      if (String(url).includes('values:batchGet')) {
        return jsonResponse(payload([['id', 'title', 'yes', 'no', 'order']]));
      }
      return jsonResponse({totalUpdatedCells: 8});
    };
    const result = await syncWithGoogle({
      store,
      questions: localQuestions,
      questionsDirty: false,
      settings: {name: 'Собачьи дни', schema_version: 1}
    });
    assert.equal(result.questions[0].title, 'Локальный вопрос');
    const write = calls.find(call => call.url.includes('values:batchUpdate'));
    const questionsWrite = write.body.data.find(item => item.range.startsWith('questions!'));
    assert.equal(questionsWrite.values[1][1], 'Локальный вопрос');
    assert.equal(calls.some(call => call.url.includes('A:ZZ:clear')), false);
  });
});

describe('google incremental sync', () => {
  const local = {};
  let store;
  const questions = [{id: 'good', title: 'Как прошёл твой день?', yes: 'Хорошо', no: 'Плохо'}];

  function payload(daysRows, questionRows) {
    return {
      valueRanges: [
        {values: daysRows},
        {values: questionRows || [['id', 'title', 'yes', 'no', 'order'], ['good', 'Как прошёл твой день?', 'Хорошо', 'Плохо', '1']]},
        {values: [['key', 'value'], ['name', 'Собачьи дни'], ['schema_version', '1']]}
      ]
    };
  }

  function daysState(initialRows) {
    return {rows: initialRows.map(row => [...row])};
  }

  function applyDaysWrite(state, range, values) {
    const match = String(range).match(/^days!A(\d+)/);
    if (!match || !Array.isArray(values)) return;
    const start = Number(match[1]);
    values.forEach((row, i) => {
      state.rows[start - 1 + i] = [...row];
    });
  }

  function installDaysFetch(state, calls, questionRows) {
    global.fetch = async (url, options = {}) => {
      calls.push({url: String(url), method: options.method || 'GET', body: options.body ? JSON.parse(options.body) : null});
      if (String(url).includes('values:batchGet')) {
        return jsonResponse(payload(state.rows, questionRows));
      }
      if (String(url).includes('/values/days!') && String(url).includes(':append')) {
        const body = options.body ? JSON.parse(options.body) : {values: []};
        state.rows.push(...(body.values || []).map(row => [...row]));
        return jsonResponse({updates: {updatedRows: (body.values || []).length}});
      }
      if (String(url).includes('values:batchUpdate')) {
        const body = options.body ? JSON.parse(options.body) : {data: []};
        for (const item of body.data || []) applyDaysWrite(state, item.range, item.values);
        return jsonResponse({totalUpdatedCells: 4});
      }
      if (String(url).includes('/values/days!') && String(url).includes(':clear')) {
        const match = String(url).match(/days!A(\d+)/);
        if (match) state.rows = state.rows.slice(0, Number(match[1]) - 1);
        return jsonResponse({});
      }
      if (String(url).endsWith(':batchUpdate') && !String(url).includes('/values')) {
        const body = options.body ? JSON.parse(options.body) : {requests: []};
        for (const request of body.requests || []) {
          if (request.insertDimension?.range?.dimension === 'ROWS') {
            const start = request.insertDimension.range.startIndex;
            state.rows.splice(start, 0, []);
          }
          if (request.deleteDimension?.range?.dimension === 'ROWS') {
            const start = request.deleteDimension.range.startIndex;
            state.rows.splice(start, 1);
          }
        }
        return jsonResponse({replies: []});
      }
      if (isSheetMetaUrl(url)) return jsonResponse(sheetMeta());
      return jsonResponse({replies: []});
    };
  }

  beforeEach(async () => {
    for (const key of Object.keys(local)) delete local[key];
    global.localStorage = {
      getItem: key => Object.prototype.hasOwnProperty.call(local, key) ? local[key] : null,
      setItem: (key, value) => { local[key] = String(value); }
    };
    global.DOG_DAYS_CONFIG = {googleClientId: 'delta.apps.googleusercontent.com'};
    local['dog-days:google-connected'] = JSON.stringify(true);
    local['dog-days:google-token'] = JSON.stringify({access_token: 'token', expires_at: Date.now() + 3600000});
    local['dog-days:spreadsheet'] = JSON.stringify({spreadsheetId: 'sheet-1', spreadsheetUrl: 'https://docs.google.com/spreadsheets/d/sheet-1'});
    store = createDayStore(createMemoryBackend());
    await store.open();
  });

  it('updates only the changed day row and does not clear the sheet', async () => {
    await store.saveDay({date: '2026-12-24', text: 'новая заметка', answers: {good: true}, cards: questions});
    const calls = [];
    global.fetch = async (url, options = {}) => {
      calls.push({url: String(url), method: options.method || 'GET', body: options.body ? JSON.parse(options.body) : null});
      if (String(url).includes('values:batchGet')) {
        return jsonResponse(payload([
          ['date', 'note', 'q_good', 'updated_at'],
          ['2026-12-23', 'вчера', 'FALSE', '2026-12-23T10:00:00.000Z'],
          ['2026-12-24', 'старая заметка', 'TRUE', '2026-12-24T08:00:00.000Z']
        ]));
      }
      if (isSheetMetaUrl(url)) return jsonResponse(sheetMeta());
      return jsonResponse({totalUpdatedCells: 4});
    };
    const result = await syncWithGoogle({store, questions, settings: {name: 'Собачьи дни', schema_version: 1}});
    assert.equal(result.ok, true);
    assert.equal(calls.some(call => call.url.includes('A:ZZ:clear')), false);
    const write = calls.find(call => call.url.includes('values:batchUpdate'));
    assert.ok(write);
    const daysWrites = write.body.data.filter(item => String(item.range).startsWith('days!'));
    assert.equal(daysWrites.length, 1);
    assert.equal(daysWrites[0].range, 'days!A3:D3');
    assert.equal(daysWrites[0].values[0][1], 'новая заметка');
  });

  it('appends a new day without rewriting existing rows', async () => {
    await store.saveDay({date: '2026-12-25', text: 'новый день', answers: {good: true}, cards: questions});
    const calls = [];
    global.fetch = async (url, options = {}) => {
      calls.push({url: String(url), method: options.method || 'GET', body: options.body ? JSON.parse(options.body) : null});
      if (String(url).includes('values:batchGet')) {
        return jsonResponse(payload([
          ['date', 'note', 'q_good', 'updated_at'],
          ['2026-12-24', 'вчера', 'TRUE', '2026-12-24T12:00:00.000Z']
        ]));
      }
      if (isSheetMetaUrl(url)) return jsonResponse(sheetMeta());
      return jsonResponse({updates: {updatedRows: 1}});
    };
    await syncWithGoogle({store, questions, settings: {name: 'Собачьи дни', schema_version: 1}});
    assert.equal(calls.some(call => call.url.includes('A:ZZ:clear')), false);
    const insert = calls.find(call => call.body?.requests?.some(item => item.insertDimension));
    assert.ok(insert);
    assert.equal(insert.body.requests[0].insertDimension.range.startIndex, 1);
    assert.equal(calls.some(call => call.url.includes('/values/days!') && call.url.includes(':append')), false);
    const rewrite = calls.find(call => call.url.includes('values:batchUpdate') && call.body?.data?.some(item => String(item.range).startsWith('days!A1')));
    assert.equal(rewrite, undefined);
  });

  it('deletes one day row without clearing the sheet', async () => {
    await store.saveDay({date: '2026-12-23', text: 'вчера', answers: {good: false}, cards: questions});
    await store.saveDay({date: '2026-12-24', text: 'сегодня', answers: {good: true}, cards: questions});
    await store.replaceDays((await store.loadDays()).map(entry => ({...entry, dirty: false})));
    await store.deleteDay('2026-12-24');
    const calls = [];
    global.fetch = async (url, options = {}) => {
      calls.push({url: String(url), method: options.method || 'GET', body: options.body ? JSON.parse(options.body) : null});
      if (String(url).includes('values:batchGet')) {
        return jsonResponse(payload([
          ['date', 'note', 'q_good', 'updated_at'],
          ['2026-12-23', 'вчера', 'FALSE', '2026-12-23T10:00:00.000Z'],
          ['2026-12-24', 'сегодня', 'TRUE', '2026-12-24T12:00:00.000Z']
        ]));
      }
      if (isSheetMetaUrl(url)) return jsonResponse(sheetMeta());
      return jsonResponse({replies: []});
    };
    await syncWithGoogle({store, questions, settings: {name: 'Собачьи дни', schema_version: 1}});
    assert.equal(calls.some(call => call.url.includes('A:ZZ:clear')), false);
    const del = calls.find(call => call.url.endsWith('/spreadsheets/sheet-1:batchUpdate'));
    assert.ok(del);
    assert.equal(del.body.requests[0].deleteDimension.range.sheetId, 11);
    assert.equal(del.body.requests[0].deleteDimension.range.startIndex, 2);
    assert.equal(del.body.requests[0].deleteDimension.range.endIndex, 3);
  });

  it('writes headers and starter rows into an empty new spreadsheet', async () => {
    await store.saveDay({date: '2026-12-24', text: 'вчера', answers: {good: true}, cards: questions});
    await store.saveDay({date: '2026-12-25', text: 'сегодня', answers: {good: false}, cards: questions});
    const calls = [];
    global.fetch = async (url, options = {}) => {
      calls.push({url: String(url), method: options.method || 'GET', body: options.body ? JSON.parse(options.body) : null});
      if (String(url).includes('values:batchGet')) {
        return jsonResponse({valueRanges: [{}, {}, {}]});
      }
      if (isSheetMetaUrl(url)) return jsonResponse(sheetMeta());
      return jsonResponse({totalUpdatedCells: 8});
    };
    await syncWithGoogle({store, questions, settings: {name: 'Собачьи дни', schema_version: 1}});
    const write = calls.find(call => call.url.includes('values:batchUpdate'));
    assert.ok(write);
    assert.equal(write.body.data.find(item => item.range.startsWith('days!')).values[0][0], 'date');
    const daysWrite = write.body.data.find(item => item.range.startsWith('days!'));
    assert.deepEqual(daysWrite.values.map(row => row[0]), ['date', '2026-12-25', '2026-12-24']);
    assert.equal(write.body.data.find(item => item.range.startsWith('questions!')).values[1][0], 'good');
    assert.equal(calls.some(call => call.url.includes('A:ZZ:clear')), false);
  });

  it('writes a generated question id back to the same questions row', async () => {
    const calls = [];
    global.fetch = async (url, options = {}) => {
      calls.push({url: String(url), method: options.method || 'GET', body: options.body ? JSON.parse(options.body) : null});
      if (String(url).includes('values:batchGet')) {
        return jsonResponse(payload(
          [['date', 'note', 'q_good', 'updated_at']],
          [['id', 'title', 'yes', 'no', 'order'], ['', 'Гуляли?', 'Да', 'Нет', '1']]
        ));
      }
      if (isSheetMetaUrl(url)) return jsonResponse(sheetMeta());
      return jsonResponse({totalUpdatedCells: 4});
    };
    const result = await syncWithGoogle({
      store,
      questions,
      questionsDirty: false,
      settings: {name: 'Собачьи дни', schema_version: 1}
    });
    assert.equal(result.questions[0].title, 'Гуляли?');
    assert.ok(result.questions[0].id);
    const write = calls.find(call => call.url.includes('values:batchUpdate'));
    const questionsWrite = write.body.data.find(item => item.range.startsWith('questions!'));
    assert.equal(questionsWrite.range, 'questions!A2:E2');
    assert.equal(questionsWrite.values[0][0], result.questions[0].id);
    assert.equal(calls.some(call => call.url.includes('A:ZZ:clear')), false);
  });

  it('does not patch the sheet when remote dates cannot be parsed', async () => {
    const calls = [];
    global.fetch = async (url, options = {}) => {
      calls.push({url: String(url), method: options.method || 'GET', body: options.body ? JSON.parse(options.body) : null});
      if (String(url).includes('values:batchGet')) {
        return jsonResponse(payload([
          ['date', 'note', 'q_good', 'updated_at'],
          ['not-a-date', 'строка есть', 'TRUE', '2026-12-24T12:00:00.000Z']
        ]));
      }
      return jsonResponse({totalUpdatedCells: 8});
    };
    await assert.rejects(
      syncWithGoogle({store, questions, settings: {name: 'Собачьи дни', schema_version: 1}}),
      {message: 'Не удалось прочитать даты из таблицы.'}
    );
    assert.equal(calls.some(call => call.url.includes('A:ZZ:clear')), false);
    assert.equal(calls.some(call => call.url.includes('values:batchUpdate')), false);
    assert.equal(calls.some(call => call.url.includes(':append')), false);
    assert.equal(calls.some(call => call.url.endsWith(':batchUpdate')), false);
  });

  it('reorders an oldest-first days sheet even when day contents already match', async () => {
    await store.saveDay({date: '2026-12-23', text: 'позавчера', answers: {good: false}, cards: questions});
    await store.saveDay({date: '2026-12-24', text: 'вчера', answers: {good: true}, cards: questions});
    await store.replaceDays((await store.loadDays()).map(entry => ({...entry, dirty: false})));
    const calls = [];
    const state = daysState([
      ['date', 'note', 'q_good', 'updated_at'],
      ['2026-12-23', 'позавчера', 'FALSE', (await store.loadDays()).find(e => e.date === '2026-12-23').updatedAt],
      ['2026-12-24', 'вчера', 'TRUE', (await store.loadDays()).find(e => e.date === '2026-12-24').updatedAt]
    ]);
    installDaysFetch(state, calls);
    await syncWithGoogle({store, questions, settings: {name: 'Собачьи дни', schema_version: 1}});
    assert.equal(calls.some(call => call.url.includes('A:ZZ:clear')), false);
    assert.deepEqual(state.rows.map(row => row[0]), ['date', '2026-12-24', '2026-12-23']);
  });

  it('inserts a newest day under the header without rewriting every days row', async () => {
    await store.saveDay({date: '2026-12-24', text: 'вчера', answers: {good: true}, cards: questions});
    await store.replaceDays((await store.loadDays()).map(entry => ({...entry, dirty: false})));
    await store.saveDay({date: '2026-12-25', text: 'новый день', answers: {good: true}, cards: questions});
    const calls = [];
    const yesterday = (await store.loadDays()).find(e => e.date === '2026-12-24');
    const state = daysState([
      ['date', 'note', 'q_good', 'updated_at'],
      ['2026-12-24', 'вчера', 'TRUE', yesterday.updatedAt]
    ]);
    installDaysFetch(state, calls);
    await syncWithGoogle({store, questions, settings: {name: 'Собачьи дни', schema_version: 1}});
    const insert = calls.find(call => call.body?.requests?.some(item => item.insertDimension));
    assert.ok(insert);
    assert.equal(insert.body.requests[0].insertDimension.range.startIndex, 1);
    assert.equal(calls.some(call => call.url.includes('/values/days!') && call.url.includes(':append')), false);
    const rewrite = calls.find(call => call.url.includes('values:batchUpdate') && call.body?.data?.some(item => String(item.range).startsWith('days!A2:') && (item.values || []).length > 1));
    assert.equal(rewrite, undefined);
    assert.deepEqual(state.rows.map(row => row[0]), ['date', '2026-12-25', '2026-12-24']);
    assert.equal(state.rows[1][1], 'новый день');
  });

  it('inserts a past day between neighboring dates without rewriting every days row', async () => {
    await store.saveDay({date: '2026-12-23', text: 'позавчера', answers: {good: false}, cards: questions});
    await store.saveDay({date: '2026-12-25', text: 'сегодня', answers: {good: true}, cards: questions});
    await store.replaceDays((await store.loadDays()).map(entry => ({...entry, dirty: false})));
    await store.saveDay({date: '2026-12-24', text: 'вчера', answers: {good: true}, cards: questions});
    const days = await store.loadDays();
    const calls = [];
    const state = daysState([
      ['date', 'note', 'q_good', 'updated_at', 'mood'],
      ['2026-12-25', 'сегодня', 'TRUE', days.find(e => e.date === '2026-12-25').updatedAt, 'новый'],
      ['2026-12-23', 'позавчера', 'FALSE', days.find(e => e.date === '2026-12-23').updatedAt, 'старый']
    ]);
    installDaysFetch(state, calls);
    await syncWithGoogle({store, questions, settings: {name: 'Собачьи дни', schema_version: 1}});
    const insert = calls.find(call => call.body?.requests?.some(item => item.insertDimension));
    assert.ok(insert);
    assert.equal(insert.body.requests[0].insertDimension.range.startIndex, 2);
    const rewrite = calls.find(call => call.url.includes('values:batchUpdate') && call.body?.data?.some(item => String(item.range).startsWith('days!A2:') && (item.values || []).length > 1));
    assert.equal(rewrite, undefined);
    assert.deepEqual(state.rows.map(row => [row[0], row[4]]), [
      ['date', 'mood'],
      ['2026-12-25', 'новый'],
      ['2026-12-24', undefined],
      ['2026-12-23', 'старый']
    ]);
  });

  it('keeps an extra column with its date after reorder', async () => {
    await store.saveDay({date: '2026-12-23', text: 'позавчера', answers: {good: false}, cards: questions});
    await store.saveDay({date: '2026-12-24', text: 'вчера', answers: {good: true}, cards: questions});
    await store.replaceDays((await store.loadDays()).map(entry => ({...entry, dirty: false})));
    const days = await store.loadDays();
    const calls = [];
    const state = daysState([
      ['date', 'note', 'q_good', 'updated_at', 'mood'],
      ['2026-12-23', 'позавчера', 'FALSE', days.find(e => e.date === '2026-12-23').updatedAt, 'старый'],
      ['2026-12-24', 'вчера', 'TRUE', days.find(e => e.date === '2026-12-24').updatedAt, 'новый']
    ]);
    installDaysFetch(state, calls);
    await syncWithGoogle({store, questions, settings: {name: 'Собачьи дни', schema_version: 1}});
    assert.deepEqual(state.rows.map(row => [row[0], row[4]]), [
      ['date', 'mood'],
      ['2026-12-24', 'новый'],
      ['2026-12-23', 'старый']
    ]);
  });

  it('does not rewrite days rows when order and contents already match', async () => {
    await store.saveDay({date: '2026-12-24', text: 'вчера', answers: {good: true}, cards: questions});
    await store.saveDay({date: '2026-12-23', text: 'позавчера', answers: {good: false}, cards: questions});
    await store.replaceDays((await store.loadDays()).map(entry => ({...entry, dirty: false})));
    const days = await store.loadDays();
    const calls = [];
    const state = daysState([
      ['date', 'note', 'q_good', 'updated_at'],
      ['2026-12-24', 'вчера', 'TRUE', days.find(e => e.date === '2026-12-24').updatedAt],
      ['2026-12-23', 'позавчера', 'FALSE', days.find(e => e.date === '2026-12-23').updatedAt]
    ]);
    installDaysFetch(state, calls);
    await syncWithGoogle({store, questions, settings: {name: 'Собачьи дни', schema_version: 1}});
    const daysWrites = calls.filter(call => call.url.includes('values:batchUpdate') && call.body?.data?.some(item => String(item.range).startsWith('days!')));
    assert.equal(daysWrites.length, 0);
    assert.equal(calls.some(call => call.url.includes('/values/days!') && call.url.includes(':append')), false);
    assert.deepEqual(state.rows.map(row => row[0]), ['date', '2026-12-24', '2026-12-23']);
  });
});
