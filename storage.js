'use strict';
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else Object.assign(root, api);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  const sheetApi = typeof module === 'object' && module.exports ? require('./sheet.js') : root;
  const DB_NAME = 'days-journal';
  const DB_VERSION = 2;
  const PENDING_KEY = 'dog-days:pending-deletes';

  function migrate(entry) {
    return sheetApi.migrateEntry(entry);
  }

  function createMemoryBackend() {
    const days = new Map();
    let deletes = [];
    return {
      async open() {},
      async getAll() { return [...days.values()].map(v => ({...v, answers: {...(v.answers || {})}})); },
      async put(entry) { days.set(entry.date, entry); },
      async delete(date) { days.delete(date); },
      async clear() { days.clear(); },
      async getDeletes() { return [...deletes]; },
      async setDeletes(list) { deletes = [...list]; }
    };
  }

  function createIdbBackend() {
    let db;
    function tx(store, mode, act) {
      return new Promise((ok, fail) => {
        const t = db.transaction(store, mode);
        const req = act(t.objectStore(store));
        t.oncomplete = () => ok(req && 'result' in req ? req.result : undefined);
        t.onerror = t.onabort = () => fail(t.error || req?.error);
      });
    }
    return {
      open() {
        return new Promise((ok, fail) => {
          const req = indexedDB.open(DB_NAME, DB_VERSION);
          req.onupgradeneeded = () => {
            const next = req.result;
            if (!next.objectStoreNames.contains('days')) next.createObjectStore('days', {keyPath: 'date'});
            if (!next.objectStoreNames.contains('meta')) next.createObjectStore('meta', {keyPath: 'key'});
          };
          req.onsuccess = () => { db = req.result; ok(db); };
          req.onerror = () => fail(req.error);
        });
      },
      getAll() { return tx('days', 'readonly', s => s.getAll()); },
      put(entry) { return tx('days', 'readwrite', s => s.put(entry)); },
      delete(date) { return tx('days', 'readwrite', s => s.delete(date)); },
      async clear() {
        const all = await this.getAll();
        for (const entry of all) await this.delete(entry.date);
      },
      async getDeletes() {
        const row = await tx('meta', 'readonly', s => s.get(PENDING_KEY));
        return Array.isArray(row?.value) ? row.value : [];
      },
      setDeletes(list) {
        return tx('meta', 'readwrite', s => s.put({key: PENDING_KEY, value: list}));
      },
      get db() { return db; }
    };
  }

  function createDayStore(backend) {
    return {
      backend,
      async open() { await backend.open(); return backend.db || true; },
      async loadDays() {
        const raw = await backend.getAll();
        const days = [];
        for (const item of raw) {
          const entry = migrate(item);
          if (item.photo || item.audio || item.dirty !== entry.dirty || !item.updatedAt) await backend.put(entry);
          days.push(entry);
        }
        return days.sort((a, b) => b.date.localeCompare(a.date));
      },
      async saveDay(entry) {
        const next = migrate({...entry, dirty: true, updatedAt: new Date().toISOString()});
        await backend.put(next);
        const deletes = (await backend.getDeletes()).filter(d => d !== next.date);
        await backend.setDeletes(deletes);
        return next;
      },
      async deleteDay(date) {
        await backend.delete(date);
        const deletes = await backend.getDeletes();
        if (!deletes.includes(date)) deletes.push(date);
        await backend.setDeletes(deletes);
      },
      async replaceDays(entries) {
        await backend.clear();
        for (const entry of entries) await backend.put(migrate({...entry, dirty: !!entry.dirty}));
      },
      pendingDeletes() { return backend.getDeletes(); },
      clearPendingDeletes() { return backend.setDeletes([]); }
    };
  }

  return {createMemoryBackend, createIdbBackend, createDayStore, DB_NAME, DB_VERSION};
});
