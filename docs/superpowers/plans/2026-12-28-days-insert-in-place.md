# Days Insert In Place Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** On an already newest-first `days` sheet, insert each new day into its date row and skip rewriting the whole sheet.

**Architecture:** `sheet.js` chooses the insert row from current sheet dates. `google.js` still updates and deletes changed rows first. If the sheet is already newest-first, it inserts each new day with `insertDimension` and writes only that row. If the order is wrong, it keeps the current append-and-reorder path.

**Tech Stack:** Vanilla JS, Node test runner, Google Sheets API.

## Global Constraints

- Today’s day, if it is the newest date, is inserted directly under the header.
- A filled-in past day is inserted between neighboring dates.
- Existing rows only shift. Their notes, answers, and extra columns stay with the same days.
- Full sheet reorder runs only when dates are not already newest-first or rows were moved by hand.
- A note or answer edit still updates only that row.
- An empty new spreadsheet is still filled newest-first.
- CSV, JSON, Markdown, `questions`, and `settings` stay unchanged.
- Do not commit unless the user asks.
- Do not clear the whole `days` sheet with `A:ZZ:clear`.

---

### Task 1: Choose the insert row for a new day

**Files:**
- Modify: `sheet.js`
- Test: `tests/sheet.test.js`

**Interfaces:**
- Consumes: `sheetHeader`, `headerIndex`, `parseSheetDate`, `isBlankRow`
- Produces: `dayInsertRow(rows, date) -> number`  
  Returns the 1-based sheet row where `date` should be inserted on a newest-first `days` sheet. Newest date returns `2`. An older date returns the row of the first existing day whose date is smaller. If every existing date is newer, returns one past the last sheet row. Blank rows are skipped when comparing dates, but the returned index is still a sheet row number.

- [ ] **Step 1: Write the failing tests**

Add to `tests/sheet.test.js`:

```javascript
describe('days insert row', () => {
  const newestFirst = [
    ['date', 'note', 'q_good', 'updated_at', 'mood'],
    ['2026-12-25', 'сегодня', 'TRUE', '2026-12-25T09:00:00.000Z', 'новый'],
    ['2026-12-23', 'позавчера', 'FALSE', '2026-12-23T10:00:00.000Z', 'старый']
  ];

  it('inserts the newest date directly under the header', () => {
    assert.equal(sheet.dayInsertRow(newestFirst, '2026-12-26'), 2);
  });

  it('inserts a past date between neighboring days', () => {
    assert.equal(sheet.dayInsertRow(newestFirst, '2026-12-24'), 3);
  });

  it('inserts the oldest date after the last day', () => {
    assert.equal(sheet.dayInsertRow(newestFirst, '2026-12-22'), 4);
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `node --test tests/sheet.test.js`  
Expected: FAIL because `dayInsertRow` is not defined.

- [ ] **Step 3: Implement `dayInsertRow` and export it**

Add to `sheet.js` after `daysSheetNeedsReorder`:

```javascript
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
```

Export it next to `daysSheetNeedsReorder`:

```javascript
    dayInsertRow,
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `node --test tests/sheet.test.js`  
Expected: PASS

---

### Task 2: Insert new days in place on an ordered sheet

**Files:**
- Modify: `google.js`
- Test: `tests/google.test.js`

**Interfaces:**
- Consumes: `sheetApi.dayInsertRow(rows, date)`, `sheetApi.daysSheetNeedsReorder(rows)`, `sheetApi.diffDays`
- Produces: `patchSpreadsheet` inserts new days into an already newest-first sheet and does not rewrite every days row

- [ ] **Step 1: Write the failing tests**

In `tests/google.test.js`, extend `installDaysFetch` so `spreadsheets:batchUpdate` can insert a blank row:

