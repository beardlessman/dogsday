# Questions Sheet Sync Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let the user edit day questions in the Google Sheet `questions` tab and see those changes on dogsday after sync, while unsynced edits from site settings still win.

**Architecture:** Parse and validate the raw `questions` sheet in `sheet.js`. `syncWithGoogle` merges questions with a local dirty flag, writes the merged list, and returns it. `app.js` stores `dog-days:questions-dirty`, applies returned questions to `dog-days:settings-v5`, and leaves app name behavior unchanged.

**Tech Stack:** Vanilla JS, Node test runner, Google Sheets API.

## Global Constraints

- Questions can be edited both in site settings and in the sheet.
- Unsynced site question edits win over the sheet.
- If site questions are not dirty after the last sync, the site takes the `questions` sheet.
- The sheet may change texts, order, add rows, and delete rows. Allowed count is 1 to 10 questions.
- Empty `id` is generated on sync.
- Empty `title`, `yes`, or `no` is a sync error.
- A fully empty `questions` sheet is not an error: sync writes local questions.
- On validation error the spreadsheet is not cleared and local questions are not replaced.
- App name field, `appName()`, and the `settings` sheet stay unchanged.
- Do not commit unless the user asks.

---

### Task 1: Parse and validate the questions sheet

**Files:**
- Modify: `sheet.js`
- Test: `tests/sheet.test.js`

**Interfaces:**
- Produces: `parseQuestionsSheet(rows) -> {empty: boolean, questions: Array}`  
  Throws `Error` with message `Не удалось прочитать вопросы из таблицы.` when the sheet has data rows that are invalid.

- [ ] **Step 1: Write the failing tests**

Add to `tests/sheet.test.js`:

```javascript
describe('questions sheet sync parse', () => {
  it('reads a valid questions sheet and fills an empty id', () => {
    const parsed = sheet.parseQuestionsSheet([
      ['id', 'title', 'yes', 'no', 'order'],
      ['good', 'Как прошёл твой день?', 'Хорошо', 'Плохо', '2'],
      ['', 'Гуляли?', 'Да', 'Нет', '1']
    ]);
    assert.equal(parsed.empty, false);
    assert.equal(parsed.questions[0].title, 'Гуляли?');
    assert.ok(parsed.questions[0].id);
    assert.equal(parsed.questions[1].id, 'good');
  });

  it('treats a header-only questions sheet as empty', () => {
    const parsed = sheet.parseQuestionsSheet([['id', 'title', 'yes', 'no', 'order']]);
    assert.equal(parsed.empty, true);
    assert.deepEqual(parsed.questions, []);
  });

  it('rejects blank texts, duplicate ids and more than 10 questions', () => {
    assert.throws(() => sheet.parseQuestionsSheet([
      ['id', 'title', 'yes', 'no', 'order'],
      ['good', '', 'Хорошо', 'Плохо', '1']
    ]), {message: 'Не удалось прочитать вопросы из таблицы.'});
    assert.throws(() => sheet.parseQuestionsSheet([
      ['id', 'title', 'yes', 'no', 'order'],
      ['good', 'A', 'Да', 'Нет', '1'],
      ['good', 'B', 'Да', 'Нет', '2']
    ]), {message: 'Не удалось прочитать вопросы из таблицы.'});
    const rows = [['id', 'title', 'yes', 'no', 'order']];
    for (let i = 1; i <= 11; i++) rows.push(['q' + i, 'Q' + i, 'Да', 'Нет', String(i)]);
    assert.throws(() => sheet.parseQuestionsSheet(rows), {message: 'Не удалось прочитать вопросы из таблицы.'});
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `node --test tests/sheet.test.js`  
Expected: FAIL because `parseQuestionsSheet` is not defined.

- [ ] **Step 3: Implement `parseQuestionsSheet`**

In `sheet.js`, add a strict parser that does not default empty `yes`/`no`, generates ids, sorts by `order` or row index, and export it.

- [ ] **Step 4: Run tests to verify they pass**

Run: `node --test tests/sheet.test.js`  
Expected: PASS

---

### Task 2: Merge questions during Google sync

**Files:**
- Modify: `google.js`
- Test: `tests/google.test.js`

**Interfaces:**
- Consumes: `parseQuestionsSheet(rows)`
- Produces: `syncWithGoogle({..., questions, questionsDirty})` writes merged questions and returns `{ok, questions, days, spreadsheetId, spreadsheetUrl}`

- [ ] **Step 1: Write the failing tests**

Add tests that:

1. When `questionsDirty` is false, remote question title is written back and returned.
2. When `questionsDirty` is true, local question title is written back.
3. Invalid remote questions reject and do not call `questions!A:ZZ:clear`.
4. Header-only remote questions keep local questions and still write.

- [ ] **Step 2: Run tests to verify they fail**

Run: `node --test tests/google.test.js`  
Expected: FAIL because sync still always writes local questions.

- [ ] **Step 3: Implement merge in `readSpreadsheet` and `syncWithGoogle`**

Return raw `questionsValues`. Parse them. If not dirty and sheet is valid and non-empty, use remote questions. If dirty, use local. If invalid, throw before any clear. Return merged questions.

- [ ] **Step 4: Run tests to verify they pass**

Run: `node --test tests/google.test.js`  
Expected: PASS

---

### Task 3: Apply synced questions in the app

**Files:**
- Modify: `app.js`
- Modify: `README.txt`
- Test: `tests/google-app.test.js`

**Interfaces:**
- Consumes: `syncWithGoogle` result `questions`
- Produces: localStorage `dog-days:questions-dirty`, updated `prefs.cards`

- [ ] **Step 1: Write the failing wiring tests**

Assert `app.js` contains `dog-days:questions-dirty`, passes `questionsDirty` into `syncWithGoogle`, and writes returned questions into settings. Assert README mentions editing questions in the sheet.

- [ ] **Step 2: Run tests to verify they fail**

Run: `node --test tests/google-app.test.js`  
Expected: FAIL on missing dirty-flag wiring.

- [ ] **Step 3: Implement app wiring and README**

On settings save set dirty true. Pass dirty into sync. On success save returned cards, keep existing name, clear dirty, reload UI.

- [ ] **Step 4: Run the full suite**

Run: `npm test`  
Expected: PASS

- [ ] **Step 5: Browser check**

Open local settings, confirm question editor still works. Live Google edit is covered by unit tests if OAuth cannot be completed here.
