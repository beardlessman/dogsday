# Diary Import Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let the user import a diary file so each kept day has the correct date and note, with own CSV/JSON also restoring answers.

**Architecture:** `import.js` reads CSV, JSON, Markdown, TXT, HTML, XML, ZIP and `.daylio` on device, detects known exports or asks for CSV/JSON field mapping, then returns assembled days. `app.js` shows preview or mapping, and only after confirm writes days through `dayStore.saveDay`. Existing notes get the imported text appended; chosen answers stay.

**Tech Stack:** Vanilla JS, Node test runner, browser File API, ZIP stored/deflate via a local reader in `import.js`.

## Global Constraints

- Import reads the file only on the device. The developer does not receive diary data.
- If date and text are found confidently, parse automatically. If not in CSV or JSON, ask the user to map date and text fields.
- First version accepts CSV, JSON, Markdown, TXT, HTML, XML and ZIP with those files. PDF, DOCX, images and encrypted Diaro backups are rejected.
- Several records on one calendar day are joined into one note, ordered by time.
- If the day already exists, imported text is appended to the note. Already chosen answers stay.
- Own CSV and JSON restore answers. File answers fill only empty answers of that day.
- Foreign files give only date and text. Questions stay unanswered.
- A record without date or without text is skipped. Future dates are skipped.
- Preview is always shown before write. Until the user confirms, the diary does not change.
- UI copy stays Russian and matches the spec strings exactly.
- Do not commit unless the user asks.
- Spec: `docs/superpowers/specs/2026-12-27-diary-import-design.md`.

## File Structure

- Create `import.js`: date parse, CSV parse, known formats, generic detect, mapping, ZIP, assemble days, merge into existing days. No IndexedDB, no Google.
- Create `tests/import.test.js`: parser, assemble, merge, ZIP, reject PDF.
- Modify `index.html`: load `import.js` after `sheet.js` and before `app.js`.
- Modify `app.js`: import button, file picker, preview, mapping, save, notices.
- Modify `tests/google-app.test.js`: button, script tag, README.
- Modify `README.txt`: import formats.
- Modify `docs/superpowers/specs/2026-12-27-diary-export-formats-design.md`: remove “Импорта файлов обратно в приложение нет.”
- `storage.js` stays unchanged; import uses existing `saveDay`.

Shared record shape produced by parsers:

```javascript
{date: 'YYYY-MM-DD', time: 'HH:MM' || '', text: '...', answers: {id: true|false} || null, restoreAnswers: boolean}
```

`parseDiaryImport` return shape:

```javascript
{
  ok: boolean,
  needsMapping: boolean,
  error: '' || string,
  format: string,
  fields: string[],
  sampleRows: string[][],
  records: Record[],
  days: {date, text, answers, restoreAnswers, cards?}[]
}
```

---

### Task 1: Dates, CSV rows, assemble and skip rules

**Files:**
- Create: `import.js`
- Create: `tests/import.test.js`

**Interfaces:**
- Produces: `parseImportDate(value, timeZone) -> {date, time} | null`
- Produces: `parseCsv(text) -> string[][]`
- Produces: `assembleImportDays(records, {today}) -> days[]`
- Later tasks call these helpers from `parseDiaryImport`.

- [ ] **Step 1: Write the failing tests**

Create `tests/import.test.js`:

