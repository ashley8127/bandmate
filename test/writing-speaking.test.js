const test = require('node:test');
const assert = require('node:assert');
const AI = require('../src/ai-grading.js');

const ESSAY = `Some people argue that university students should be free to study any subject they enjoy, while others believe that they should focus only on courses that lead directly to a career. This essay will discuss both views and explain why a balance between personal interest and practical value is the most sensible approach.

On the one hand, studying a subject purely out of interest can be extremely motivating. Students who genuinely love history, literature or philosophy are more likely to read widely, attend lectures and produce original work, because their curiosity drives them rather than external pressure. Moreover, universities have traditionally existed to expand knowledge for its own sake, and many important discoveries came from research that seemed useless at the time. For example, early work on number theory later became essential for modern computer security.

On the other hand, a degree is expensive, and graduates need to earn a living. If students choose subjects with very few job opportunities, they may struggle with debt and unemployment, which can cause serious stress. Employers, furthermore, usually look for practical skills such as programming, data analysis or engineering, so career-focused courses give students a clearer path into work. In countries where tuition fees are high, this argument becomes even stronger.

In my opinion, the two views are not completely opposed. Students should choose a subject they find interesting, but they should also develop transferable skills, such as communication and critical thinking, which employers value in almost every industry. Universities can support this by offering internships and careers advice alongside academic study.

In conclusion, although career prospects matter, forcing students into subjects they dislike is counterproductive. A combination of genuine interest and practical preparation gives graduates both satisfaction and security.`;

test('countWords', () => {
  assert.strictEqual(AI.countWords(''), 0);
  assert.strictEqual(AI.countWords('Hello, world!'), 2);
  assert.strictEqual(AI.countWords("don't give up"), 3);
  assert.ok(AI.countWords(ESSAY) >= 250, 'sample essay meets Task 2 minimum: ' + AI.countWords(ESSAY));
});

test('highlightIssues finds errors with correct offsets', () => {
  const text = 'The the informations are wrong.';
  const issues = AI.highlightIssues(text);
  assert.ok(issues.length >= 2);
  for (const it of issues) assert.strictEqual(text.slice(it.start, it.end), it.text);
  assert.ok(issues.some(i => /repeated/i.test(i.type)));
  assert.ok(issues.some(i => i.text === 'informations'));
  // sorted, non-overlapping
  for (let i = 1; i < issues.length; i++) assert.ok(issues[i].start >= issues[i - 1].end);
});

test('heuristicWriting: decent essay lands in a plausible band range', () => {
  const r = AI.heuristicWriting(ESSAY, 'task2');
  assert.strictEqual(r.source, 'offline estimate');
  assert.strictEqual(r.criteria.length, 4);
  assert.deepStrictEqual(r.criteria.map(c => c.key),
    ['taskResponse', 'coherence', 'lexical', 'grammar']);
  assert.ok(r.overall >= 5.5 && r.overall <= 8, 'overall ' + r.overall);
  assert.ok(Math.abs((r.range[1] - r.range[0]) - 0.5) < 1e-9);
  for (const c of r.criteria) {
    assert.ok(c.evidence.length >= 1 && ESSAY.includes(c.evidence[0].slice(0, 40)),
      'evidence quoted from essay: ' + c.key);
    assert.ok(c.feedback.length > 10);
  }
});

test('heuristicWriting: Task 1 naming, under-length cap, empty text', () => {
  const t1 = AI.heuristicWriting(ESSAY, 'task1');
  assert.strictEqual(t1.criteria[0].name, 'Task Achievement');
  const short = AI.heuristicWriting('I think students should study hard. It is good for jobs. ' +
    'Also they can earn money and help their family in the future.', 'task2');
  assert.ok(short.criteria[0].band < t1.criteria[0].band, 'under-length capped');
  assert.ok(short.criteria[0].feedback.includes('250'));
  const empty = AI.heuristicWriting('', 'task2');
  assert.ok(empty.criteria.every(c => c.band <= 3));
});

test('averageRuns + range width 0.5', () => {
  const mk = bands => ({ criteria: bands.map((b, i) =>
    ({ key: 'k' + i, name: 'C' + i, band: b, evidence: ['e' + i], feedback: 'f' })) });
  const avg = AI.averageRuns(mk([6, 6.5, 7, 6]), mk([6.5, 6.5, 6.5, 6.5]));
  assert.deepStrictEqual(avg.criteria.map(c => c.band), [6.5, 6.5, 7, 6.5].map(b => AI.roundHalf(b)));
  assert.strictEqual(avg.range[1] - avg.range[0], 0.5);
  assert.ok(avg.overall >= avg.range[0] - 0.25 && avg.overall <= avg.range[1] + 0.25);
});

