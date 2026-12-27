'use strict';
const {describe, it} = require('node:test');
const assert = require('node:assert/strict');
const sheet = require('../sheet.js');

const questions = [
  {id: 'good', title: 'Как прошёл твой день?', yes: 'Хорошо', no: 'Плохо', shortYes: 'Хороший день', shortNo: 'Плохой день', waiting: 'Настроение', color: '#3d271b'},
  {id: 'useful', title: 'Было что-то полезное?', yes: 'Да, было', no: 'Не было', shortYes: 'Было полезное', shortNo: 'Без полезного', waiting: 'Польза', color: '#2a342c'}
];

describe('sheet schema', () => {
  it('uses stable q_ columns for question ids', () => {
    assert.equal(sheet.flagColumn('good'), 'q_good');
    assert.equal(sheet.flagColumn('q-abc'), 'q_q-abc');
  });

  it('writes days with TRUE/FALSE flags, note and updated_at', () => {
    const rows = sheet.daysToRows([
      {date: '2026-12-24', text: 'гуляли', answers: {good: true, useful: false}, cards: questions, updatedAt: '2026-12-24T10:00:00.000Z'}
    ], questions);
    assert.deepEqual(rows[0], ['date', 'note', 'q_good', 'q_useful', 'updated_at']);
    assert.deepEqual(rows[1], ['2026-12-24', 'гуляли', 'TRUE', 'FALSE', '2026-12-24T10:00:00.000Z']);
  });

  it('writes days from newest date to oldest', () => {
    const rows = sheet.daysToRows([
      {date: '2026-12-24', text: 'вчера', answers: {good: true, useful: false}, cards: questions, updatedAt: '2026-12-24T10:00:00.000Z'},
      {date: '2026-12-25', text: 'сегодня', answers: {good: false, useful: true}, cards: questions, updatedAt: '2026-12-25T09:00:00.000Z'}
    ], questions);
    assert.deepEqual(rows.map(row => row[0]), ['date', '2026-12-25', '2026-12-24']);
  });

  it('reads flags from TRUE/FALSE, checkboxes and empty cells', () => {
    const days = sheet.rowsToDays([
      ['date', 'note', 'q_good', 'q_useful', 'updated_at'],
      ['2026-12-24', 'правка в таблице', true, 'FALSE', '2026-12-24T12:00:00.000Z'],
      ['2026-12-23', '', 'TRUE', '', '']
    ], questions);
    assert.equal(days[0].text, 'правка в таблице');
    assert.equal(days[0].answers.good, true);
    assert.equal(days[0].answers.useful, false);
    assert.equal(days[1].answers.good, true);
    assert.equal(days[1].answers.useful, undefined);
  });

  it('reads Sheets serial dates as YYYY-MM-DD', () => {
    const days = sheet.rowsToDays([
      ['date', 'note', 'q_good', 'updated_at'],
      [46380, 'из таблицы', 'TRUE', 46380.5]
    ], questions);
    assert.equal(days.length, 1);
    assert.equal(days[0].date, '2026-12-24');
    assert.equal(days[0].text, 'из таблицы');
    assert.equal(days[0].updatedAt, '2026-12-24T12:00:00.000Z');
  });

  it('reads serial and locale date strings from the sheet', () => {
    const days = sheet.rowsToDays([
      ['date', 'note', 'updated_at'],
      ['46380', 'serial text', '2026-12-24T08:00:00.000Z'],
      ['24.12.2026', 'ru locale', '2026-12-24T09:00:00.000Z']
    ], questions);
    assert.deepEqual(days.map(entry => entry.date), ['2026-12-24', '2026-12-24']);
    assert.equal(days[0].text, 'serial text');
    assert.equal(days[1].text, 'ru locale');
  });

  it('round-trips questions and settings sheets', () => {
    const qRows = sheet.questionsToRows(questions);
    assert.deepEqual(qRows[0], ['id', 'title', 'yes', 'no', 'order']);
    assert.equal(sheet.rowsToQuestions(qRows)[1].id, 'useful');
    const sRows = sheet.settingsToRows({name: 'Собачьи дни', schema_version: 1});
    assert.deepEqual(sheet.rowsToSettings(sRows), {name: 'Собачьи дни', schema_version: '1'});
  });
});