```javascript
'use strict';
const {describe, it} = require('node:test');
const assert = require('node:assert/strict');
const importer = require('../import.js');

describe('import dates and assemble', () => {
  it('parses ISO, dotted, unix and Apple Journal dates', () => {
    assert.deepEqual(importer.parseImportDate('2026-12-24', 'UTC'), {date: '2026-12-24', time: ''});
    assert.deepEqual(importer.parseImportDate('24.12.2026', 'UTC'), {date: '2026-12-24', time: ''});
    assert.equal(importer.parseImportDate('2026-12-24T15:04:05.000Z', 'UTC').date, '2026-12-24');
    assert.equal(importer.parseImportDate(1735050240000, 'UTC').date, '2024-12-24');
    assert.equal(importer.parseImportDate('Sunday, 3 November 2024', 'UTC').date, '2024-11-03');
    assert.equal(importer.parseImportDate('воскресенье, 3 ноября 2024', 'UTC').date, '2024-11-03');
    assert.equal(importer.parseImportDate('not a date', 'UTC'), null);
  });

  it('parses quoted CSV with commas and newlines', () => {
    const rows = importer.parseCsv('date,note\n2026-12-24,"кофе, плед"\n2026-12-25,"две\nстроки"\n');
    assert.deepEqual(rows[1], ['2026-12-24', 'кофе, плед']);
    assert.deepEqual(rows[2], ['2026-12-25', 'две\nстроки']);
  });

  it('joins same-day texts by time and skips empty, bad and future days', () => {
    const days = importer.assembleImportDays([
      {date: '2026-12-24', time: '18:00', text: 'вечер', answers: null, restoreAnswers: false},
      {date: '2026-12-24', time: '09:00', text: 'утро', answers: null, restoreAnswers: false},
      {date: '2026-12-25', time: '', text: '   ', answers: null, restoreAnswers: false},
      {date: '', time: '', text: 'нет даты', answers: null, restoreAnswers: false},
      {date: '2026-12-28', time: '', text: 'будущее', answers: null, restoreAnswers: false}
    ], {today: '2026-12-27'});
    assert.equal(days.length, 1);
    assert.equal(days[0].date, '2026-12-24');
    assert.equal(days[0].text, 'утро\n\nвечер');
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `node --test tests/import.test.js`  
Expected: FAIL because `../import.js` cannot be found.

- [ ] **Step 3: Write minimal implementation**

Create `import.js` with the same UMD wrapper as `sheet.js`. Implement:

- `parseImportDate`: trim; `YYYY-MM-DD`; `dd.mm.yyyy`; ISO datetime via `Date` then calendar day in `timeZone` or local zone; unix seconds if `< 1e12`, else milliseconds; English months `January`…`December`; Russian months `января`…`декабря`; ignore leading weekday and comma.
- `parseCsv`: RFC-style quotes, `""` escape, commas and newlines inside quotes, skip trailing empty last line.
- `assembleImportDays`: drop records with empty date or empty trimmed text; drop `date > today`; group by date; sort by `time` then original order; join texts with `\n\n`; skip day if joined text empty.

Export those three functions. `parseDiaryImport` can return `{ok:false, error:'not implemented'}` until later tasks.

- [ ] **Step 4: Run tests to verify they pass**

Run: `node --test tests/import.test.js`  
Expected: PASS

---

### Task 2: Own CSV and JSON

**Files:**
- Modify: `import.js`
- Modify: `tests/import.test.js`

**Interfaces:**
- Consumes: `parseCsv`, `parseImportDate`, `assembleImportDays`
- Produces: `parseDiaryImport({name, text, bytes, today, timeZone, questions, mapping})`
- Own CSV/JSON records have `restoreAnswers: true` and `answers` from `q_…` / JSON keys.

- [ ] **Step 1: Write the failing tests**

Add to `tests/import.test.js`:

```javascript
const questions = [
  {id: 'good', title: 'Как прошёл твой день?', yes: 'Хорошо', no: 'Плохо', shortYes: 'Хороший день', shortNo: 'Плохой день', waiting: 'Настроение', color: '#3d271b'}
];

