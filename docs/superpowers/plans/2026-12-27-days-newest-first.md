# Days Newest First Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** After Google sync, show `days` rows from newest date to oldest, and export CSV and JSON in the same order.

**Architecture:** `daysToRows` sorts days newest first, so empty-sheet writes, CSV, and JSON follow that order. Incremental day writes stay as they are. After those writes, `google.js` re-reads `days` and, if needed, rewrites whole data rows in date order so extra columns stay with their day.

**Tech Stack:** Vanilla JS, Node test runner, Google Sheets API.

## Global Constraints

- Order is by day date: newer date above, older date below.
- A new day sits directly under the header after sync if it is the newest date in the diary.
- A filled-in past day sits between neighboring dates.
- An already filled sheet is fully reordered on the next sync.
- Manual row order in the sheet is restored to date order on the next sync.
- Extra columns next to a day stay with that day after reorder.
- `questions` and `settings` sheets stay unchanged.
- Sync still writes only changed day rows first, then reorders `days` if needed.
- Markdown export stays newest first and is not changed.
- CSV and JSON keep the same fields: `date`, `note`, `q_…` flags, `updated_at`.
- Do not commit unless the user asks.
- Do not clear the whole `days` sheet with `A:ZZ:clear`.

---

### Task 1: Sort `daysToRows`, CSV, and JSON newest first

**Files:**
- Modify: `sheet.js:111-125`
- Test: `tests/sheet.test.js`

**Interfaces:**
- Consumes: existing `daysToRows(entries, questions)`, `daysToCsv`, `daysToJson`
- Produces: `daysToRows` returns header plus day rows sorted by `date` descending

- [ ] **Step 1: Write the failing tests**

Add to `tests/sheet.test.js` inside `describe('sheet schema')`:

```javascript
  it('writes days from newest date to oldest', () => {
    const rows = sheet.daysToRows([
      {date: '2026-12-24', text: 'вчера', answers: {good: true, useful: false}, cards: questions, updatedAt: '2026-12-24T10:00:00.000Z'},
      {date: '2026-12-25', text: 'сегодня', answers: {good: false, useful: true}, cards: questions, updatedAt: '2026-12-25T09:00:00.000Z'}
    ], questions);
    assert.deepEqual(rows.map(row => row[0]), ['date', '2026-12-25', '2026-12-24']);
  });
```

In `describe('csv and migration')`, change the JSON expectation and add a CSV order check:

```javascript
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
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `node --test tests/sheet.test.js`  
Expected: FAIL because `daysToRows` still sorts oldest first, so JSON still starts with `2026-12-24`.

- [ ] **Step 3: Sort days newest first in `daysToRows`**

In `sheet.js`, replace the sort line in `daysToRows`:

```javascript
    const ordered = [...(entries || [])].sort((a, b) => b.date.localeCompare(a.date));
```

Leave CSV and JSON unchanged: they already call `daysToRows`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `node --test tests/sheet.test.js`  
Expected: PASS

---

### Task 2: Detect and rebuild newest-first `days` rows

**Files:**
- Modify: `sheet.js`
- Test: `tests/sheet.test.js`

**Interfaces:**
- Consumes: `parseSheetDate`, `sheetHeader`, `headerIndex`, `isBlankRow`
- Produces:
  - `daysSheetNeedsReorder(rows) -> boolean`
  - `orderedDaysSheetRows(rows) -> rows`  
    Header stays first. Dated non-blank rows follow, newest date first. Non-blank rows without a readable date stay after dated rows, in their previous relative order. Blank rows are omitted. Every returned row is padded to the widest row in the input.

- [ ] **Step 1: Write the failing tests**

Add to `tests/sheet.test.js`:

```javascript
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
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `node --test tests/sheet.test.js`  
Expected: FAIL because `daysSheetNeedsReorder` is not defined.

- [ ] **Step 3: Implement order helpers and export them**

Add to `sheet.js` after `diffDays`:

```javascript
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
```

Export both functions from the `return` object:

