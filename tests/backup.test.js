'use strict';
const {describe, it} = require('node:test');
const assert = require('node:assert/strict');
const {BACKUP_FORMAT, BACKUP_SCHEMA, buildBackup, serializeBackup, parseBackup, mergeBackupDays} = require('../backup.js');

const sampleDay = {
  date: '2026-12-24',
  text: 'гуляли',
  answers: {good: true, useful: false},
  cards: [{id: 'good', title: 'Как прошёл твой день?', yes: 'Хорошо', no: 'Плохо'}],
  good: true,
  useful: false,
  updatedAt: '2026-12-24T18:00:00.000Z'
};

describe('journal backup format', () => {
  it('round-trips days and settings through JSON', () => {
    const snapshot = buildBackup({
      days: [sampleDay],
      settings: {name: 'Собачьи дни', cards: sampleDay.cards},
      exportedAt: '2026-12-24T19:00:00.000Z'
    });
    assert.equal(snapshot.format, BACKUP_FORMAT);
    assert.equal(snapshot.schema_version, BACKUP_SCHEMA);
    const parsed = parseBackup(serializeBackup(snapshot));
    assert.equal(parsed.days.length, 1);
    assert.equal(parsed.days[0].date, '2026-12-24');
    assert.equal(parsed.days[0].text, 'гуляли');
    assert.equal(parsed.days[0].answers.good, true);
    assert.equal(parsed.settings.name, 'Собачьи дни');
  });

  it('rejects files that are not a journal backup', () => {
    assert.throws(() => parseBackup('{"hello":true}'), {message: 'Это не файл дневника.'});
    assert.throws(() => parseBackup('not-json'), {message: 'Не удалось прочитать файл дневника.'});
  });

  it('skips days without a valid date', () => {
    const parsed = parseBackup(JSON.stringify({
      format: BACKUP_FORMAT,
      schema_version: BACKUP_SCHEMA,
      days: [{date: '24.12.2026', text: 'нет'}, sampleDay]
    }));
    assert.deepEqual(parsed.days.map(day => day.date), ['2026-12-24']);
  });
});

describe('journal backup merge', () => {
  it('takes file days when the local journal is empty', () => {
    const merged = mergeBackupDays([], [sampleDay]);
    assert.equal(merged.length, 1);
    assert.equal(merged[0].text, 'гуляли');
  });

  it('keeps the newer updatedAt when the same date exists twice', () => {
    const older = {...sampleDay, text: 'старое', updatedAt: '2026-12-24T10:00:00.000Z'};
    const newer = {...sampleDay, text: 'новое', updatedAt: '2026-12-24T20:00:00.000Z'};
    assert.equal(mergeBackupDays([older], [newer])[0].text, 'новое');
    assert.equal(mergeBackupDays([newer], [older])[0].text, 'новое');
  });

  it('keeps the local day when neither copy has updatedAt', () => {
    const local = {date: '2026-12-24', text: 'на устройстве', answers: {good: true}};
    const file = {date: '2026-12-24', text: 'из файла', answers: {good: false}};
    assert.equal(mergeBackupDays([local], [file])[0].text, 'на устройстве');
  });

  it('adds dates that exist only in the file', () => {
    const local = [{date: '2026-12-23', text: 'вчера', answers: {good: true}}];
    const file = [sampleDay];
    const merged = mergeBackupDays(local, file);
    assert.deepEqual(merged.map(day => day.date), ['2026-12-24', '2026-12-23']);
  });
});
