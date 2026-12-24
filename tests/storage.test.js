'use strict';
const {describe, it, beforeEach} = require('node:test');
const assert = require('node:assert/strict');
const {createMemoryBackend, createDayStore} = require('../storage.js');

describe('day store', () => {
  let store;
  beforeEach(async () => {
    store = createDayStore(createMemoryBackend());
    await store.open();
  });

  it('saves a text note and boolean flags without photo or audio', async () => {
    await store.saveDay({
      date: '2026-12-24',
      text: 'тихий день',
      answers: {good: true, useful: false},
      cards: [{id: 'good'}, {id: 'useful'}],
      photo: {size: 10},
      audio: {size: 4}
    });
    const days = await store.loadDays();
    assert.equal(days.length, 1);
    assert.equal(days[0].text, 'тихий день');
    assert.equal(days[0].answers.good, true);
    assert.equal(days[0].photo, undefined);
    assert.equal(days[0].audio, undefined);
    assert.equal(days[0].dirty, true);
    assert.ok(days[0].updatedAt);
  });

  it('deletes a day and remembers the pending cloud delete', async () => {
    await store.saveDay({date: '2026-12-24', text: '', answers: {good: true}, cards: [{id: 'good'}]});
    await store.deleteDay('2026-12-24');
    assert.equal((await store.loadDays()).length, 0);
    assert.deepEqual(await store.pendingDeletes(), ['2026-12-24']);
  });

  it('replaces local cache after a successful sync and clears dirty flags', async () => {
    await store.saveDay({date: '2026-12-24', text: 'локально', answers: {good: true}, cards: [{id: 'good'}]});
    await store.replaceDays([
      {date: '2026-12-24', text: 'из таблицы', answers: {good: false}, cards: [{id: 'good'}], updatedAt: '2026-12-24T12:00:00.000Z', dirty: false}
    ]);
    await store.clearPendingDeletes();
    const days = await store.loadDays();
    assert.equal(days[0].text, 'из таблицы');
    assert.equal(days[0].dirty, false);
    assert.deepEqual(await store.pendingDeletes(), []);
  });
});