```javascript
    daysSheetNeedsReorder,
    orderedDaysSheetRows,
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `node --test tests/sheet.test.js`  
Expected: PASS

---

### Task 3: Reorder the `days` sheet after incremental sync

**Files:**
- Modify: `google.js:123-228`
- Test: `tests/google.test.js`

**Interfaces:**
- Consumes: `sheetApi.daysSheetNeedsReorder(rows)`, `sheetApi.orderedDaysSheetRows(rows)`, `sheetApi.daysToRows`
- Produces: `patchSpreadsheet` writes changed day rows as now, then re-reads `days` and rewrites whole data rows when order is not newest first

- [ ] **Step 1: Write the failing tests**

In `tests/google.test.js`, inside `describe('google incremental sync')`, add a helper and tests. The helper must mutate `daysRows` on append, day writes, and leftover clears so the post-write re-read sees the sheet after incremental changes.

```javascript
  function daysState(initialRows) {
    return {rows: initialRows.map(row => [...row])};
  }

  function applyDaysWrite(state, range, values) {
    const match = String(range).match(/^days!A(\d+)/);
    if (!match || !Array.isArray(values)) return;
    const start = Number(match[1]);
    values.forEach((row, i) => {
      state.rows[start - 1 + i] = [...row];
    });
  }

  function installDaysFetch(state, calls, questionRows) {
    global.fetch = async (url, options = {}) => {
      calls.push({url: String(url), method: options.method || 'GET', body: options.body ? JSON.parse(options.body) : null});
      if (String(url).includes('values:batchGet')) {
        return jsonResponse(payload(state.rows, questionRows));
      }
      if (String(url).includes('/values/days!') && String(url).includes(':append')) {
        const body = options.body ? JSON.parse(options.body) : {values: []};
        state.rows.push(...(body.values || []).map(row => [...row]));
        return jsonResponse({updates: {updatedRows: (body.values || []).length}});
      }
      if (String(url).includes('values:batchUpdate')) {
        const body = options.body ? JSON.parse(options.body) : {data: []};
        for (const item of body.data || []) applyDaysWrite(state, item.range, item.values);
        return jsonResponse({totalUpdatedCells: 4});
      }
      if (String(url).includes('/values/days!') && String(url).includes(':clear')) {
        const match = String(url).match(/days!A(\d+)/);
        if (match) state.rows = state.rows.slice(0, Number(match[1]) - 1);
        return jsonResponse({});
      }
      if (isSheetMetaUrl(url)) return jsonResponse(sheetMeta());
      return jsonResponse({replies: []});
    };
  }
