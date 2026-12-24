'use strict';
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else Object.assign(root, api);
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const BACKUP_FORMAT = 'dog-days-journal';
  const BACKUP_SCHEMA = 1;
  const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

  function normalizeDay(raw) {
    const date = String(raw?.date || '');
    if (!DATE_RE.test(date)) return null;
    const answers = {...(raw?.answers || {})};
    if (typeof raw?.good === 'boolean' && typeof answers.good !== 'boolean') answers.good = raw.good;
    if (typeof raw?.useful === 'boolean' && typeof answers.useful !== 'boolean') answers.useful = raw.useful;
    const entry = {
      date,
      text: String(raw?.text || ''),
      answers,
      updatedAt: raw?.updatedAt ? String(raw.updatedAt) : ''
    };
    if (Array.isArray(raw?.cards) && raw.cards.length) entry.cards = raw.cards.map(card => ({...card}));
    if (typeof answers.good === 'boolean') entry.good = answers.good;
    if (typeof answers.useful === 'boolean') entry.useful = answers.useful;
    return entry;
  }

  function normalizeSettings(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const name = String(raw.name || '').trim();
    const cards = Array.isArray(raw.cards) ? raw.cards.filter(card => card && card.id).map(card => ({...card})) : [];
    if (!name && !cards.length) return null;
    return {name, cards};
  }

  function buildBackup({days, settings, exportedAt} = {}) {
    return {
      format: BACKUP_FORMAT,
      schema_version: BACKUP_SCHEMA,
      exported_at: exportedAt || new Date().toISOString(),
      settings: normalizeSettings(settings) || {name: '', cards: []},
      days: (days || []).map(normalizeDay).filter(Boolean).sort((a, b) => a.date.localeCompare(b.date))
    };
  }

  function serializeBackup(snapshot) {
    return JSON.stringify(snapshot, null, 2) + '\n';
  }

  function parseBackup(text) {
    let data;
    try {
      data = JSON.parse(String(text || ''));
    } catch {
      throw new Error('Не удалось прочитать файл дневника.');
    }
    if (!data || data.format !== BACKUP_FORMAT || !Array.isArray(data.days)) {
      throw new Error('Это не файл дневника.');
    }
    return {
      format: BACKUP_FORMAT,
      schema_version: Number(data.schema_version) || BACKUP_SCHEMA,
      exported_at: data.exported_at || '',
      settings: normalizeSettings(data.settings),
      days: data.days.map(normalizeDay).filter(Boolean)
    };
  }

  function stamp(entry) {
    return entry?.updatedAt || '';
  }

  function mergeBackupDays(localDays, fileDays) {
    const local = new Map((localDays || []).map(normalizeDay).filter(Boolean).map(day => [day.date, day]));
    const file = new Map((fileDays || []).map(normalizeDay).filter(Boolean).map(day => [day.date, day]));
    const dates = new Set([...local.keys(), ...file.keys()]);
    const merged = [];
    for (const date of dates) {
      const loc = local.get(date);
      const rem = file.get(date);
      if (loc && rem) merged.push(stamp(rem) > stamp(loc) ? rem : loc);
      else merged.push(loc || rem);
    }
    return merged.sort((a, b) => b.date.localeCompare(a.date));
  }

  return {
    BACKUP_FORMAT,
    BACKUP_SCHEMA,
    buildBackup,
    serializeBackup,
    parseBackup,
    mergeBackupDays,
    normalizeDay
  };
});