describe('questions sheet sync parse', () => {
  it('reads a valid questions sheet and fills an empty id', () => {
    const parsed = sheet.parseQuestionsSheet([
      ['id', 'title', 'yes', 'no', 'order'],
      ['good', 'Как прошёл твой день?', 'Хорошо', 'Плохо', '2'],
      ['', 'Гуляли?', 'Да', 'Нет', '1']
    ]);
    assert.equal(parsed.empty, false);
    assert.equal(parsed.questions[0].title, 'Гуляли?');
    assert.ok(parsed.questions[0].id);
    assert.equal(parsed.questions[1].id, 'good');
  });

  it('treats a header-only questions sheet as empty', () => {
    const parsed = sheet.parseQuestionsSheet([['id', 'title', 'yes', 'no', 'order']]);
    assert.equal(parsed.empty, true);
    assert.deepEqual(parsed.questions, []);
  });

  it('rejects blank texts, duplicate ids and more than 10 questions', () => {
    assert.throws(() => sheet.parseQuestionsSheet([
      ['id', 'title', 'yes', 'no', 'order'],
      ['good', '', 'Хорошо', 'Плохо', '1']
    ]), {message: 'Не удалось прочитать вопросы из таблицы.'});
    assert.throws(() => sheet.parseQuestionsSheet([
      ['id', 'title', 'yes', 'no', 'order'],
      ['good', 'A', 'Да', 'Нет', '1'],
      ['good', 'B', 'Да', 'Нет', '2']
    ]), {message: 'Не удалось прочитать вопросы из таблицы.'});
    const rows = [['id', 'title', 'yes', 'no', 'order']];
    for (let i = 1; i <= 11; i++) rows.push(['q' + i, 'Q' + i, 'Да', 'Нет', String(i)]);
    assert.throws(() => sheet.parseQuestionsSheet(rows), {message: 'Не удалось прочитать вопросы из таблицы.'});
  });
});

describe('merge', () => {
  it('keeps unsynced local days even if the sheet is older', () => {
    const merged = sheet.mergeDays(
      [{date: '2026-12-24', text: 'локально', answers: {good: true}, dirty: true, updatedAt: '2026-12-24T09:00:00.000Z'}],
      [{date: '2026-12-24', text: 'таблица', answers: {good: false}, updatedAt: '2026-12-24T11:00:00.000Z'}],
      []
    );
    assert.equal(merged[0].text, 'локально');
  });

  it('picks the later updated_at when both sides are clean', () => {
    const merged = sheet.mergeDays(
      [{date: '2026-12-24', text: 'локально', answers: {good: true}, dirty: false, updatedAt: '2026-12-24T09:00:00.000Z'}],
      [{date: '2026-12-24', text: 'таблица', answers: {good: false}, updatedAt: '2026-12-24T11:00:00.000Z'}],
      []
    );
    assert.equal(merged[0].text, 'таблица');
    assert.equal(merged[0].answers.good, false);
  });

  it('adds remote-only days and drops clean local days missing from the sheet', () => {
    const merged = sheet.mergeDays(
      [{date: '2026-12-20', text: 'удалён в таблице', answers: {good: true}, dirty: false, updatedAt: '2026-12-20T09:00:00.000Z'}],
      [{date: '2026-12-21', text: 'из таблицы', answers: {good: true}, updatedAt: '2026-12-21T09:00:00.000Z'}],
      []
    );
    assert.deepEqual(merged.map(e => e.date), ['2026-12-21']);
  });

  it('applies pending local deletes', () => {
    const merged = sheet.mergeDays(
      [{date: '2026-12-24', text: 'ещё локально', answers: {good: true}, dirty: true, updatedAt: '2026-12-24T09:00:00.000Z'}],
      [{date: '2026-12-24', text: 'таблица', answers: {good: true}, updatedAt: '2026-12-24T08:00:00.000Z'}],
      ['2026-12-24']
    );
    assert.equal(merged.length, 0);
  });
});

