// Regression tests for reviewer BLOCK B1/B2: exercise the real index.html
// adapter + parser shape that app.js normalizeTest consumes.
const test = require('node:test'); const assert = require('node:assert');
const fs = require('fs'); const vm = require('vm'); const path = require('path');
const root = path.join(__dirname, '..');
function loadWindow() {
  const ctx = vm.createContext({ console });
  ctx.window = ctx; ctx.self = ctx;
  const window = ctx;
  for (const f of ['src/parser.js','src/engine.js','src/exporters.js']) {
    vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'), ctx);
  }
  const html = fs.readFileSync(path.join(root,'src/index.html'),'utf8');
  const m = html.match(/\/\/ Integration aliases[\s\S]*?<\/script>/);
  assert.ok(m, 'adapter script present');
  vm.runInContext(m[0].replace(/<\/script>$/,''), ctx);
  return window;
}
const FIXTURE = `READING PASSAGE 1
The City Library

Para one text here.

Para two more text.

Questions 1-2
Do the following statements agree with the information given in Reading Passage 1?
Write TRUE, FALSE or NOT GIVEN.
1. The library is old.
2. It opens at nine.

Questions 3-3
Choose the correct letter, A, B, C or D.
3. Why was it built?
A To store books
B To sell food
C To park cars
D To teach dance

Questions 4-4
Complete the sentence below.
Write NO MORE THAN TWO WORDS.
4. The library lends ______ to members.`;
test('B1: adapter grading with correct answers scores full, not zero', () => {
  const w = loadWindow();
  const parsed = w.Parser.parseTest(FIXTURE);
  const key = w.Parser.parseAnswerKey('1 TRUE 2 FALSE 3 A 4 books').answers;
  const questions = parsed.questions.map(q => ({...q, id:'q'+q.number, answer:key[q.number]}));
  const answers = {}; questions.forEach(q => answers[q.id] = q.answer);
  const r = w.Engine.grade({questions}, answers);
  assert.equal(r.score, 4); assert.deepEqual(r.wrong, []);
});
test('B2: parser shape carries passage body, types, options, key', () => {
  const w = loadWindow();
  const parsed = w.Parser.parseTest(FIXTURE);
  assert.ok(parsed.passages[0].body.includes('Para one'));
  assert.equal(parsed.questions[0].type, 'true_false_not_given');
  assert.equal(parsed.questions[2].options[0].label, 'A');
  assert.equal(w.Parser.parseAnswerKey('1 TRUE').answers['1'], 'TRUE');
});
test('B3/B4: settings mount point + blind gates exist in app.js', () => {
  const app = fs.readFileSync(path.join(root,'src/app.js'),'utf8');
  assert.ok(app.includes('id="update-settings"'));
  assert.ok(app.includes('Answers are still hidden'));
  assert.ok(!app.includes("esc(c.from)"), 'stats must not leak correct answer');
});
test('tester BLOCK: demo Reading/Listening correct answers score full via adapter', () => {
  const w = loadWindow();
  const fs2 = require('fs');
  const ctx = w; // window === vm global
  vm.runInContext(fs2.readFileSync(path.join(root,'src/demo-data.js'),'utf8'), ctx);
  for (const t of w.BandMateDemo) {
    const answers = {}; t.questions.forEach(q => answers[q.id] = String(q.answer).split(/\s*\/\s*/)[0]);
    const r = w.Engine.grade(t, answers);
    assert.equal(r.score, t.questions.length, t.id + ' wrong=' + JSON.stringify(r.wrong));
  }
});
