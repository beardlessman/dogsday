'use strict';
const {describe, it, beforeEach} = require('node:test');
const assert = require('node:assert/strict');
const {createSheetsClient, clientId, requestAccessToken, syncWithGoogle} = require('../google.js');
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

  it('reads the three sheets and writes a full snapshot', async () => {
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
    await client.writeSpreadsheet('sheet-1', {
      days: remote.days,
      questions: remote.questions,
      settings: {name: 'Собачьи дни', schema_version: 1}
    });
    const write = calls.find(c => c.url.includes('values:batchUpdate'));
    assert.ok(write);
    assert.equal(write.body.valueInputOption, 'RAW');
    const daysWrite = write.body.data.find(item => item.range.startsWith('days!'));
    assert.equal(daysWrite.values[1][0], '2026-12-24');
    assert.equal(daysWrite.values[1][daysWrite.values[0].indexOf('updated_at')], '2026-12-24T12:00:00.000Z');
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
  let tokenConfig = null;
  let requested = 0;

  beforeEach(() => {
    for (const key of Object.keys(store)) delete store[key];
    tokenConfig = null;
    requested = 0;
    global.localStorage = {
      getItem: key => Object.prototype.hasOwnProperty.call(store, key) ? store[key] : null,
      setItem: (key, value) => { store[key] = String(value); }
    };
    global.DOG_DAYS_CONFIG = {googleClientId: 'click-' + Date.now() + '-' + Math.random().toString(16).slice(2) + '.apps.googleusercontent.com'};
    global.google = {
      accounts: {
        oauth2: {
          initTokenClient(config) {
            tokenConfig = config;
            return {
              set callback(fn) { config.callback = fn; },
              get callback() { return config.callback; },
              requestAccessToken() { requested += 1; }
            };
          }
        }
      }
    };
  });

  it('calls requestAccessToken before returning to the click handler', () => {
    const pending = requestAccessToken(true);
    assert.equal(requested, 1);
    tokenConfig.callback({access_token: 'token-1', expires_in: 3600});
    return pending.then(token => assert.equal(token, 'token-1'));
  });

  it('rejects with a toast message when the Google popup fails to open', async () => {
    const pending = requestAccessToken(true);
    tokenConfig.error_callback({type: 'popup_failed_to_open'});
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
    const write = calls.find(call => call.url.includes('values:batchUpdate'));
    assert.ok(write);
    assert.equal(write.body.valueInputOption, 'RAW');
    const daysWrite = write.body.data.find(item => item.range.startsWith('days!'));
    assert.equal(daysWrite.values.length, 2);
    assert.equal(daysWrite.values[1][0], '2026-12-24');
    assert.equal(daysWrite.values[1][1], 'тест с Mac');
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
    const write = calls.find(call => call.url.includes('values:batchUpdate'));
    const questionsWrite = write.body.data.find(item => item.range.startsWith('questions!'));
    assert.equal(questionsWrite.values[1][1], 'Вопрос из таблицы');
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
    const questionsWrite = write.body.data.find(item => item.range.startsWith('questions!'));
    assert.equal(questionsWrite.values[1][1], 'Локальный вопрос');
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
  });
});