describe('sheet row diff', () => {
  const remoteDays = [
    ['date', 'note', 'q_good', 'updated_at'],
    ['2026-12-23', 'вчера', 'FALSE', '2026-12-23T10:00:00.000Z'],
    ['2026-12-24', 'из таблицы', 'TRUE', '2026-12-24T12:00:00.000Z']
  ];
  const mergedSame = [
    {date: '2026-12-23', text: 'вчера', answers: {good: false}, updatedAt: '2026-12-23T10:00:00.000Z'},
    {date: '2026-12-24', text: 'из таблицы', answers: {good: true}, updatedAt: '2026-12-24T12:00:00.000Z'}
  ];

  it('returns an empty days delta when merged rows already match the sheet', () => {
    const delta = sheet.diffDays(remoteDays, mergedSame, [{id: 'good'}]);
    assert.equal(delta.empty, false);
    assert.deepEqual(delta.updates, []);
    assert.deepEqual(delta.appends, []);
    assert.deepEqual(delta.deletes, []);
    assert.deepEqual(delta.addedColumns, []);
  });

  it('treats serial dates and boolean flags as unchanged', () => {
    const delta = sheet.diffDays(
      [['date', 'note', 'q_good', 'updated_at'], [46380, 'из таблицы', true, '2026-12-24T12:00:00.000Z']],
      [{date: '2026-12-24', text: 'из таблицы', answers: {good: true}, updatedAt: '2026-12-24T12:00:00.000Z'}],
      [{id: 'good'}]
    );
    assert.deepEqual(delta.updates, []);
    assert.deepEqual(delta.appends, []);
    assert.deepEqual(delta.deletes, []);
  });

  it('updates only the changed day row', () => {
    const delta = sheet.diffDays(
      remoteDays,
      [
        mergedSame[0],
        {date: '2026-12-24', text: 'правка заметки', answers: {good: true}, updatedAt: '2026-12-24T13:00:00.000Z'}
      ],
      [{id: 'good'}]
    );
    assert.equal(delta.updates.length, 1);
    assert.equal(delta.updates[0].row, 3);
    assert.equal(delta.updates[0].values[1], 'правка заметки');
    assert.deepEqual(delta.appends, []);
    assert.deepEqual(delta.deletes, []);
  });

  it('appends a new day and deletes a removed day row', () => {
    const appended = sheet.diffDays(
      remoteDays,
      [...mergedSame, {date: '2026-12-25', text: 'новый', answers: {good: true}, updatedAt: '2026-12-25T09:00:00.000Z'}],
      [{id: 'good'}]
    );
    assert.equal(appended.appends.length, 1);
    assert.equal(appended.appends[0][0], '2026-12-25');
    assert.deepEqual(appended.updates, []);

    const removed = sheet.diffDays(remoteDays, [mergedSame[1]], [{id: 'good'}]);
    assert.deepEqual(removed.deletes, [2]);
    assert.deepEqual(removed.updates, []);
    assert.deepEqual(removed.appends, []);
  });

  it('keeps the last duplicate date row and deletes the earlier one', () => {
    const delta = sheet.diffDays(
      [
        ['date', 'note', 'q_good', 'updated_at'],
        ['2026-12-24', 'первая', 'TRUE', '2026-12-24T10:00:00.000Z'],
        ['2026-12-24', 'вторая', 'FALSE', '2026-12-24T12:00:00.000Z']
      ],
      [{date: '2026-12-24', text: 'вторая', answers: {good: false}, updatedAt: '2026-12-24T12:00:00.000Z'}],
      [{id: 'good'}]
    );
    assert.deepEqual(delta.deletes, [2]);
    assert.deepEqual(delta.updates, []);
  });

  it('adds a missing question column without rewriting notes', () => {
    const delta = sheet.diffDays(
      remoteDays,
      [
        {...mergedSame[0], answers: {...mergedSame[0].answers}},
        {...mergedSame[1], answers: {...mergedSame[1].answers, useful: true}}
      ],
      [{id: 'good'}, {id: 'useful'}]
    );
    assert.deepEqual(delta.addedColumns, ['q_useful']);
    assert.equal(delta.columnWrites.length, 1);
    assert.equal(delta.columnWrites[0].column, 'q_useful');
    assert.deepEqual(delta.columnWrites[0].cells, [
      {row: 2, value: ''},
      {row: 3, value: 'TRUE'}
    ]);
    assert.deepEqual(delta.updates, []);
  });

  it('writes a generated question id back to the same row', () => {
    const delta = sheet.diffQuestions(
      [['id', 'title', 'yes', 'no', 'order'], ['', 'Гуляли?', 'Да', 'Нет', '1']],
      [{id: 'q-generated', title: 'Гуляли?', yes: 'Да', no: 'Нет'}]
    );
    assert.equal(delta.updates.length, 1);
    assert.equal(delta.updates[0].row, 2);
    assert.equal(delta.updates[0].values[0], 'q-generated');
    assert.deepEqual(delta.appends, []);
    assert.deepEqual(delta.deletes, []);
  });

  it('updates only changed question rows', () => {
    const delta = sheet.diffQuestions(
      [
        ['id', 'title', 'yes', 'no', 'order'],
        ['good', 'Как прошёл твой день?', 'Хорошо', 'Плохо', '1'],
        ['useful', 'Было что-то полезное?', 'Да, было', 'Не было', '2']
      ],
      [
        {id: 'good', title: 'Как прошёл твой день?', yes: 'Хорошо', no: 'Плохо'},
        {id: 'useful', title: 'Гуляли?', yes: 'Да', no: 'Нет'}
      ]
    );
    assert.equal(delta.updates.length, 1);
    assert.equal(delta.updates[0].row, 3);
    assert.equal(delta.updates[0].values[1], 'Гуляли?');
    assert.deepEqual(delta.appends, []);
    assert.deepEqual(delta.deletes, []);
  });

  it('returns an empty settings delta when values already match', () => {
    const delta = sheet.diffSettings(
      [['key', 'value'], ['name', 'Собачьи дни'], ['schema_version', '1']],
      {name: 'Собачьи дни', schema_version: 1}
    );
    assert.equal(delta.empty, false);
    assert.deepEqual(delta.updates, []);
  });
});

