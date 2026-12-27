'use strict';
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else Object.assign(root, api);
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const MONTHS_EN = {
    january: 1, february: 2, march: 3, april: 4, may: 5, june: 6,
    july: 7, august: 8, september: 9, october: 10, november: 11, december: 12
  };
  const MONTHS_RU = {
    января: 1, февраля: 2, марта: 3, апреля: 4, мая: 5, июня: 6,
    июля: 7, августа: 8, сентября: 9, октября: 10, ноября: 11, декабря: 12
  };

  function pad2(value) {
    return String(value).padStart(2, '0');
  }

  function ymd(year, month, day) {
    if (month < 1 || month > 12 || day < 1 || day > 31) return '';
    return year + '-' + pad2(month) + '-' + pad2(day);
  }

  function zonedParts(ms, timeZone) {
    const opts = {
      year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
    };
    if (timeZone) opts.timeZone = timeZone;
    const parts = {};
    for (const part of new Intl.DateTimeFormat('en-CA', opts).formatToParts(new Date(ms))) {
      if (part.type !== 'literal') parts[part.type] = part.value;
    }
    return {date: parts.year + '-' + parts.month + '-' + parts.day, time: parts.hour + ':' + parts.minute};
  }

  function parseImportDate(value, timeZone) {
    if (value == null || value === '') return null;
    if (typeof value === 'number' && Number.isFinite(value)) {
      const ms = value < 1e12 ? value * 1000 : value;
      return zonedParts(ms, timeZone);
    }
    const text = String(value).trim();
    if (!text) return null;
    if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return {date: text, time: ''};
    const dmy = text.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
    if (dmy) {
      const date = ymd(Number(dmy[3]), Number(dmy[2]), Number(dmy[1]));
      return date ? {date, time: ''} : null;
    }
    if (/^\d+(\.\d+)?$/.test(text)) {
      const num = Number(text);
      const ms = num < 1e12 ? num * 1000 : num;
      return zonedParts(ms, timeZone);
    }
    const localIso = text.match(/^(\d{4}-\d{2}-\d{2})[T ](\d{2}):(\d{2})(?::\d{2}(?:\.\d+)?)?$/);
    if (localIso) return {date: localIso[1], time: localIso[2] + ':' + localIso[3]};
    const iso = Date.parse(text);
    if (!Number.isNaN(iso) && /\d{4}-\d{2}-\d{2}T/.test(text)) return zonedParts(iso, timeZone);
    const long = text.replace(/^[^,]+,\s*/, '');
    const en = long.match(/^(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})$/);
    if (en) {
      const month = MONTHS_EN[en[2].toLowerCase()];
      const date = month ? ymd(Number(en[3]), month, Number(en[1])) : '';
      return date ? {date, time: ''} : null;
    }
    const ru = long.match(/^(\d{1,2})\s+([А-Яа-яЁё]+)\s+(\d{4})$/);
    if (ru) {
      const month = MONTHS_RU[ru[2].toLowerCase()];
      const date = month ? ymd(Number(ru[3]), month, Number(ru[1])) : '';
      return date ? {date, time: ''} : null;
    }
    return null;
  }

  function parseCsv(text) {
    const rows = [];
    let row = [];
    let cell = '';
    let quoted = false;
    const src = String(text ?? '').replace(/^\uFEFF/, '');
    for (let i = 0; i < src.length; i++) {
      const ch = src[i];
      if (quoted) {
        if (ch === '"') {
          if (src[i + 1] === '"') { cell += '"'; i++; }
          else quoted = false;
        } else cell += ch;
        continue;
      }
      if (ch === '"') { quoted = true; continue; }
      if (ch === ',') { row.push(cell); cell = ''; continue; }
      if (ch === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; continue; }
      if (ch === '\r') continue;
      cell += ch;
    }
    if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
    if (rows.length && rows[rows.length - 1].every(v => v === '')) rows.pop();
    return rows;
  }

  function assembleImportDays(records, {today} = {}) {
    const groups = new Map();
    (records || []).forEach((record, index) => {
      const date = String(record?.date || '');
      const text = String(record?.text || '').trim();
      if (!date || !text) return;
      if (today && date > today) return;
      if (!groups.has(date)) groups.set(date, []);
      groups.get(date).push({...record, text, index});
    });
    const days = [];
    for (const [date, items] of groups) {
      items.sort((a, b) => {
        const time = String(a.time || '').localeCompare(String(b.time || ''));
        return time || a.index - b.index;
      });
      const text = items.map(item => item.text).filter(Boolean).join('\n\n');
      if (!text) continue;
      const restoreAnswers = items.some(item => item.restoreAnswers);
      const answers = {};
      if (restoreAnswers) {
        for (const item of items) {
          for (const [id, value] of Object.entries(item.answers || {})) {
            if (typeof value === 'boolean' && typeof answers[id] !== 'boolean') answers[id] = value;
          }
        }
      }
      days.push({
        date,
        text,
        answers: restoreAnswers ? answers : null,
        restoreAnswers,
        cards: items.find(item => item.cards)?.cards
      });
    }
    return days.sort((a, b) => a.date.localeCompare(b.date));
  }

  function emptyResult(error) {
    return {ok: false, needsMapping: false, error: error || '', format: '', fields: [], sampleRows: [], records: [], days: []};
  }

  function okResult(format, records, input) {
    const days = assembleImportDays(records, {today: input.today}).map(day => ({
      ...day,
      cards: (input.questions || []).map(q => ({...q}))
    }));
    if (!days.length) return emptyResult('В файле не нашлось записей с датой и текстом.');
    return {ok: true, needsMapping: false, error: '', format, fields: [], sampleRows: [], records, days};
  }

  function parseBool(value) {
    if (typeof value === 'boolean') return value;
    if (typeof value === 'number') {
      if (value === 1) return true;
      if (value === 0) return false;
      return undefined;
    }
    const text = String(value ?? '').trim().toLowerCase();
    if (!text || text === 'null') return undefined;
    if (['true', '1', 'yes', 'y', 'да'].includes(text)) return true;
    if (['false', '0', 'no', 'n', 'нет'].includes(text)) return false;
    return undefined;
  }

  function answersFromObject(obj) {
    const answers = {};
    for (const [key, value] of Object.entries(obj || {})) {
      if (!String(key).startsWith('q_')) continue;
      const parsed = parseBool(value);
      if (typeof parsed === 'boolean') answers[String(key).slice(2)] = parsed;
    }
    return answers;
  }

  function recordFromDate(parsed, text, extra) {
    if (!parsed) return null;
    return {date: parsed.date, time: parsed.time || extra?.time || '', text: String(text ?? ''), answers: extra?.answers ?? null, restoreAnswers: !!extra?.restoreAnswers};
  }

  function headerIndex(header, name) {
    const want = String(name).toLowerCase();
    return header.findIndex(cell => String(cell ?? '').trim().toLowerCase() === want);
  }

  function parseOwnCsv(text, input) {
    const rows = parseCsv(text);
    if (rows.length < 1) return null;
    const header = rows[0].map(v => String(v ?? '').trim());
    const dateIdx = headerIndex(header, 'date');
    const noteIdx = headerIndex(header, 'note');
    if (dateIdx < 0 || noteIdx < 0) return null;
    const own = header.some(name => name.toLowerCase().startsWith('q_') || name.toLowerCase() === 'updated_at');
    if (!own) return null;
    const flagIdx = header.map((name, i) => [name.toLowerCase().startsWith('q_') ? name.slice(2) : '', i]).filter(([id]) => id);
    const records = [];
    for (const row of rows.slice(1)) {
      const parsed = parseImportDate(row?.[dateIdx], input.timeZone);
      const answers = {};
      for (const [id, i] of flagIdx) {
        const value = parseBool(row?.[i]);
        if (typeof value === 'boolean') answers[id] = value;
      }
      const record = recordFromDate(parsed, row?.[noteIdx], {answers, restoreAnswers: true});
      if (record) records.push(record);
    }
    return okResult('own-csv', records, input);
  }

  function parseOwnJson(data, input) {
    if (!Array.isArray(data) || !data.length) return null;
    if (!data.every(item => item && typeof item === 'object' && 'date' in item && 'note' in item)) return null;
    const records = [];
    for (const item of data) {
      const parsed = parseImportDate(item.date, input.timeZone);
      const record = recordFromDate(parsed, item.note, {answers: answersFromObject(item), restoreAnswers: true});
      if (record) records.push(record);
    }
    return okResult('own-json', records, input);
  }

  function decodeText(input) {
    if (input.text != null && input.text !== '') return String(input.text);
    if (!input.bytes) return '';
    const bytes = input.bytes instanceof Uint8Array ? input.bytes : new Uint8Array(input.bytes);
    return new TextDecoder('utf-8').decode(bytes);
  }

  function stripHtml(value) {
    return String(value ?? '')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/p>/gi, '\n')
      .replace(/<[^>]+>/g, '')
      .replace(/&nbsp;/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }

  function classText(html, className) {
    const re = new RegExp('<[^>]*class="[^"]*\\b' + className + '\\b[^"]*"[^>]*>([\\s\\S]*?)</[^>]+>', 'i');
    const match = String(html).match(re);
    return match ? stripHtml(match[1]) : '';
  }

  function classTexts(html, className) {
    const re = new RegExp('<[^>]*class="[^"]*\\b' + className + '\\b[^"]*"[^>]*>([\\s\\S]*?)</[^>]+>', 'gi');
    const out = [];
    let match;
    while ((match = re.exec(String(html)))) out.push(stripHtml(match[1]));
    return out.filter(Boolean);
  }

  function xmlTag(block, tag) {
    const match = String(block).match(new RegExp('<' + tag + '[^>]*>([\\s\\S]*?)</' + tag + '>', 'i'));
    return match ? match[1].trim() : '';
  }

  function parseDayOneJson(data, input) {
    if (!data || !Array.isArray(data.entries)) return null;
    const records = [];
    for (const item of data.entries) {
      const parsed = parseImportDate(item?.creationDate, item?.timeZone || input.timeZone);
      const record = recordFromDate(parsed, item?.text, {restoreAnswers: false});
      if (record) records.push(record);
    }
    return okResult('day-one-json', records, input);
  }

  function parseDayOneCsv(text, input) {
    const rows = parseCsv(text);
    if (!rows.length) return null;
    const header = rows[0].map(v => String(v ?? '').trim());
    const dateIdx = headerIndex(header, 'date');
    const textIdx = headerIndex(header, 'text');
    if (dateIdx < 0 || textIdx < 0 || headerIndex(header, 'note') >= 0) return null;
    const records = [];
    for (const row of rows.slice(1)) {
      const record = recordFromDate(parseImportDate(row?.[dateIdx], input.timeZone), row?.[textIdx], {restoreAnswers: false});
      if (record) records.push(record);
    }
    return okResult('day-one-csv', records, input);
  }

  function parseDaylioCsv(text, input) {
    const rows = parseCsv(text);
    if (!rows.length) return null;
    const header = rows[0].map(v => String(v ?? '').trim());
    const dateIdx = headerIndex(header, 'full_date');
    const noteIdx = headerIndex(header, 'note');
    if (dateIdx < 0 || noteIdx < 0) return null;
    const titleIdx = headerIndex(header, 'note_title');
    const timeIdx = headerIndex(header, 'time');
    const records = [];
    for (const row of rows.slice(1)) {
      const note = String(row?.[noteIdx] ?? '').trim();
      const title = titleIdx >= 0 ? String(row?.[titleIdx] ?? '').trim() : '';
      const parsed = parseImportDate(row?.[dateIdx], input.timeZone);
      if (parsed && timeIdx >= 0 && row?.[timeIdx]) parsed.time = String(row[timeIdx]).trim();
      const record = recordFromDate(parsed, note || title, {restoreAnswers: false});
      if (record) records.push(record);
    }
    return okResult('daylio-csv', records, input);
  }

  function journeyItems(data) {
    if (Array.isArray(data)) return data.every(item => item && 'date_journal' in item && 'text' in item) ? data : null;
    if (data && typeof data === 'object' && 'date_journal' in data && 'text' in data) return [data];
    return null;
  }

  function parseJourneyJson(data, input) {
    const items = journeyItems(data);
    if (!items) return null;
    const records = [];
    for (const item of items) {
      const record = recordFromDate(parseImportDate(item.date_journal, input.timeZone), item.text, {restoreAnswers: false});
      if (record) records.push(record);
    }
    return okResult('journey-json', records, input);
  }

  function parseDiaroXml(text, input) {
    if (!/diaro_entries/i.test(text)) return null;
    const table = text.match(/<table[^>]*name="diaro_entries"[^>]*>([\s\S]*?)<\/table>/i);
    const body = table ? table[1] : text;
    const records = [];
    const rows = body.match(/<r\b[^>]*>[\s\S]*?<\/r>/gi) || [];
    for (const row of rows) {
      const title = xmlTag(row, 'title');
      const note = xmlTag(row, 'text');
      const joined = [title, note].filter(Boolean).join('\n\n');
      const record = recordFromDate(parseImportDate(xmlTag(row, 'date'), input.timeZone), joined, {restoreAnswers: false});
      if (record) records.push(record);
    }
    return okResult('diaro-xml', records, input);
  }

  function parseAppleHtml(text, name, input) {
    if (!/pageHeader/i.test(text) && !/\.html?$/i.test(name || '')) return null;
    if (!/pageHeader|reflectionPrompt|class="p2"/i.test(text)) return null;
    let parsed = parseImportDate(classText(text, 'pageHeader'), input.timeZone);
    if (!parsed) {
      const fileDate = String(name || '').match(/(\d{4}-\d{2}-\d{2})/);
      parsed = fileDate ? parseImportDate(fileDate[1], input.timeZone) : null;
    }
    const prompt = classText(text, 'reflectionPrompt');
    const body = [...classTexts(text, 'p2'), ...classTexts(text, 'p3')].join('\n\n') || stripHtml(text);
    const joined = [prompt, body].filter(Boolean).join('\n\n');
    const record = recordFromDate(parsed, joined, {restoreAnswers: false});
    return okResult('apple-journal', record ? [record] : [], input);
  }

  function parseDiariumJson(data, input) {
    if (!Array.isArray(data) || !data.length) return null;
    if (!data.every(item => item && typeof item === 'object' && 'date' in item && ('html' in item || 'heading' in item))) return null;
    const records = [];
    for (const item of data) {
      const html = stripHtml(item.html);
      const text = html || String(item.heading || '');
      const record = recordFromDate(parseImportDate(item.date, input.timeZone), text, {restoreAnswers: false});
      if (record) records.push(record);
    }
    return okResult('diarium-json', records, input);
  }

  const DATE_FIELDS = ['date', 'full_date', 'created', 'creationdate', 'datetime', 'day', 'дата'];
  const TEXT_FIELDS = ['text', 'note', 'content', 'body', 'html', 'заметка', 'текст', 'entry'];

  function mappingResult(fields, sampleRows) {
    return {ok: false, needsMapping: true, error: '', format: '', fields, sampleRows, records: [], days: []};
  }

  function namedIndexes(header, names) {
    return header.map((name, i) => names.includes(String(name ?? '').trim().toLowerCase()) ? i : -1).filter(i => i >= 0);
  }

  function confidentDates(records, total) {
    if (!total) return false;
    return records.length / total >= 0.8;
  }

  function parseMappedCsv(text, input) {
    const rows = parseCsv(text);
    if (!rows.length) return emptyResult('В файле не нашлось записей с датой и текстом.');
    const header = rows[0].map(v => String(v ?? '').trim());
    const data = rows.slice(1).filter(row => row.some(cell => String(cell ?? '').trim() !== ''));
    let dateIdx = -1;
    let textIdx = -1;
    if (input.mapping?.dateField && input.mapping?.textField) {
      dateIdx = headerIndex(header, input.mapping.dateField);
      textIdx = headerIndex(header, input.mapping.textField);
    } else {
      const dateIdxs = namedIndexes(header, DATE_FIELDS);
      const textIdxs = namedIndexes(header, TEXT_FIELDS);
      if (dateIdxs.length === 1 && textIdxs.length === 1) {
        dateIdx = dateIdxs[0];
        textIdx = textIdxs[0];
      } else {
        return mappingResult(header, data.slice(0, 5));
      }
    }
    if (dateIdx < 0 || textIdx < 0) return mappingResult(header, data.slice(0, 5));
    const records = [];
    for (const row of data) {
      const record = recordFromDate(parseImportDate(row?.[dateIdx], input.timeZone), row?.[textIdx], {restoreAnswers: false});
      if (record) records.push(record);
    }
    if (!input.mapping && !confidentDates(records, data.length)) return mappingResult(header, data.slice(0, 5));
    return okResult('csv', records, input);
  }

  function jsonObjects(data) {
    if (Array.isArray(data) && data.every(item => item && typeof item === 'object' && !Array.isArray(item))) return data;
    if (data && typeof data === 'object') {
      for (const value of Object.values(data)) {
        if (Array.isArray(value) && value.length && value.every(item => item && typeof item === 'object' && !Array.isArray(item))) return value;
      }
    }
    return null;
  }

  function parseMappedJson(data, input) {
    const items = jsonObjects(data);
    if (!items || !items.length) return emptyResult('В файле не нашлось записей с датой и текстом.');
    const fields = [...new Set(items.flatMap(item => Object.keys(item)))];
    let dateField = input.mapping?.dateField;
    let textField = input.mapping?.textField;
    if (!dateField || !textField) {
      const dateFields = fields.filter(name => DATE_FIELDS.includes(name.toLowerCase()));
      const textFields = fields.filter(name => TEXT_FIELDS.includes(name.toLowerCase()));
      if (dateFields.length === 1 && textFields.length === 1) {
        dateField = dateFields[0];
        textField = textFields[0];
      } else {
        return mappingResult(fields, items.slice(0, 5).map(item => fields.map(name => String(item[name] ?? ''))));
      }
    }
    const records = [];
    for (const item of items) {
      let text = item[textField];
      if (String(textField).toLowerCase() === 'html') text = stripHtml(text);
      const record = recordFromDate(parseImportDate(item[dateField], input.timeZone), text, {restoreAnswers: false});
      if (record) records.push(record);
    }
    if (!input.mapping && !confidentDates(records, items.length)) {
      return mappingResult(fields, items.slice(0, 5).map(item => fields.map(name => String(item[name] ?? ''))));
    }
    return okResult('json', records, input);
  }

  function parseMarkdown(text, input) {
    const lines = String(text ?? '').split(/\r?\n/);
    const records = [];
    let current = null;
    const dateLine = /^(?:#{1,6}\s*)?(\d{4}-\d{2}-\d{2}|\d{1,2}\.\d{1,2}\.\d{4})\s*$/;
    for (const line of lines) {
      const match = line.trim().match(dateLine);
      if (match) {
        if (current) records.push(current);
        const parsed = parseImportDate(match[1], input.timeZone);
        current = parsed ? {date: parsed.date, time: '', text: '', answers: null, restoreAnswers: false} : null;
        continue;
      }
      if (current) current.text += (current.text ? '\n' : '') + line;
    }
    if (current) records.push(current);
    for (const record of records) record.text = String(record.text || '').trim();
    return okResult('markdown', records, input);
  }

  const UNSUPPORTED = 'Этот формат пока нельзя импортировать. Сохраните дневник как CSV, JSON, текст или ZIP.';
  const ENCRYPTED = 'Зашифрованный файл нельзя импортировать. Снимите защиту в исходном приложении и экспортируйте снова.';
  const UNREADABLE = 'Не удалось прочитать файл.';

  function asBytes(input) {
    if (!input?.bytes) return null;
    if (input.bytes instanceof Uint8Array) return input.bytes;
    if (typeof Buffer !== 'undefined' && Buffer.isBuffer(input.bytes)) return new Uint8Array(input.bytes);
    return new Uint8Array(input.bytes);
  }

  function u16(bytes, offset) {
    return bytes[offset] | (bytes[offset + 1] << 8);
  }

  function u32(bytes, offset) {
    return (bytes[offset] | (bytes[offset + 1] << 8) | (bytes[offset + 2] << 16) | (bytes[offset + 3] << 24)) >>> 0;
  }

  function inflateRaw(bytes) {
    if (typeof require === 'function') {
      try { return new Uint8Array(require('zlib').inflateRawSync(Buffer.from(bytes))); } catch (e) {}
    }
    throw new Error(UNREADABLE);
  }

  async function inflateRawAsync(bytes) {
    try { return inflateRaw(bytes); } catch (e) {}
    if (typeof DecompressionStream === 'function') {
      const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
      return new Uint8Array(await new Response(stream).arrayBuffer());
    }
    throw new Error(UNREADABLE);
  }

  function readZipEntries(bytes) {
    const data = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    let end = data.length - 22;
    while (end >= 0 && u32(data, end) !== 0x06054b50) end--;
    if (end < 0) throw new Error(UNREADABLE);
    const count = u16(data, end + 10);
    let offset = u32(data, end + 16);
    const entries = [];
    for (let i = 0; i < count; i++) {
      if (u32(data, offset) !== 0x02014b50) throw new Error(UNREADABLE);
      const method = u16(data, offset + 10);
      const compSize = u32(data, offset + 20);
      const nameLen = u16(data, offset + 28);
      const extraLen = u16(data, offset + 30);
      const commentLen = u16(data, offset + 32);
      const localOff = u32(data, offset + 42);
      const name = new TextDecoder('utf-8').decode(data.slice(offset + 46, offset + 46 + nameLen));
      const localNameLen = u16(data, localOff + 26);
      const localExtraLen = u16(data, localOff + 28);
      const start = localOff + 30 + localNameLen + localExtraLen;
      const compressed = data.slice(start, start + compSize);
      let raw = compressed;
      if (method === 8) raw = inflateRaw(compressed);
      else if (method !== 0) throw new Error(UNREADABLE);
      entries.push({name, bytes: raw, text: new TextDecoder('utf-8').decode(raw)});
      offset += 46 + nameLen + extraLen + commentLen;
    }
    return entries;
  }

  async function readZipEntriesAsync(bytes) {
    const data = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    let end = data.length - 22;
    while (end >= 0 && u32(data, end) !== 0x06054b50) end--;
    if (end < 0) throw new Error(UNREADABLE);
    const count = u16(data, end + 10);
    let offset = u32(data, end + 16);
    const entries = [];
    for (let i = 0; i < count; i++) {
      if (u32(data, offset) !== 0x02014b50) throw new Error(UNREADABLE);
      const method = u16(data, offset + 10);
      const compSize = u32(data, offset + 20);
      const nameLen = u16(data, offset + 28);
      const extraLen = u16(data, offset + 30);
      const commentLen = u16(data, offset + 32);
      const localOff = u32(data, offset + 42);
      const name = new TextDecoder('utf-8').decode(data.slice(offset + 46, offset + 46 + nameLen));
      const localNameLen = u16(data, localOff + 26);
      const localExtraLen = u16(data, localOff + 28);
      const start = localOff + 30 + localNameLen + localExtraLen;
      const compressed = data.slice(start, start + compSize);
      let raw = compressed;
      if (method === 8) raw = await inflateRawAsync(compressed);
      else if (method !== 0) throw new Error(UNREADABLE);
      entries.push({name, bytes: raw, text: new TextDecoder('utf-8').decode(raw)});
      offset += 46 + nameLen + extraLen + commentLen;
    }
    return entries;
  }

  function parseDaylioBackup(text, input) {
    let jsonText = String(text || '').trim();
    try {
      if (!jsonText.startsWith('{')) jsonText = typeof Buffer !== 'undefined' ? Buffer.from(jsonText, 'base64').toString('utf8') : atob(jsonText);
      const data = JSON.parse(jsonText);
      if (!Array.isArray(data.dayEntries)) return null;
      const records = [];
      for (const item of data.dayEntries) {
        const month = Number(item.month) + 1;
        const date = ymd(Number(item.year), month, Number(item.day));
        const time = pad2(item.hour || 0) + ':' + pad2(item.minute || 0);
        const note = String(item.note || '').trim();
        const title = String(item.note_title || '').trim();
        const record = recordFromDate(date ? {date, time} : null, note || title, {restoreAnswers: false});
        if (record) records.push(record);
      }
      return okResult('daylio-backup', records, input);
    } catch (e) {
      return null;
    }
  }

  function parseZipEntries(entries, input) {
    if (entries.some(entry => /\.denc$/i.test(entry.name) || /DiaroBackup\.denc$/i.test(entry.name))) return emptyResult(ENCRYPTED);
    const daylio = entries.find(entry => /(^|\/)backup\.daylio$/i.test(entry.name) || /\.daylio$/i.test(entry.name));
    if (daylio) {
      const parsed = parseDaylioBackup(daylio.text, input);
      if (parsed) return parsed;
    }
    const useful = entries.filter(entry => /\.(csv|json|md|txt|html|htm|xml)$/i.test(entry.name) && !entry.name.endsWith('/'));
    const records = [];
    let mapping = null;
    for (const entry of useful) {
      const parsed = parseDiaryImport({...input, name: entry.name, text: entry.text, bytes: null});
      if (parsed.ok && parsed.records.length) records.push(...parsed.records);
      else if (parsed.needsMapping && !mapping) mapping = parsed;
    }
    if (records.length) return okResult('zip', records, input);
    if (mapping) return mapping;
    return emptyResult('В файле не нашлось записей с датой и текстом.');
  }

  function parseZipImport(input) {
    const bytes = asBytes(input);
    if (!bytes) return emptyResult(UNREADABLE);
    let entries;
    try { entries = readZipEntries(bytes); } catch (e) { return emptyResult(UNREADABLE); }
    return parseZipEntries(entries, input);
  }

  async function parseDiaryImportAsync(input = {}) {
    const name = String(input.name || '');
    const lower = name.toLowerCase();
    const bytes = asBytes(input);
    const zipMagic = bytes && bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b;
    if (lower.endsWith('.zip') || lower.endsWith('.daylio') || zipMagic) {
      try {
        const entries = await readZipEntriesAsync(bytes);
        return parseZipEntries(entries, input);
      } catch (e) {
        return emptyResult(UNREADABLE);
      }
    }
    return parseDiaryImport(input);
  }

  function parseDiaryImport(input = {}) {
    const name = String(input.name || '');
    const lower = name.toLowerCase();
    if (/\.(pdf|docx|jpg|jpeg|png|gif|webp)$/.test(lower)) return emptyResult(UNSUPPORTED);
    if (lower.endsWith('.denc')) return emptyResult(ENCRYPTED);
    const bytes = asBytes(input);
    const zipMagic = bytes && bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b;
    if (lower.endsWith('.zip') || lower.endsWith('.daylio') || zipMagic) return parseZipImport({...input, bytes});
    const text = decodeText(input);
    if (lower.endsWith('.csv') || (!lower && text.includes(','))) {
      return parseOwnCsv(text, input) || parseDaylioCsv(text, input) || parseDayOneCsv(text, input) || parseMappedCsv(text, input);
    }
    if (lower.endsWith('.json') || text.trim().startsWith('[') || text.trim().startsWith('{')) {
      try {
        const data = JSON.parse(text);
        return parseOwnJson(data, input) || parseDayOneJson(data, input) || parseJourneyJson(data, input) || parseDiariumJson(data, input) || parseMappedJson(data, input);
      } catch (e) {
        return emptyResult('Не удалось прочитать файл.');
      }
    }
    if (lower.endsWith('.xml') || /<data[\s>]|<table/i.test(text)) {
      return parseDiaroXml(text, input) || emptyResult('В файле не нашлось записей с датой и текстом.');
    }
    if (lower.endsWith('.html') || lower.endsWith('.htm') || /pageHeader/i.test(text)) {
      return parseAppleHtml(text, name, input) || emptyResult('В файле не нашлось записей с датой и текстом.');
    }
    if (lower.endsWith('.md') || lower.endsWith('.txt') || !lower) {
      return parseMarkdown(text, input);
    }
    return emptyResult('В файле не нашлось записей с датой и текстом.');
  }

  function mergeImportedDays(existingDays, importedDays) {
    const byDate = new Map((existingDays || []).map(day => [day.date, {
      ...day,
      answers: {...(day.answers || {})},
      cards: Array.isArray(day.cards) ? day.cards.map(q => ({...q})) : day.cards
    }]));
    const changed = [];
    let added = 0;
    let appended = 0;
    for (const incoming of importedDays || []) {
      const current = byDate.get(incoming.date);
      if (!current) {
        const next = {
          date: incoming.date,
          text: incoming.text || '',
          answers: incoming.restoreAnswers ? {...(incoming.answers || {})} : {},
          cards: incoming.cards,
          restoreAnswers: !!incoming.restoreAnswers
        };
        byDate.set(incoming.date, next);
        changed.push(next);
        added++;
        continue;
      }
      let dirty = false;
      const incomingText = String(incoming.text || '').trim();
      if (incomingText && !String(current.text || '').includes(incomingText)) {
        current.text = String(current.text || '').trim() ? String(current.text).trim() + '\n\n' + incomingText : incomingText;
        dirty = true;
      }
      if (incoming.restoreAnswers) {
        for (const [id, value] of Object.entries(incoming.answers || {})) {
          if (typeof value === 'boolean' && typeof current.answers[id] !== 'boolean') {
            current.answers[id] = value;
            dirty = true;
          }
        }
      }
      changed.push(current);
      if (dirty) appended++;
    }
    return {days: changed, added, appended};
  }

  return {parseImportDate, parseCsv, assembleImportDays, parseDiaryImport, parseDiaryImportAsync, mergeImportedDays};
});