```

Keep `payload` as it is: first argument is `daysRows`.

Add these tests:

```javascript
  it('reorders an oldest-first days sheet even when day contents already match', async () => {
    await store.saveDay({date: '2026-12-23', text: 'позавчера', answers: {good: false}, cards: questions});
    await store.saveDay({date: '2026-12-24', text: 'вчера', answers: {good: true}, cards: questions});
    await store.replaceDays((await store.loadDays()).map(entry => ({...entry, dirty: false})));
    const calls = [];
    const state = daysState([
      ['date', 'note', 'q_good', 'updated_at'],
      ['2026-12-23', 'позавчера', 'FALSE', (await store.loadDays()).find(e => e.date === '2026-12-23').updatedAt],
      ['2026-12-24', 'вчера', 'TRUE', (await store.loadDays()).find(e => e.date === '2026-12-24').updatedAt]
    ]);
    installDaysFetch(state, calls);
    await syncWithGoogle({store, questions, settings: {name: 'Собачьи дни', schema_version: 1}});
    assert.equal(calls.some(call => call.url.includes('A:ZZ:clear')), false);
    assert.deepEqual(state.rows.map(row => row[0]), ['date', '2026-12-24', '2026-12-23']);
  });

  it('puts a newly synced day directly under the header', async () => {
    await store.saveDay({date: '2026-12-24', text: 'вчера', answers: {good: true}, cards: questions});
    await store.replaceDays((await store.loadDays()).map(entry => ({...entry, dirty: false})));
    await store.saveDay({date: '2026-12-25', text: 'новый день', answers: {good: true}, cards: questions});
    const calls = [];
    const yesterday = (await store.loadDays()).find(e => e.date === '2026-12-24');
    const state = daysState([
      ['date', 'note', 'q_good', 'updated_at'],
      ['2026-12-24', 'вчера', 'TRUE', yesterday.updatedAt]
    ]);
    installDaysFetch(state, calls);
    await syncWithGoogle({store, questions, settings: {name: 'Собачьи дни', schema_version: 1}});
    const append = calls.find(call => call.url.includes('/values/days!') && call.url.includes(':append'));
    assert.ok(append);
    assert.equal(append.body.values[0][0], '2026-12-25');
    assert.deepEqual(state.rows.map(row => row[0]), ['date', '2026-12-25', '2026-12-24']);
    assert.equal(state.rows[1][1], 'новый день');
  });

  it('places a filled-in past day between neighboring dates', async () => {
    await store.saveDay({date: '2026-12-23', text: 'позавчера', answers: {good: false}, cards: questions});
    await store.saveDay({date: '2026-12-25', text: 'сегодня', answers: {good: true}, cards: questions});
    await store.replaceDays((await store.loadDays()).map(entry => ({...entry, dirty: false})));
    await store.saveDay({date: '2026-12-24', text: 'вчера', answers: {good: true}, cards: questions});
    const days = await store.loadDays();
    const calls = [];
    const state = daysState([
      ['date', 'note', 'q_good', 'updated_at'],
      ['2026-12-25', 'сегодня', 'TRUE', days.find(e => e.date === '2026-12-25').updatedAt],
      ['2026-12-23', 'позавчера', 'FALSE', days.find(e => e.date === '2026-12-23').updatedAt]
    ]);
    installDaysFetch(state, calls);
    await syncWithGoogle({store, questions, settings: {name: 'Собачьи дни', schema_version: 1}});
    assert.deepEqual(state.rows.map(row => row[0]), ['date', '2026-12-25', '2026-12-24', '2026-12-23']);
  });

  it('keeps an extra column with its date after reorder', async () => {
    await store.saveDay({date: '2026-12-23', text: 'позавчера', answers: {good: false}, cards: questions});
    await store.saveDay({date: '2026-12-24', text: 'вчера', answers: {good: true}, cards: questions});
    await store.replaceDays((await store.loadDays()).map(entry => ({...entry, dirty: false})));
    const days = await store.loadDays();
    const calls = [];
    const state = daysState([
      ['date', 'note', 'q_good', 'updated_at', 'mood'],
      ['2026-12-23', 'позавчера', 'FALSE', days.find(e => e.date === '2026-12-23').updatedAt, 'старый'],
      ['2026-12-24', 'вчера', 'TRUE', days.find(e => e.date === '2026-12-24').updatedAt, 'новый']
    ]);
    installDaysFetch(state, calls);
    await syncWithGoogle({store, questions, settings: {name: 'Собачьи дни', schema_version: 1}});
    assert.deepEqual(state.rows.map(row => [row[0], row[4]]), [
      ['date', 'mood'],
      ['2026-12-24', 'новый'],
      ['2026-12-23', 'старый']
    ]);
  });

  it('does not rewrite days rows when order and contents already match', async () => {
    await store.saveDay({date: '2026-12-24', text: 'вчера', answers: {good: true}, cards: questions});
    await store.saveDay({date: '2026-12-23', text: 'позавчера', answers: {good: false}, cards: questions});
    await store.replaceDays((await store.loadDays()).map(entry => ({...entry, dirty: false})));
    const days = await store.loadDays();
    const calls = [];
    const state = daysState([
      ['date', 'note', 'q_good', 'updated_at'],
      ['2026-12-24', 'вчера', 'TRUE', days.find(e => e.date === '2026-12-24').updatedAt],
      ['2026-12-23', 'позавчера', 'FALSE', days.find(e => e.date === '2026-12-23').updatedAt]
    ]);
    installDaysFetch(state, calls);
    await syncWithGoogle({store, questions, settings: {name: 'Собачьи дни', schema_version: 1}});
    const daysWrites = calls.filter(call => call.url.includes('values:batchUpdate') && call.body?.data?.some(item => String(item.range).startsWith('days!')));
    assert.equal(daysWrites.length, 0);
    assert.equal(calls.some(call => call.url.includes('/values/days!') && call.url.includes(':append')), false);
    assert.deepEqual(state.rows.map(row => row[0]), ['date', '2026-12-24', '2026-12-23']);
  });
```

Also update `it('writes headers and starter rows into an empty new spreadsheet')` so the store has two days and the written `days` values are newest first:

```javascript
    await store.saveDay({date: '2026-12-24', text: 'вчера', answers: {good: true}, cards: questions});
    await store.saveDay({date: '2026-12-25', text: 'сегодня', answers: {good: false}, cards: questions});
```

After the existing header assertion, add:

```javascript
    const daysWrite = write.body.data.find(item => item.range.startsWith('days!'));
    assert.deepEqual(daysWrite.values.map(row => row[0]), ['date', '2026-12-25', '2026-12-24']);