describe('own export import', () => {
  it('reads own CSV date, note and answers', () => {
    const result = importer.parseDiaryImport({
      name: 'dnevnik-2026-12-27.csv',
      text: 'date,note,q_good,updated_at\n2026-12-24,"кофе, плед",TRUE,2026-12-24T10:00:00.000Z\n',
      today: '2026-12-27',
      timeZone: 'UTC',
      questions
    });
    assert.equal(result.ok, true);
    assert.equal(result.days[0].text, 'кофе, плед');
    assert.equal(result.days[0].answers.good, true);
    assert.equal(result.days[0].restoreAnswers, true);
  });

  it('reads own JSON date, note and answers', () => {
    const result = importer.parseDiaryImport({
      name: 'dnevnik-2026-12-27.json',
      text: JSON.stringify([{date: '2026-12-24', note: 'гуляли', q_good: false, q_useful: null, updated_at: ''}]),
      today: '2026-12-27',
      timeZone: 'UTC',
      questions
    });
    assert.equal(result.ok, true);
    assert.equal(result.days[0].answers.good, false);
    assert.equal(result.days[0].answers.useful, undefined);
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `node --test tests/import.test.js`  
Expected: FAIL because own CSV/JSON is not parsed.

- [ ] **Step 3: Write minimal implementation**

In `parseDiaryImport`, if CSV header contains `date` and `note`, treat as own export when any header starts with `q_` or equals `updated_at`. Map `note` to text, `parseBool`-equivalent for `q_`: `true`/`TRUE`/`1`/`да` → true, `false`/`FALSE`/`0`/`нет` → false, empty/`null` skip. JSON array of objects with `date` and `note` is own export; `q_*` true/false/null same as export spec. Then `assembleImportDays`. Attach current `questions` as `cards` on each day.

- [ ] **Step 4: Run tests to verify they pass**

Run: `node --test tests/import.test.js`  
Expected: PASS

---

### Task 3: Known foreign formats

**Files:**
- Modify: `import.js`
- Modify: `tests/import.test.js`

**Interfaces:**
- Consumes: `parseDiaryImport`
- Produces: detectors for Day One JSON/CSV, Daylio CSV, Journey JSON, Diaro XML, Apple Journal HTML, Diarium JSON. Foreign records have `restoreAnswers: false` and `answers: null`.

- [ ] **Step 1: Write the failing tests**

Add to `tests/import.test.js`:

```javascript
describe('known foreign formats', () => {
  const opts = {today: '2026-12-27', timeZone: 'UTC', questions};

  it('reads Day One JSON and CSV', () => {
    const json = importer.parseDiaryImport({
      name: 'Journal.json',
      text: JSON.stringify({metadata: {version: '1.0'}, entries: [{creationDate: '2026-12-24T10:00:00Z', text: 'day one'}]}),
      ...opts
    });
    assert.equal(json.days[0].date, '2026-12-24');
    assert.equal(json.days[0].text, 'day one');
    assert.equal(json.days[0].restoreAnswers, false);
    const csv = importer.parseDiaryImport({
      name: 'dayone.csv',
      text: 'date,text\n2026-12-24T10:00:00.000Z,"hello"\n',
      ...opts
    });
    assert.equal(csv.days[0].text, 'hello');
  });

  it('reads Daylio CSV and uses note_title when note is empty', () => {
    const result = importer.parseDiaryImport({
      name: 'daylio_export.csv',
      text: 'full_date,date,weekday,time,mood,activities,note_title,note\n2026-12-24,24 December,Thursday,10:00,good,walk,Title,\n',
      ...opts
    });
    assert.equal(result.days[0].text, 'Title');
  });

  it('reads Journey, Diaro, Apple Journal and Diarium', () => {
    const journey = importer.parseDiaryImport({
      name: 'entry.json',
      text: JSON.stringify({text: 'journey', date_journal: Date.UTC(2026, 11, 24, 12)}),
      ...opts
    });
    assert.equal(journey.days[0].date, '2026-12-24');
    const diaro = importer.parseDiaryImport({
      name: 'DiaroBackup.xml',
      text: '<data><table name="diaro_entries"><r><date>' + Date.UTC(2026, 11, 24) + '</date><title>Заголовок</title><text>Текст</text></r></table></data>',
      ...opts
    });
    assert.equal(diaro.days[0].text, 'Заголовок\n\nТекст');
    const apple = importer.parseDiaryImport({
      name: '2026-12-24.html',
      text: '<div class="pageHeader">Sunday, 3 November 2024</div><div class="reflectionPrompt">Prompt</div><div class="p2">Body</div>',
      ...opts
    });
    assert.equal(apple.days[0].date, '2024-11-03');
    assert.match(apple.days[0].text, /Prompt/);
    assert.match(apple.days[0].text, /Body/);
    const diarium = importer.parseDiaryImport({
      name: 'Diarium.json',
      text: JSON.stringify([{date: '2026-12-24T16:16:58', heading: 'Diary Entry', html: '<p>Today was a good day</p>'}]),
      ...opts
    });
    assert.equal(diarium.days[0].text, 'Today was a good day');
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `node --test tests/import.test.js`  
Expected: FAIL on unknown foreign formats.

- [ ] **Step 3: Write minimal implementation**

Detect in this order after own export:

1. JSON object with `entries` array and `creationDate` → Day One. Use `timeZone` field on the entry when present.
2. CSV headers `date` and `text` without `note` → Day One CSV.
3. CSV headers `full_date` and `note` → Daylio. Text = `note` or `note_title`. Time from `time` if present.
4. JSON object or array with `date_journal` and `text` → Journey.
5. XML containing `diaro_entries` → parse `<r>` rows with regex or a tiny tag reader; encrypted `DiaroBackup.denc` is handled in Task 6.
6. HTML with `pageHeader` → Apple Journal. Date from `.pageHeader`, else filename `YYYY-MM-DD`. Text = `.reflectionPrompt` then `.p2`/`.p3` stripped of tags. If those classes are missing, strip tags from body.
7. JSON array with `html` or `heading` and `date` → Diarium. Strip tags from `html`, else `heading`.

HTML strip: replace `<br>` with newline, remove tags, decode `&amp; &lt; &gt; &quot;`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `node --test tests/import.test.js`  
Expected: PASS

---

### Task 4: Generic detect and mapping

**Files:**
- Modify: `import.js`
- Modify: `tests/import.test.js`

**Interfaces:**
- Consumes: `parseDiaryImport({..., mapping})`
- Produces: `needsMapping: true` with `fields` and `sampleRows` when CSV/JSON columns are ambiguous. `mapping: {dateField, textField}` completes the parse. Markdown/TXT split on `YYYY-MM-DD` or `dd.mm.yyyy` headings. Own Markdown `## dd.mm.yyyy` restores date and note, not answers.

- [ ] **Step 1: Write the failing tests**

```javascript
describe('generic parse and mapping', () => {
  const opts = {today: '2026-12-27', timeZone: 'UTC', questions};

  it('auto-reads unknown CSV with date and text', () => {
    const result = importer.parseDiaryImport({
      name: 'notes.csv',
      text: 'date,text\n2026-12-24,hello\n',
      ...opts
    });
    assert.equal(result.ok, true);
    assert.equal(result.days[0].text, 'hello');
  });

  it('asks to map CSV with unclear columns', () => {
    const result = importer.parseDiaryImport({
      name: 'odd.csv',
      text: 'foo,bar\n2026-12-24,hello\n',
      ...opts
    });
    assert.equal(result.needsMapping, true);
    assert.deepEqual(result.fields, ['foo', 'bar']);
    const mapped = importer.parseDiaryImport({
      name: 'odd.csv',
      text: 'foo,bar\n2026-12-24,hello\n',
      mapping: {dateField: 'foo', textField: 'bar'},
      ...opts
    });
    assert.equal(mapped.ok, true);
    assert.equal(mapped.days[0].text, 'hello');
  });

  it('reads own Markdown notes without restoring answers', () => {
    const result = importer.parseDiaryImport({
      name: 'dnevnik-2026-12-27.md',
      text: '# Собачьи дни\n\n## 24.12.2026\n\n- **Как прошёл твой день?**: Хорошо\n\nгуляли\n',
      ...opts
    });
    assert.equal(result.days[0].date, '2026-12-24');
    assert.match(result.days[0].text, /гуляли/);
    assert.equal(result.days[0].restoreAnswers, false);
  });

  it('fails Markdown without dates', () => {
    const result = importer.parseDiaryImport({
      name: 'notes.md',
      text: 'просто текст без даты',
      ...opts
    });
    assert.equal(result.ok, false);
    assert.equal(result.error, 'В файле не нашлось записей с датой и текстом.');
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `node --test tests/import.test.js`  
Expected: FAIL on generic CSV mapping and Markdown.

- [ ] **Step 3: Write minimal implementation**

Date column names, case-insensitive: `date`, `full_date`, `created`, `creationDate`, `datetime`, `day`, `дата`.  
Text column names: `text`, `note`, `content`, `body`, `html`, `заметка`, `текст`, `entry`.

If exactly one date column and one text column, auto-parse. If mapping is provided, use it. If CSV/JSON cannot choose uniquely, return `{ok:false, needsMapping:true, fields, sampleRows: first 5 data rows}`. Auto parse succeeds only when dates parse for at least 80% of non-empty rows and at least one assembled day remains.

JSON: array of objects or object whose first array-of-objects value is the records.

Markdown/TXT: split on lines matching `^##?\s*(\d{4}-\d{2}-\d{2}|\d{1,2}\.\d{1,2}\.\d{4})` or a whole-line date. Body until next date is the text. If no days, error `В файле не нашлось записей с датой и текстом.`

If assembled days are empty after a confident parse, same error.

- [ ] **Step 4: Run tests to verify they pass**

Run: `node --test tests/import.test.js`  
Expected: PASS

---

### Task 5: Merge imported days into the current diary

**Files:**
- Modify: `import.js`
- Modify: `tests/import.test.js`

**Interfaces:**
- Produces: `mergeImportedDays(existingDays, importedDays) -> {days, added, appended}`
- `app.js` will save `result.days` after confirm.

- [ ] **Step 1: Write the failing tests**

```javascript
describe('merge imported days', () => {
  it('appends text and keeps chosen answers', () => {
    const merged = importer.mergeImportedDays(
      [{date: '2026-12-24', text: 'уже было', answers: {good: true}, cards: questions}],
      [{date: '2026-12-24', text: 'импорт', answers: {good: false}, restoreAnswers: true, cards: questions}]
    );
    assert.equal(merged.appended, 1);
    assert.equal(merged.added, 0);
    assert.equal(merged.days[0].text, 'уже было\n\nимпорт');
    assert.equal(merged.days[0].answers.good, true);
  });

  it('fills only empty answers from own export', () => {
    const merged = importer.mergeImportedDays(
      [{date: '2026-12-24', text: 'уже было', answers: {}, cards: questions}],
      [{date: '2026-12-24', text: 'импорт', answers: {good: false}, restoreAnswers: true, cards: questions}]
    );
    assert.equal(merged.days[0].answers.good, false);
  });

  it('does not duplicate text already present in the note', () => {
    const merged = importer.mergeImportedDays(
      [{date: '2026-12-24', text: 'уже было\n\nимпорт', answers: {good: true}, cards: questions}],
      [{date: '2026-12-24', text: 'импорт', answers: null, restoreAnswers: false, cards: questions}]
    );
    assert.equal(merged.days[0].text, 'уже было\n\nимпорт');
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `node --test tests/import.test.js`  
Expected: FAIL because `mergeImportedDays` is not defined.

- [ ] **Step 3: Write minimal implementation**

For each imported day: if no existing day, create `{date, text, answers: restoreAnswers ? answers : {}, cards, restoreAnswers}` and increment `added`. If existing: if imported text is not already contained in the note, append `\n\n` + imported text; increment `appended` when the note changed or answers were filled. Copy existing answers; if `restoreAnswers`, fill only keys whose current value is not boolean. Keep existing `cards` when present.

- [ ] **Step 4: Run tests to verify they pass**

Run: `node --test tests/import.test.js`  
Expected: PASS

---

### Task 6: ZIP, Daylio backup, rejected formats

**Files:**
- Modify: `import.js`
- Modify: `tests/import.test.js`

**Interfaces:**
- Consumes: `parseDiaryImport` with `bytes` for ZIP/`.daylio`
- Produces: `readZipEntries(bytes) -> [{name, bytes, text}]` used internally
- Rejects `.pdf`, `.docx`, images, `DiaroBackup.denc`

- [ ] **Step 1: Write the failing tests**

Add a stored-ZIP helper in the test file:

```javascript
function crc32(buf) {
  let c = ~0;
  for (const b of buf) {
    c ^= b;
    for (let i = 0; i < 8; i++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return ~c >>> 0;
}
function storedZip(files) {
  const chunks = [];
  const centrals = [];
  let offset = 0;
  for (const file of files) {
    const name = Buffer.from(file.name);
    const data = Buffer.from(file.text);
    const crc = crc32(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(name.length, 26);
    const localFull = Buffer.concat([local, name, data]);
    chunks.push(localFull);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(data.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt32LE(offset, 42);
    centrals.push(Buffer.concat([central, name]));
    offset += localFull.length;
  }
  const centralDir = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(centralDir.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...chunks, centralDir, end]);
}
```

```javascript
describe('zip and rejected formats', () => {
  const opts = {today: '2026-12-27', timeZone: 'UTC', questions};

  it('reads Day One JSON from ZIP', () => {
    const bytes = storedZip([{name: 'Journal.json', text: JSON.stringify({entries: [{creationDate: '2026-12-24T10:00:00Z', text: 'zip day'}]})}]);
    const result = importer.parseDiaryImport({name: 'dayone.zip', bytes, ...opts});
    assert.equal(result.days[0].text, 'zip day');
  });

  it('reads every Journey JSON file from ZIP', () => {
    const bytes = storedZip([
      {name: '1.json', text: JSON.stringify({text: 'first', date_journal: Date.UTC(2026, 11, 23, 12)})},
      {name: '2.json', text: JSON.stringify({text: 'second', date_journal: Date.UTC(2026, 11, 24, 12)})}
    ]);
    const result = importer.parseDiaryImport({name: 'journey.zip', bytes, ...opts});
    assert.equal(result.days.length, 2);
    assert.equal(result.days[0].text, 'first');
    assert.equal(result.days[1].text, 'second');
  });

  it('reads Daylio backup with zero-based month', () => {
    const payload = Buffer.from(JSON.stringify({
      dayEntries: [{year: 2026, month: 11, day: 24, hour: 10, minute: 0, note: 'daylio backup', note_title: ''}]
    })).toString('base64');
    const bytes = storedZip([{name: 'backup.daylio', text: payload}]);
    const result = importer.parseDiaryImport({name: 'backup.daylio', bytes, ...opts});
    assert.equal(result.days[0].date, '2026-12-24');
    assert.equal(result.days[0].text, 'daylio backup');
  });

  it('rejects PDF and encrypted Diaro backup', () => {
    const pdf = importer.parseDiaryImport({name: 'diary.pdf', bytes: Buffer.from('%PDF'), ...opts});
    assert.equal(pdf.error, 'Этот формат пока нельзя импортировать. Сохраните дневник как CSV, JSON, текст или ZIP.');
    const denc = importer.parseDiaryImport({name: 'DiaroBackup.denc', bytes: Buffer.from('xx'), ...opts});
    assert.equal(denc.error, 'Зашифрованный файл нельзя импортировать. Снимите защиту в исходном приложении и экспортируйте снова.');
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `node --test tests/import.test.js`  
Expected: FAIL on ZIP and reject messages.

- [ ] **Step 3: Write minimal implementation**

- Extension `.pdf`, `.docx`, `.jpg`, `.jpeg`, `.png`, `.gif`, `.webp` → unsupported format error from the spec.
- `.denc` or ZIP containing `DiaroBackup.denc` → encrypted error.
- ZIP/`.daylio`: parse end of central directory, read central headers, local headers, method 0 copy bytes, method 8 inflate. In Node use `zlib.inflateRawSync`. In browser use `DecompressionStream('deflate-raw')` if available; if a ZIP cannot be inflated, throw and `parseDiaryImport` returns `Не удалось прочитать файл.`
- Collect `.csv/.json/.md/.txt/.html/.htm/.xml` plus nested `backup.daylio`. Decode text as UTF-8. If the ZIP has several Journey JSON files or several Apple Journal HTML files, parse every such file and concatenate records before `assembleImportDays`. Otherwise try candidates and pick the first result with `ok && days.length`. Photos ignored.
- `.daylio` JSON: `month + 1` because January is 0. Date from `year/month/day`, time from `hour/minute`. Text `note` or `note_title`.
- Unreadable file → `Не удалось прочитать файл.`

Keep `parseDiaryImport` synchronous in Node tests by inflating with zlib. In the browser `app.js` may call the same sync path if `DecompressionStream` is wrapped; if inflate must be async, export `parseDiaryImportAsync` and use it from `app.js`, while tests use the Node sync path. Prefer making ZIP inflate sync in Node and async in browser behind one `readImportFile(file)` used by UI.

Simplest contract that tests can run:

```javascript
parseDiaryImport(input) // sync, bytes as Uint8Array/Buffer, ZIP method 0 and Node deflate
```

Browser UI:

```javascript
async function readImportFile(file) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  return parseDiaryImport({name: file.name, bytes, text: looksText(file.name) ? new TextDecoder().decode(bytes) : '', today: today(), timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone, questions: config()});
}
```

For browser deflate, implement inflate with a tiny raw DEFLATE decoder in `import.js` so the function stays sync. A stored ZIP is enough for tests; real Day One ZIPs are deflated, so the decoder must handle method 8.

- [ ] **Step 4: Run tests to verify they pass**

Run: `node --test tests/import.test.js`  
Expected: PASS

---

### Task 7: Settings UI, preview, mapping, save, docs

**Files:**
- Modify: `index.html`
- Modify: `app.js`
- Modify: `tests/google-app.test.js`
- Modify: `README.txt`
- Modify: `docs/superpowers/specs/2026-12-27-diary-export-formats-design.md`

**Interfaces:**
- Consumes: `parseDiaryImport`, `mergeImportedDays`, `dayStore.saveDay`, `load`, `queueSync`, `makeSheet`
- Produces: settings button `Импорт дневника`

- [ ] **Step 1: Write the failing tests**

In `tests/google-app.test.js`, add `import.js` to the script list and existence check. Add:

```javascript
it('offers diary import from settings and documents accepted formats', () => {
  assert.match(app, /Импорт дневника/);
  assert.match(app, /parseDiaryImport/);
  assert.match(app, /mergeImportedDays/);
  assert.match(html, /<script src="import.js"><\/script>/);
  assert.match(readme, /Импорт дневника/);
  assert.match(readme, /\.daylio/);
  const exportSpec = fs.readFileSync(path.join(root, 'docs/superpowers/specs/2026-12-27-diary-export-formats-design.md'), 'utf8');
  assert.equal(exportSpec.includes('Импорта файлов обратно в приложение нет'), false);
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `node --test tests/google-app.test.js`  
Expected: FAIL on missing import button and script.

- [ ] **Step 3: Implement UI and docs**

`index.html`: `<script src="import.js"></script>` after `sheet.js`.

`app.js` settings Data block: after export button, add import button with download/upload icon. Hidden `<input type="file" accept=".csv,.json,.md,.txt,.html,.htm,.xml,.zip,.daylio">`.

Flow:

1. Click import → file picker.
2. Cancel picker → stay in settings.
3. Read file → `parseDiaryImport`.
4. Error → `notify(result.error)`.
5. `needsMapping` → sheet `Разметка импорта` with two `<select>` for date and text, sample rows, button `Показать предпросмотр`. Re-run parse with mapping.
6. Preview sheet `Импорт дневника`: `Найдено дней: N`, `Уже есть в дневнике: M`, first 5 days as `dd.mm.yyyy` plus note snippet, button `Импортировать`.
7. Close/Escape/backdrop → `notify('Импорт отменён.')`, reopen settings, write nothing.
8. Confirm → `mergeImportedDays(entries, result.days)`, `saveDay` each merged day, `load()`, `queueSync()`, `notify('Добавлено: A. Дописано: B.')`, reopen settings.
9. Save throw → `notify('Не удалось импортировать дневник.')`. Already saved days of this import stay.

README: in the export paragraph, add that settings also have `Импорт дневника` and accept CSV, JSON, Markdown, TXT, HTML, XML, ZIP and `.daylio`. PDF and DOCX are not imported.

Export spec line 14: replace `Импорта файлов обратно в приложение нет.` with `Импорт описан в спецификации импорта дневника от 2026-12-27.`

- [ ] **Step 4: Run the full suite**

Run: `npm test`  
Expected: PASS

- [ ] **Step 5: Browser check**

Serve the app. In settings confirm `Импорт дневника`. Import own JSON and see notes and answers. Import a foreign CSV with `date,text`, confirm preview, see the day in the diary. Import CSV with `foo,bar` and see mapping. Choose a PDF and see the reject message. Close preview and confirm no new day appeared.

---

## Spec coverage

- Local import, auto parse, CSV/JSON mapping: Tasks 2–4 and 7
- Formats and rejects: Tasks 3, 4, 6
- Same-day join, skip empty/future: Task 1
- Append note, keep answers, own answers fill empty: Task 5
- Preview before write, notices, Google dirty via `saveDay`: Task 7
- README and export spec: Task 7
