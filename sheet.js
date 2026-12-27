'use strict';
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else Object.assign(root, api);
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const SCHEMA_VERSION = 1;
  const DAY_FIXED = ['date', 'note', 'updated_at'];

  function flagColumn(id) {
    return 'q_' + String(id);
  }

  function questionIdFromColumn(column) {
    return String(column || '').startsWith('q_') ? String(column).slice(2) : '';
  }

  function parseBool(value) {
    if (typeof value === 'boolean') return value;
    if (typeof value === 'number') {
      if (value === 1) return true;
      if (value === 0) return false;
      return undefined;
    }
    const text = String(value ?? '').trim().toLowerCase();
    if (!text) return undefined;
    if (['true', '1', 'yes', 'y', 'да'].includes(text)) return true;
    if (['false', '0', 'no', 'n', 'нет'].includes(text)) return false;
    return undefined;
  }

  function boolCell(value) {
    if (value === true) return 'TRUE';
    if (value === false) return 'FALSE';
    return '';
  }

  function pad2(value) {
    return String(value).padStart(2, '0');
  }

  function serialToUtcMs(serial) {
    return Date.UTC(1899, 11, 30) + Number(serial) * 86400000;
  }

  function formatUtcDate(ms) {
    const date = new Date(ms);
    return date.getUTCFullYear() + '-' + pad2(date.getUTCMonth() + 1) + '-' + pad2(date.getUTCDate());
  }

  function parseSerialNumber(value) {
    if (typeof value === 'number' && Number.isFinite(value)) return value;
    const text = String(value ?? '').trim();
    if (/^\d+(\.\d+)?$/.test(text)) return Number(text);
    return null;
  }

  function parseSheetDate(value) {
    if (value == null || value === '') return '';
    const serial = parseSerialNumber(value);
    if (serial != null && serial >= 1) return formatUtcDate(serialToUtcMs(Math.floor(serial)));
    const text = String(value).trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return text;
    const dmy = text.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
    if (!dmy) return '';
    const day = Number(dmy[1]);
    const month = Number(dmy[2]);
    const year = Number(dmy[3]);
    if (month < 1 || month > 12 || day < 1 || day > 31) return '';
    return year + '-' + pad2(month) + '-' + pad2(day);
  }

  function parseSheetStamp(value) {
    if (value == null || value === '') return '';
    const serial = parseSerialNumber(value);
    if (serial != null && serial >= 1) return new Date(serialToUtcMs(serial)).toISOString();
    return String(value).trim();
  }

  function answerOf(entry, id) {
    if (entry?.answers && Object.prototype.hasOwnProperty.call(entry.answers, id)) return entry.answers[id];
    return entry?.[id];
  }

  function collectQuestionIds(entries, questions) {
    const ids = [];
    const seen = new Set();
    for (const q of questions || []) {
      if (q?.id && !seen.has(q.id)) {
        seen.add(q.id);
        ids.push(q.id);
      }
    }
    for (const entry of entries || []) {
      for (const q of entry.cards || []) {
        if (q?.id && !seen.has(q.id)) {
          seen.add(q.id);
          ids.push(q.id);
        }
      }
      for (const id of Object.keys(entry.answers || {})) {
        if (!seen.has(id)) {
          seen.add(id);
          ids.push(id);
        }
      }
    }
    return ids;
  }

  function daysToRows(entries, questions) {
    const ids = collectQuestionIds(entries, questions);
    const header = ['date', 'note', ...ids.map(flagColumn), 'updated_at'];
    const rows = [header];
    const ordered = [...(entries || [])].sort((a, b) => a.date.localeCompare(b.date));
    for (const entry of ordered) {
      rows.push([
        entry.date,
        entry.text || '',
        ...ids.map(id => boolCell(answerOf(entry, id))),
        entry.updatedAt || ''
      ]);
    }
    return rows;
  }

  function rowsToDays(rows, questions) {
    if (!Array.isArray(rows) || !rows.length) return [];
    const header = rows[0].map(v => String(v ?? '').trim());
    const dateIdx = header.indexOf('date');
    const noteIdx = header.indexOf('note');
    const updatedIdx = header.indexOf('updated_at');
    const flagIdx = header.map((name, i) => [questionIdFromColumn(name), i]).filter(([id]) => id);
    const fallback = (questions || []).map(q => ({...q}));
    const days = [];
    for (const row of rows.slice(1)) {
      const date = parseSheetDate(row?.[dateIdx]);
      if (!date) continue;
      const answers = {};
      for (const [id, i] of flagIdx) {
        const value = parseBool(row?.[i]);
        if (typeof value === 'boolean') answers[id] = value;
      }
      const cards = fallback.length ? fallback.map(q => ({...q})) : flagIdx.map(([id]) => ({id, title: id, yes: 'Да', no: 'Нет', shortYes: 'Да', shortNo: 'Нет', waiting: id}));
      const entry = {
        date,
        text: String(row?.[noteIdx] ?? ''),
        answers,
        cards,
        updatedAt: parseSheetStamp(row?.[updatedIdx]),
        dirty: false
      };
      if (typeof answers.good === 'boolean') entry.good = answers.good;
      if (typeof answers.useful === 'boolean') entry.useful = answers.useful;
      days.push(entry);
    }
    return days;
  }

  function questionsToRows(questions) {
    const rows = [['id', 'title', 'yes', 'no', 'order']];
    (questions || []).forEach((q, i) => {
      rows.push([q.id, q.title || '', q.yes || '', q.no || '', String(i + 1)]);
    });
    return rows;
  }

  function rowsToQuestions(rows) {
    if (!Array.isArray(rows) || rows.length < 2) return [];
    const header = rows[0].map(v => String(v ?? '').trim());
    const idx = name => header.indexOf(name);
    return rows.slice(1).map((row, i) => {
      const id = String(row?.[idx('id')] ?? '').trim();
      if (!id) return null;
      const title = String(row?.[idx('title')] ?? '').trim();
      const yes = String(row?.[idx('yes')] ?? '').trim() || 'Да';
      const no = String(row?.[idx('no')] ?? '').trim() || 'Нет';
      const order = Number(row?.[idx('order')] ?? i + 1);
      return {id, title, yes, no, shortYes: yes, shortNo: no, waiting: title || 'Вопрос', color: id === 'useful' ? '#2a342c' : '#3d271b', order};
    }).filter(Boolean).sort((a, b) => a.order - b.order).map(({order, ...q}) => q);
  }

  function questionFromSheet(id, title, yes, no) {
    return {
      id,
      title,
      yes,
      no,
      shortYes: yes,
      shortNo: no,
      waiting: title || 'Вопрос',
      color: id === 'useful' ? '#2a342c' : '#3d271b'
    };
  }

  function newQuestionId() {
    return 'q-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7);
  }

  function parseQuestionsSheet(rows) {
    const fail = () => {
      throw new Error('Не удалось прочитать вопросы из таблицы.');
    };
    if (!Array.isArray(rows) || !rows.length) return {empty: true, questions: []};
    const header = rows[0].map(v => String(v ?? '').trim());
    const idx = name => header.indexOf(name);
    const dataRows = rows.slice(1).filter(row => Array.isArray(row) && row.some(cell => String(cell ?? '').trim() !== ''));
    if (!dataRows.length) return {empty: true, questions: []};
    if (idx('title') < 0 || idx('yes') < 0 || idx('no') < 0) fail();
    const questions = [];
    const seen = new Set();
    dataRows.forEach((row, i) => {
      let id = idx('id') >= 0 ? String(row?.[idx('id')] ?? '').trim() : '';
      const title = String(row?.[idx('title')] ?? '').trim();
      const yes = String(row?.[idx('yes')] ?? '').trim();
      const no = String(row?.[idx('no')] ?? '').trim();
      if (!title || !yes || !no) fail();
      if (!id) id = newQuestionId();
      if (seen.has(id)) fail();
      seen.add(id);
      const rawOrder = idx('order') >= 0 ? Number(row?.[idx('order')]) : NaN;
      const order = Number.isFinite(rawOrder) ? rawOrder : i + 1;
      questions.push({...questionFromSheet(id, title, yes, no), order});
    });
    if (!questions.length || questions.length > 10) fail();
    return {
      empty: false,
      questions: questions.sort((a, b) => a.order - b.order).map(({order, ...q}) => q)
    };
  }

  function settingsToRows(settings) {
    return [
      ['key', 'value'],
      ['name', settings?.name || ''],
      ['schema_version', String(settings?.schema_version ?? SCHEMA_VERSION)]
    ];
  }

  function rowsToSettings(rows) {
    const out = {};
    if (!Array.isArray(rows)) return out;
    for (const row of rows.slice(1)) {
      const key = String(row?.[0] ?? '').trim();
      if (key) out[key] = String(row?.[1] ?? '');
    }
    return out;
  }

  function csvEscape(value) {
    const text = String(value ?? '');
    return /[",\n]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text;
  }

  function daysToCsv(entries, questions) {
    return daysToRows(entries, questions).map(row => row.map(csvEscape).join(',')).join('\n') + '\n';
  }

  function stamp(entry) {
    return entry?.updatedAt || '';
  }

  function mergeDays(localDays, remoteDays, pendingDeletes) {
    const deleted = new Set(pendingDeletes || []);
    const local = new Map((localDays || []).map(e => [e.date, e]));
    const remote = new Map((remoteDays || []).map(e => [e.date, e]));
    const dates = new Set([...local.keys(), ...remote.keys()]);
    const merged = [];
    for (const date of dates) {
      if (deleted.has(date)) continue;
      const loc = local.get(date);
      const rem = remote.get(date);
      if (loc?.dirty) {
        merged.push({...loc, dirty: true});
        continue;
      }
      if (loc && rem) {
        merged.push(stamp(rem) > stamp(loc) ? {...rem, dirty: false} : {...loc, dirty: false});
        continue;
      }
      if (rem && !loc) {
        merged.push({...rem, dirty: false});
        continue;
      }
      if (loc && !rem && loc.dirty) merged.push({...loc, dirty: true});
    }
    return merged.sort((a, b) => b.date.localeCompare(a.date));
  }

  function migrateEntry(raw) {
    const answers = {...(raw?.answers || {})};
    if (typeof raw?.good === 'boolean' && typeof answers.good !== 'boolean') answers.good = raw.good;
    if (typeof raw?.useful === 'boolean' && typeof answers.useful !== 'boolean') answers.useful = raw.useful;
    const cards = Array.isArray(raw?.cards) && raw.cards.length ? raw.cards.map(q => ({...q})) : undefined;
    const entry = {
      date: raw.date,
      text: String(raw?.text || ''),
      answers,
      cards,
      updatedAt: raw?.updatedAt || (raw?.date ? raw.date + 'T12:00:00.000Z' : ''),
      dirty: raw?.dirty === false ? false : true
    };
    if (typeof answers.good === 'boolean') entry.good = answers.good;
    if (typeof answers.useful === 'boolean') entry.useful = answers.useful;
    return entry;
  }

  return {
    SCHEMA_VERSION,
    DAY_FIXED,
    flagColumn,
    questionIdFromColumn,
    parseBool,
    daysToRows,
    rowsToDays,
    questionsToRows,
    rowsToQuestions,
    parseQuestionsSheet,
    settingsToRows,
    rowsToSettings,
    daysToCsv,
    mergeDays,
    migrateEntry
  };
});
