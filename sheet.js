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
    const ordered = [...(entries || [])].sort((a, b) => b.date.localeCompare(a.date));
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

  function jsonFlag(value) {
    if (value === 'TRUE') return true;
    if (value === 'FALSE') return false;
    return null;
  }

  function daysToJson(entries, questions) {
    const rows = daysToRows(entries, questions);
    const header = rows[0] || [];
    const days = rows.slice(1).map(row => {
      const item = {};
      header.forEach((key, i) => {
        item[key] = String(key).startsWith('q_') ? jsonFlag(row[i]) : (row[i] ?? '');
      });
      return item;
    });
    return JSON.stringify(days, null, 2) + '\n';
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

  function headerIndex(header, name) {
    return (header || []).indexOf(name);
  }

  function sheetHeader(rows) {
    if (!Array.isArray(rows) || !rows.length) return [];
    return rows[0].map(v => String(v ?? '').trim());
  }

  function isBlankRow(row) {
    return !Array.isArray(row) || row.every(cell => String(cell ?? '').trim() === '');
  }

  function normalizedFlag(value) {
    const parsed = parseBool(value);
    if (parsed === true) return 'TRUE';
    if (parsed === false) return 'FALSE';
    return '';
  }

  function dayValuesForHeader(entry, header) {
    return (header || []).map(name => {
      if (name === 'date') return entry?.date || '';
      if (name === 'note') return entry?.text || '';
      if (name === 'updated_at') return entry?.updatedAt || '';
      const id = questionIdFromColumn(name);
      if (id) return boolCell(answerOf(entry, id));
      return '';
    });
  }

  function dayRowMatches(row, entry, header) {
    const dateIdx = headerIndex(header, 'date');
    const noteIdx = headerIndex(header, 'note');
    const updatedIdx = headerIndex(header, 'updated_at');
    if (parseSheetDate(row?.[dateIdx]) !== (entry?.date || '')) return false;
    if (String(row?.[noteIdx] ?? '') !== String(entry?.text || '')) return false;
    if (parseSheetStamp(row?.[updatedIdx]) !== String(entry?.updatedAt || '')) return false;
    for (let i = 0; i < header.length; i++) {
      const id = questionIdFromColumn(header[i]);
      if (!id) continue;
      if (normalizedFlag(row?.[i]) !== boolCell(answerOf(entry, id))) return false;
    }
    return true;
  }

  function diffDays(remoteRows, mergedDays, questions) {
    const header = sheetHeader(remoteRows);
    const empty = !header.length;
    const existingIds = header.map(questionIdFromColumn).filter(Boolean);
    const neededIds = collectQuestionIds(mergedDays, questions);
    const addedColumns = neededIds.filter(id => !existingIds.includes(id)).map(flagColumn);
    const nextHeader = header.concat(addedColumns);
    const indexed = [];
    const lastByDate = new Map();
    (remoteRows || []).slice(1).forEach((row, i) => {
      if (isBlankRow(row)) return;
      const date = parseSheetDate(row?.[headerIndex(header, 'date')]);
      if (!date) return;
      const item = {row: i + 2, date, values: row};
      indexed.push(item);
      lastByDate.set(date, item);
    });
    const deletes = [];
    for (const item of indexed) {
      if (lastByDate.get(item.date) !== item) deletes.push(item.row);
    }
    const mergedByDate = new Map((mergedDays || []).map(entry => [entry.date, entry]));
    const updates = [];
    const appends = [];
    for (const [date, item] of lastByDate) {
      const entry = mergedByDate.get(date);
      if (!entry) {
        deletes.push(item.row);
        continue;
      }
      if (!dayRowMatches(item.values, entry, header)) {
        updates.push({row: item.row, date, values: dayValuesForHeader(entry, nextHeader)});
      }
    }
    for (const entry of mergedDays || []) {
      if (!lastByDate.has(entry.date)) appends.push(dayValuesForHeader(entry, nextHeader.length ? nextHeader : ['date', 'note', ...neededIds.map(flagColumn), 'updated_at']));
    }
    const columnWrites = addedColumns.map(column => {
      const id = questionIdFromColumn(column);
      return {
        column,
        cells: [...lastByDate.values()]
          .filter(item => mergedByDate.has(item.date) && !deletes.includes(item.row))
          .map(item => ({row: item.row, value: boolCell(answerOf(mergedByDate.get(item.date), id))}))
      };
    });
    deletes.sort((a, b) => a - b);
    return {empty, header: nextHeader, addedColumns, columnWrites, updates, appends, deletes};
  }

  function padRow(row, width) {
    const next = [...(row || [])];
    while (next.length < width) next.push('');
    return next;
  }

  function daysSheetWidth(rows) {
    return Math.max(0, ...(rows || []).map(row => (Array.isArray(row) ? row.length : 0)));
  }

  function splitDaysSheetRows(rows) {
    const header = sheetHeader(rows);
    const dateIdx = headerIndex(header, 'date');
    const dated = [];
    const undated = [];
    (rows || []).slice(1).forEach(row => {
      if (isBlankRow(row)) return;
      const date = parseSheetDate(row?.[dateIdx]);
      if (date) dated.push({date, values: row});
      else undated.push({date: '', values: row});
    });
    return {header, dated, undated};
  }

  function orderedDaysSheetRows(rows) {
    if (!Array.isArray(rows) || !rows.length) return [];
    const width = daysSheetWidth(rows);
    const {dated, undated} = splitDaysSheetRows(rows);
    dated.sort((a, b) => b.date.localeCompare(a.date));
    return [
      padRow(rows[0], width),
      ...dated.map(item => padRow(item.values, width)),
      ...undated.map(item => padRow(item.values, width))
    ];
  }

  function daysSheetNeedsReorder(rows) {
    if (!Array.isArray(rows) || rows.length < 2) return false;
    const current = [];
    (rows || []).slice(1).forEach(row => {
      if (!isBlankRow(row)) current.push(row);
    });
    const ordered = orderedDaysSheetRows(rows).slice(1);
    if (current.length !== ordered.length) return true;
    const width = daysSheetWidth(rows);
    return current.some((row, i) => padRow(row, width).join('\0') !== ordered[i].join('\0'));
  }

  function dayInsertRow(rows, date) {
    const header = sheetHeader(rows);
    const dateIdx = headerIndex(header, 'date');
    const target = String(date || '');
    const data = (rows || []).slice(1);
    for (let i = 0; i < data.length; i++) {
      if (isBlankRow(data[i])) continue;
      const rowDate = parseSheetDate(data[i]?.[dateIdx]);
      if (rowDate && rowDate < target) return i + 2;
    }
    return (rows || []).length + 1;
  }

  function questionRowValues(question, order) {
    return [question.id, question.title || '', question.yes || '', question.no || '', String(order)];
  }

  function diffQuestions(remoteRows, mergedQuestions) {
    const header = sheetHeader(remoteRows);
    const empty = !header.length || !(remoteRows || []).slice(1).some(row => !isBlankRow(row));
    const idIdx = Math.max(0, headerIndex(header, 'id'));
    const titleIdx = headerIndex(header, 'title');
    const yesIdx = headerIndex(header, 'yes');
    const noIdx = headerIndex(header, 'no');
    const orderIdx = headerIndex(header, 'order');
    const remoteItems = [];
    (remoteRows || []).slice(1).forEach((row, i) => {
      if (isBlankRow(row)) return;
      remoteItems.push({
        row: i + 2,
        id: String(row?.[idIdx] ?? '').trim(),
        title: String(row?.[titleIdx] ?? '').trim(),
        yes: String(row?.[yesIdx] ?? '').trim(),
        no: String(row?.[noIdx] ?? '').trim(),
        order: String(row?.[orderIdx] ?? '').trim()
      });
    });
    const usedRows = new Set();
    const updates = [];
    const appends = [];
    (mergedQuestions || []).forEach((question, i) => {
      const order = i + 1;
      const values = questionRowValues(question, order);
      let match = remoteItems.find(item => item.id && item.id === question.id && !usedRows.has(item.row));
      if (!match) match = remoteItems.find(item => !item.id && item.title === question.title && item.yes === question.yes && item.no === question.no && !usedRows.has(item.row));
      if (!match) {
        appends.push(values);
        return;
      }
      usedRows.add(match.row);
      if (match.id !== question.id || match.title !== (question.title || '') || match.yes !== (question.yes || '') || match.no !== (question.no || '') || match.order !== String(order)) {
        updates.push({row: match.row, values});
      }
    });
    const deletes = remoteItems.filter(item => !usedRows.has(item.row)).map(item => item.row);
    return {empty, updates, appends, deletes};
  }

  function diffSettings(remoteRows, settings) {
    const header = sheetHeader(remoteRows);
    const empty = !header.length;
    const current = rowsToSettings(remoteRows);
    const next = {
      name: settings?.name || '',
      schema_version: String(settings?.schema_version ?? SCHEMA_VERSION)
    };
    const updates = [];
    if (!empty) {
      (remoteRows || []).slice(1).forEach((row, i) => {
        const key = String(row?.[0] ?? '').trim();
        if (key === 'name' && String(row?.[1] ?? '') !== next.name) updates.push({row: i + 2, values: ['name', next.name]});
        if (key === 'schema_version' && String(row?.[1] ?? '') !== next.schema_version) updates.push({row: i + 2, values: ['schema_version', next.schema_version]});
      });
      if (!Object.prototype.hasOwnProperty.call(current, 'name')) updates.push({row: (remoteRows || []).length + 1, values: ['name', next.name], append: true});
    }
    return {empty, updates, values: settingsToRows(settings)};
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
    daysToJson,
    mergeDays,
    diffDays,
    daysSheetNeedsReorder,
    orderedDaysSheetRows,
    dayInsertRow,
    diffQuestions,
    diffSettings,
    migrateEntry
  };
});