describe('days sheet order', () => {
  it('does not need reorder when dates already go newest first', () => {
    const rows = [
      ['date', 'note', 'q_good', 'updated_at', 'mood'],
      ['2026-12-25', 'сегодня', 'TRUE', '2026-12-25T09:00:00.000Z', 'свой'],
      ['2026-12-24', 'вчера', 'FALSE', '2026-12-24T10:00:00.000Z', '']
    ];
    assert.equal(sheet.daysSheetNeedsReorder(rows), false);
    assert.deepEqual(sheet.orderedDaysSheetRows(rows), rows);
  });

  it('reorders oldest-first rows and keeps an extra column with its date', () => {
    const rows = [
      ['date', 'note', 'q_good', 'updated_at', 'mood'],
      ['2026-12-23', 'позавчера', 'FALSE', '2026-12-23T10:00:00.000Z', 'старый'],
      ['2026-12-25', 'сегодня', 'TRUE', '2026-12-25T09:00:00.000Z', 'новый'],
      ['2026-12-24', 'вчера', 'TRUE', '2026-12-24T12:00:00.000Z', 'средний']
    ];
    assert.equal(sheet.daysSheetNeedsReorder(rows), true);
    assert.deepEqual(sheet.orderedDaysSheetRows(rows), [
      ['date', 'note', 'q_good', 'updated_at', 'mood'],
      ['2026-12-25', 'сегодня', 'TRUE', '2026-12-25T09:00:00.000Z', 'новый'],
      ['2026-12-24', 'вчера', 'TRUE', '2026-12-24T12:00:00.000Z', 'средний'],
      ['2026-12-23', 'позавчера', 'FALSE', '2026-12-23T10:00:00.000Z', 'старый']
    ]);
  });

  it('places a past day between neighboring dates', () => {
    const ordered = sheet.orderedDaysSheetRows([
      ['date', 'note', 'updated_at'],
      ['2026-12-25', 'сегодня', '2026-12-25T09:00:00.000Z'],
      ['2026-12-23', 'позавчера', '2026-12-23T10:00:00.000Z'],
      ['2026-12-24', 'вчера', '2026-12-24T12:00:00.000Z']
    ]);
    assert.deepEqual(ordered.map(row => row[0]), ['date', '2026-12-25', '2026-12-24', '2026-12-23']);
  });

  it('keeps undated rows below dated rows and drops blank rows', () => {
    const ordered = sheet.orderedDaysSheetRows([
      ['date', 'note', 'updated_at'],
      ['2026-12-24', 'вчера', '2026-12-24T12:00:00.000Z'],
      ['', '', ''],
      ['not-a-date', 'без даты', ''],
      ['2026-12-25', 'сегодня', '2026-12-25T09:00:00.000Z']
    ]);
    assert.deepEqual(ordered, [
      ['date', 'note', 'updated_at'],
      ['2026-12-25', 'сегодня', '2026-12-25T09:00:00.000Z'],
      ['2026-12-24', 'вчера', '2026-12-24T12:00:00.000Z'],
      ['not-a-date', 'без даты', '']
    ]);
    assert.equal(sheet.daysSheetNeedsReorder([
      ['date', 'note', 'updated_at'],
      ['2026-12-24', 'вчера', '2026-12-24T12:00:00.000Z'],
      ['', '', ''],
      ['2026-12-25', 'сегодня', '2026-12-25T09:00:00.000Z']
    ]), true);
  });
});