```

Keep the existing append test. After Task 3 it may also reorder; it should still see the append call.

- [ ] **Step 2: Run tests to verify they fail**

Run: `node --test tests/google.test.js`  
Expected: FAIL because an oldest-first matching sheet is left unchanged, and a newly appended day stays at the bottom.

- [ ] **Step 3: Re-read and rewrite `days` after incremental writes**

In `google.js`, add a days-only reader next to `readSpreadsheet`:

```javascript
      async readDaysValues(spreadsheetId) {
        const token = await getToken();
        const params = new URLSearchParams();
        params.append('ranges', 'days');
        params.set('valueRenderOption', 'UNFORMATTED_VALUE');
        params.set('dateTimeRenderOption', 'FORMATTED_STRING');
        const data = await apiFetch(fetchFn, token, 'https://sheets.googleapis.com/v4/spreadsheets/' + spreadsheetId + '/values:batchGet?' + params.toString());
        return data.valueRanges?.[0]?.values || [];
      },
```

At the end of `patchSpreadsheet`, after appends and deletes, add:

```javascript
        if (!daysDelta.empty) {
          const latestDays = await this.readDaysValues(spreadsheetId);
          if (sheetApi.daysSheetNeedsReorder(latestDays)) {
            const ordered = sheetApi.orderedDaysSheetRows(latestDays);
            const width = Math.max(1, ...(ordered.map(row => row.length)));
            const lastCol = columnLetter(width - 1);
            if (ordered.length > 1) {
              await apiFetch(fetchFn, token, 'https://sheets.googleapis.com/v4/spreadsheets/' + spreadsheetId + '/values:batchUpdate', {
                method: 'POST',
                body: JSON.stringify({
                  valueInputOption: 'RAW',
                  data: [{
                    range: 'days!A2:' + lastCol + ordered.length,
                    majorDimension: 'ROWS',
                    values: ordered.slice(1)
                  }]
                })
              });
            }
            if ((latestDays || []).length > ordered.length) {
              const clearRange = 'days!A' + (ordered.length + 1) + ':' + lastCol + latestDays.length;
              await apiFetch(fetchFn, token, 'https://sheets.googleapis.com/v4/spreadsheets/' + spreadsheetId + '/values/' + clearRange + ':clear', {
                method: 'POST',
                body: JSON.stringify({})
              });
            }
          }
        }
```

Empty-sheet writes already go through `daysToRows`, which Task 1 sorts newest first. Do not run the reorder path for an empty sheet.

If reorder throws, let the error surface from `syncWithGoogle`. Day content writes that already succeeded stay in the sheet.

- [ ] **Step 4: Run tests to verify they pass**

Run: `node --test tests/google.test.js tests/sheet.test.js`  
Expected: PASS

If an older incremental test fails because its `batchGet` mock always returns the original sheet, update that mock so a second `days` read sees appended or deleted rows. Do not weaken the newest-first assertions.

---

### Task 4: Document newest-first order and run the full suite

**Files:**
- Modify: `README.txt:16`
- Modify: `README.txt:28`
- Test: `tests/google-app.test.js`

**Interfaces:**
- Consumes: README copy about export and Google sync
- Produces: README states that `days`, CSV, and JSON go from newest to oldest

- [ ] **Step 1: Write the failing README test**

In `tests/google-app.test.js`, inside `it('keeps CSV export, Google settings, and newest-first Markdown')`, add:

```javascript
    assert.match(readme, /CSV и JSON.*от новых к старым|от новых к старым.*CSV/);
    assert.match(readme, /лист days.*от новых к старым|days.*от самой новой/);
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `node --test tests/google-app.test.js`  
Expected: FAIL because README still describes CSV as a copy of `days` without newest-first order.

- [ ] **Step 3: Update README**

Replace the export sentence so it says Markdown, CSV, and JSON all list days from newest to oldest. Keep the field list for CSV and JSON.

In the storage paragraph, add that after sync the `days` sheet lists records from the newest date to the oldest.

Exact replacements:

In the export paragraph, change:

`CSV повторяет лист days: дата, заметка, флаги вопросов и updated_at. JSON повторяет те же поля, что CSV: date, note, флаги q_ и updated_at.`

to:

`CSV и JSON повторяют лист days и тоже идут от новых к старым: date, note, флаги q_ и updated_at.`

In the storage paragraph, after `синхронизирует листы days, questions и settings.`, add:

`Лист days после синхронизации идёт от самой новой даты к самой старой.`

- [ ] **Step 4: Run the full suite**

Run: `npm test`  
Expected: PASS

- [ ] **Step 5: Browser check**

If a local server is already running, use it. Otherwise run `npm start` and open `http://localhost:8080`.

Mark a day, sync if Google is connected, and confirm the newest day is at the top of `days`. Download CSV and JSON and confirm newest days are first. If Google OAuth cannot be completed here, rely on the unit tests for sheet order and still check CSV and JSON in the browser.