test('compareVersions deltas', () => {
  const v1 = AI.heuristicWriting(ESSAY.slice(0, 600), 'task2');
  const v2 = AI.heuristicWriting(ESSAY, 'task2');
  const cmp = AI.compareVersions(v1, v2);
  assert.strictEqual(cmp.length, 4);
  for (const c of cmp) assert.strictEqual(c.delta, Math.round((c.v2 - c.v1) * 2) / 2);
  assert.deepStrictEqual(AI.compareVersions(null, v2), []);
});

test('heuristicSpeaking: fillers, pace, pronunciation limitation', () => {
  const tr = 'Um, I would like to learn photography, uh, because I think it is, like, ' +
    'a really useful skill. You know, when I travel I take many photos with my phone, ' +
    'but they are not very good. If I learned about light and composition, my pictures ' +
    'would be much better, and I could also share them with my friends online.';
  const r = AI.heuristicSpeaking(tr, 45);
  assert.deepStrictEqual(r.criteria.map(c => c.key),
    ['fluency', 'lexical', 'grammar', 'pronunciation']);
  assert.ok(r.fillers >= 3, 'fillers counted: ' + r.fillers);
  assert.ok(r.wpm > 0);
  assert.match(r.limitations, /pronunciation/i);
  assert.match(r.criteria[3].feedback, /cannot be judged from a transcript/i);
});

test('parseAIResponse strips fences, rejects junk', () => {
  const raw = '```json\n{"criteria":[' +
    '{"key":"fluency","band":6.5,"evidence":["hello"],"feedback":"ok"},' +
    '{"key":"lexical","band":6,"evidence":[],"feedback":"ok"},' +
    '{"key":"grammar","band":7,"evidence":[],"feedback":"ok"},' +
    '{"key":"pronunciation","band":6,"evidence":[],"feedback":"ok"}]}\n```';
  const p = AI.parseAIResponse(raw);
  assert.strictEqual(p.criteria.length, 4);
  assert.strictEqual(p.criteria[0].name, 'Fluency & Coherence');
  assert.strictEqual(AI.parseAIResponse('no json here'), null);
});

test('gradeWriting offline without key is labelled offline estimate', async () => {
  const r = await AI.gradeWriting({ text: ESSAY, taskType: 'task2', prompt: 'Q', settings: {} });
  assert.strictEqual(r.source, 'offline estimate');
  assert.match(r.note, /offline estimate/i);
  assert.strictEqual(r.runs.length, 2);
});

test('gradeWriting with Gemini key: two passes averaged', async () => {
  let calls = 0; const temps = [];
  const payload = bands => ({ ok: true, json: async () => ({ candidates: [{ content: { parts: [
    { text: JSON.stringify({ criteria: ['taskResponse', 'coherence', 'lexical', 'grammar']
      .map((k, i) => ({ key: k, band: bands[i], evidence: ['quote'], feedback: 'fb' })) }) }] } }] }) });
  const fetchFn = async (url, opts) => {
    calls++;
    assert.match(url, /generativelanguage\.googleapis\.com/);
    assert.strictEqual(opts.headers['x-goog-api-key'], 'test-key');
    temps.push(JSON.parse(opts.body).generationConfig.temperature);
    return payload(calls === 1 ? [6, 6, 6, 6] : [7, 7, 7, 7]);
  };
  const r = await AI.gradeWriting({ text: ESSAY, taskType: 'task2', prompt: 'Q',
    settings: { geminiApiKey: 'test-key' }, fetchFn });
  assert.strictEqual(calls, 2, 'two independent passes');
  assert.deepStrictEqual(temps.sort(), [0.2, 0.7]);
  assert.strictEqual(r.source, 'Gemini AI');
  assert.strictEqual(r.overall, 6.5);
  assert.deepStrictEqual(r.range, [6.5, 7]);
});

test('gradeWriting fetch failure falls back offline, never throws', async () => {
  const r = await AI.gradeWriting({ text: ESSAY, taskType: 'task2', prompt: 'Q',
    settings: { geminiApiKey: 'bad' },
    fetchFn: async () => { throw new Error('network down'); } });
  assert.strictEqual(r.source, 'offline estimate');
  assert.match(r.note, /unavailable/i);
});

test('gradeSpeaking offline includes limitations', async () => {
  const r = await AI.gradeSpeaking({ transcript: ESSAY.slice(0, 500), part: 'part2',
    question: 'Describe a skill', durationSec: 90, settings: {} });
  assert.strictEqual(r.source, 'offline estimate');
  assert.match(r.limitations, /transcript/i);
  assert.strictEqual(r.criteria.length, 4);
});