```javascript
      if (String(url).endsWith('/spreadsheets/sheet-1:batchUpdate') || (String(url).includes('/spreadsheets/') && String(url).endsWith(':batchUpdate') && !String(url).includes('/values'))) {
        const body = options.body ? JSON.parse(options.body) : {requests: []};
        for (const request of body.requests || []) {
          if (request.insertDimension?.range?.dimension === 'ROWS') {
            const start = request.insertDimension.range.startIndex;
            state.rows.splice(start, 0, []);
          }
          if (request.deleteDimension?.range?.dimension === 'ROWS') {
            const start = request.deleteDimension.range.startIndex;
            state.rows.splice(start, 1);
          }
        }
        return jsonResponse({replies: []});
      }
```

Keep the existing meta and values handlers. Put this insert/delete handler before the generic `return jsonResponse({replies: []})`.

Replace `it('puts a newly synced day directly under the header')` with:

```javascript
  it('inserts a newest day under the header without rewriting every days row', async () => {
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
    const insert = calls.find(call => call.body?.requests?.some(item => item.insertDimension));
    assert.ok(insert);
    assert.equal(insert.body.requests[0].insertDimension.range.startIndex, 1);
    assert.equal(calls.some(call => call.url.includes('/values/days!') && call.url.includes(':append')), false);
    const rewrite = calls.find(call => call.url.includes('values:batchUpdate') && call.body?.data?.some(item => String(item.range).startsWith('days!A2:') && (item.values || []).length > 1));
    assert.equal(rewrite, undefined);
    assert.deepEqual(state.rows.map(row => row[0]), ['date', '2026-12-25', '2026-12-24']);
    assert.equal(state.rows[1][1], 'новый день');
  });
```

Replace `it('places a filled-in past day between neighboring dates')` with:

```javascript
  it('inserts a past day between neighboring dates without rewriting every days row', async () => {
    await store.saveDay({date: '2026-12-23', text: 'позавчера', answers: {good: false}, cards: questions});
    await store.saveDay({date: '2026-12-25', text: 'сегодня', answers: {good: true}, cards: questions});
    await store.replaceDays((await store.loadDays()).map(entry => ({...entry, dirty: false})));
    await store.saveDay({date: '2026-12-24', text: 'вчера', answers: {good: true}, cards: questions});
    const days = await store.loadDays();
    const calls = [];
    const state = daysState([
      ['date', 'note', 'q_good', 'updated_at', 'mood'],
      ['2026-12-25', 'сегодня', 'TRUE', days.find(e => e.date === '2026-12-25').updatedAt, 'новый'],
      ['2026-12-23', 'позавчера', 'FALSE', days.find(e => e.date === '2026-12-23').updatedAt, 'старый']
    ]);
    installDaysFetch(state, calls);
    await syncWithGoogle({store, questions, settings: {name: 'Собачьи дни', schema_version: 1}});
    const insert = calls.find(call => call.body?.requests?.some(item => item.insertDimension));
    assert.ok(insert);
    assert.equal(insert.body.requests[0].insertDimension.range.startIndex, 2);
    const rewrite = calls.find(call => call.url.includes('values:batchUpdate') && call.body?.data?.some(item => String(item.range).startsWith('days!A2:') && (item.values || []).length > 1));
    assert.equal(rewrite, undefined);
    assert.deepEqual(state.rows.map(row => [row[0], row[4]]), [
      ['date', 'mood'],
      ['2026-12-25', 'новый'],
      ['2026-12-24', undefined],
      ['2026-12-23', 'старый']
    ]);
  });
```

Keep `it('reorders an oldest-first days sheet even when day contents already match')` and `it('does not rewrite days rows when order and contents already match')`.

Also update `it('appends a new day without rewriting existing rows')` so a newest-first sheet with `2026-12-24` plus local `2026-12-25` expects an insert, not `:append`.

- [ ] **Step 2: Run tests to verify they fail**

Run: `node --test tests/google.test.js`  
Expected: FAIL because a new day is still appended and the sheet is rewritten.

- [ ] **Step 3: Insert in place when the sheet is already newest-first**

In `google.js` `patchSpreadsheet`, keep updates and deletes as they are.

After deletes, replace the current “always re-read and maybe rewrite” block with:

