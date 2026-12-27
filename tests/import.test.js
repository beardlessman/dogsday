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

describe('zip and rejected formats', () => {
  const opts = {today: '2026-12-27', timeZone: 'UTC', questions};

  it('reads Day One JSON from ZIP', () => {
    const bytes = storedZip([{name: 'Journal.json', text: JSON.stringify({entries: [{creationDate: '2026-12-24T10:00:00Z', text: 'zip day'}]})}]);
    const result = importer.parseDiaryImport({name: 'dayone.zip', bytes, ...opts});
    assert.equal(result.days[0].text, 'zip day');
  });

  it('reads every Markdown file from ZIP', () => {
    const first = '## 01.12.2026\none\n\n## 02.12.2026\ntwo\n\n## 03.12.2026\nthree\n';
    const second = '## 04.12.2026\nfour\n\n## 05.12.2026\nfive\n\n## 06.12.2026\nsix\n\n## 07.12.2026\nseven\n\n## 08.12.2026\neight\n';
    const bytes = storedZip([{name: 'a.md', text: first}, {name: 'b.md', text: second}]);
    const result = importer.parseDiaryImport({name: 'notes.zip', bytes, ...opts});
    assert.equal(result.days.length, 8);
    assert.equal(result.days[0].text, 'one');
    assert.equal(result.days[7].text, 'eight');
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