describe('days insert row', () => {
  const newestFirst = [
    ['date', 'note', 'q_good', 'updated_at', 'mood'],
    ['2026-12-25', 'сегодня', 'TRUE', '2026-12-25T09:00:00.000Z', 'новый'],
    ['2026-12-23', 'позавчера', 'FALSE', '2026-12-23T10:00:00.000Z', 'старый']
  ];

  it('inserts the newest date directly under the header', () => {
    assert.equal(sheet.dayInsertRow(newestFirst, '2026-12-26'), 2);
  });

  it('inserts a past date between neighboring days', () => {
    assert.equal(sheet.dayInsertRow(newestFirst, '2026-12-24'), 3);
  });

  it('inserts the oldest date after the last day', () => {
    assert.equal(sheet.dayInsertRow(newestFirst, '2026-12-22'), 4);
  });
});

describe('csv and migration', () => {
  it('exports days as CSV that other apps can open', () => {
    const csv = sheet.daysToCsv([
      {date: '2026-12-24', text: 'кофе, плед', answers: {good: true, useful: false}, cards: questions, updatedAt: '2026-12-24T10:00:00.000Z'}
    ], questions);
    assert.match(csv, /^date,note,q_good,q_useful,updated_at\n/);
    assert.match(csv, /"кофе, плед"/);
  });

  it('exports days as JSON with the same fields as CSV', () => {
    const entries = [
      {date: '2026-12-25', text: 'новый день', answers: {good: false}, cards: questions, updatedAt: '2026-12-25T09:00:00.000Z'},
      {date: '2026-12-24', text: 'кофе, плед', answers: {good: true, useful: false}, cards: questions, updatedAt: '2026-12-24T10:00:00.000Z'}
    ];
    const json = sheet.daysToJson(entries, questions);
    const parsed = JSON.parse(json);
    assert.equal(json.endsWith('\n'), true);
    assert.equal(json.includes('\n  '), true);
    assert.deepEqual(parsed, [
      {date: '2026-12-25', note: 'новый день', q_good: false, q_useful: null, updated_at: '2026-12-25T09:00:00.000Z'},
      {date: '2026-12-24', note: 'кофе, плед', q_good: true, q_useful: false, updated_at: '2026-12-24T10:00:00.000Z'}
    ]);
  });

  it('exports CSV days from newest date to oldest', () => {
    const csv = sheet.daysToCsv([
      {date: '2026-12-24', text: 'вчера', answers: {good: true, useful: false}, cards: questions, updatedAt: '2026-12-24T10:00:00.000Z'},
      {date: '2026-12-25', text: 'сегодня', answers: {good: false, useful: true}, cards: questions, updatedAt: '2026-12-25T09:00:00.000Z'}
    ], questions);
    const dates = csv.trim().split('\n').slice(1).map(line => line.split(',')[0]);
    assert.deepEqual(dates, ['2026-12-25', '2026-12-24']);
  });

  it('exports an empty diary as a JSON array', () => {
    assert.equal(sheet.daysToJson([], questions), '[]\n');
  });

  it('strips photo and audio from old IndexedDB records', () => {
    const migrated = sheet.migrateEntry({
      date: '2026-12-01',
      text: 'старый день',
      good: true,
      useful: false,
      photo: {size: 12},
      audio: {size: 8}
    });
    assert.equal(migrated.date, '2026-12-01');
    assert.equal(migrated.text, 'старый день');
    assert.equal(migrated.answers.good, true);
    assert.equal(migrated.answers.useful, false);
    assert.equal(migrated.photo, undefined);
    assert.equal(migrated.audio, undefined);
    assert.equal(migrated.dirty, true);
  });
});