```javascript
        if (!daysDelta.empty) {
          let currentDays = remote.daysValues || [];
          if (daysDelta.deletes.length) currentDays = await this.readDaysValues(spreadsheetId);
          const orderedNow = !sheetApi.daysSheetNeedsReorder(currentDays);
          if (orderedNow && daysDelta.appends.length) {
            const meta = await apiFetch(fetchFn, token, 'https://sheets.googleapis.com/v4/spreadsheets/' + spreadsheetId + '?fields=sheets.properties');
            const daysSheetId = (meta.sheets || []).find(item => item.properties?.title === 'days')?.properties?.sheetId;
            const pending = daysDelta.appends
              .map(values => ({date: String(values[0] || ''), values}))
              .sort((a, b) => a.date.localeCompare(b.date));
            for (const item of pending) {
              const row = sheetApi.dayInsertRow(currentDays, item.date);
              await apiFetch(fetchFn, token, 'https://sheets.googleapis.com/v4/spreadsheets/' + spreadsheetId + ':batchUpdate', {
                method: 'POST',
                body: JSON.stringify({
                  requests: [{
                    insertDimension: {
                      range: {
                        sheetId: daysSheetId,
                        dimension: 'ROWS',
                        startIndex: row - 1,
                        endIndex: row
                      },
                      inheritFromBefore: false
                    }
                  }]
                })
              });
              await apiFetch(fetchFn, token, 'https://sheets.googleapis.com/v4/spreadsheets/' + spreadsheetId + '/values:batchUpdate', {
                method: 'POST',
                body: JSON.stringify({
                  valueInputOption: 'RAW',
                  data: dayRowUpdates(row, item.values, daysDelta.header)
                })
              });
              currentDays = currentDays.slice();
              currentDays.splice(row - 1, 0, item.values);
            }
          } else if (!orderedNow) {
            if (daysDelta.appends.length) {
              await apiFetch(fetchFn, token, 'https://sheets.googleapis.com/v4/spreadsheets/' + spreadsheetId + '/values/days!A1:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS', {
                method: 'POST',
                body: JSON.stringify({
                  majorDimension: 'ROWS',
                  values: daysDelta.appends.map(values => alignedDayValues(values, daysDelta.header))
                })
              });
            }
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
        }
```

Do not push days appends into the shared `appends` array when the sheet is already newest-first. Questions appends stay as they are.

If deletes already fetched sheet meta, reuse that response instead of requesting it twice.

If insert or reorder throws, let the error surface from `syncWithGoogle`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `node --test tests/google.test.js tests/sheet.test.js`  
Expected: PASS

If an older incremental test still expects `:append` for a new day on a newest-first sheet, update that assertion to the insert path. Do not weaken the newest-first row checks.

---

### Task 3: Document in-place insert and run the full suite

**Files:**
- Modify: `README.txt:28`
- Test: `tests/google-app.test.js`

**Interfaces:**
- Consumes: README storage paragraph
- Produces: README says a new day is inserted by date on an already ordered `days` sheet

- [ ] **Step 1: Write the failing README test**

In `tests/google-app.test.js`, inside `it('keeps CSV export, Google settings, and newest-first Markdown')`, add:

```javascript
    assert.equal(readme.includes('На уже упорядоченном листе новый день вставляется на место по дате, без перезаписи всех строк.'), true);
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `node --test tests/google-app.test.js`  
Expected: FAIL because README does not yet contain that sentence.

- [ ] **Step 3: Update README**

In the storage paragraph, after `Лист days после синхронизации идёт от самой новой даты к самой старой.`, add:

`На уже упорядоченном листе новый день вставляется на место по дате, без перезаписи всех строк.`

- [ ] **Step 4: Run the full suite**

Run: `npm test`  
Expected: PASS

- [ ] **Step 5: Browser check**

Use `https://dogsday.vercel.app` only after deploy, or local `http://localhost:3000` with Google connected. Hard-refresh first.

On an already newest-first sheet, mark today, sync, and confirm the new day is directly under the header and older rows stayed in place. If Google OAuth cannot be completed here, rely on the unit tests.
