'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const engine = require('../src/engine.js');

test('normalizes answers and checks TFNG synonyms', () => {
  assert.equal(engine.normalizeAnswer('  NG. ', 'true_false_not_given'), 'not given');
  assert.equal(engine.normalizeAnswer('" TRUE; "', 'true_false_not_given'), 'true');
  assert.equal(engine.normalizeAnswer('Y', 'yes_no_not_given'), 'yes');
  assert.equal(engine.normalizeAnswer('N', 'yes_no_not_given'), 'no');

  const tfng = { number: 1, type: 'true_false_not_given' };
  const ynng = { number: 2, type: 'yes_no_not_given' };
  assert.equal(engine.isCorrect(tfng, 't', 'TRUE'), true);
  assert.equal(engine.isCorrect(tfng, 'notgiven', 'NG'), true);
  assert.equal(engine.isCorrect(ynng, 'y', 'yes'), true);
});

test('multiple choice resolves labels and option text in both directions', () => {
  const question = {
    number: 1,
    type: 'multiple_choice',
    options: [
      { label: 'A', text: 'Red fox' },
      { label: 'B', text: 'xylophone-unicorn' }
    ]
  };
  assert.equal(engine.isCorrect(question, 'B.', 'xylophone unicorn'), true);
  assert.equal(engine.isCorrect(question, 'xylophone-unicorn', 'b'), true);
  assert.equal(engine.isCorrect(question, 'a', 'B'), false);
});

test('alternatives, hyphen spacing, punctuation, strictness, and unanswered values', () => {
  const fill = { number: 1, type: 'gap_fill' };
  assert.equal(engine.isCorrect(fill, ' WELL known! ', 'well-known'), true);
  assert.equal(engine.isCorrect(fill, 'two', '2'), true);
  assert.equal(engine.isCorrect(fill, ' solar panel. ', 'wind turbine / solar panel'), true);
  assert.equal(engine.isCorrect(fill, 'solar panel', 'solar panel; wind turbine'), true);
  assert.equal(engine.isCorrect(fill, '', 'solar panel'), false);
  assert.equal(engine.isCorrect(fill, 'a solar panel', 'solar panel'), false);
});

test('gradeBlind returns grading summary without leaking answer keys', () => {
  const input = {
    questions: [
      { number: 1, type: 'gap_fill' },
      { number: 2, type: 'multiple_choice', options: [{ label: 'A', text: 'other' }, { label: 'B', text: 'xylophone-unicorn' }] },
      { number: 3, type: 'short_answer' }
    ],
    answerKey: { 1: 'solar panel', 2: 'B', 3: 'green house' },
    answers: { 1: 'solar panel', 2: 'a', 3: '' }
  };
  const result = engine.gradeBlind(input);
  assert.equal(result.score, 1);
  assert.equal(result.total, 3);
  assert.deepEqual(result.correct, [1]);
  assert.deepEqual(result.wrong, [2, 3]);
  assert.deepEqual(result.unanswered, [3]);
  assert.equal(result.byType.gap_fill.correct, 1);
  assert.equal(result.byType.multiple_choice.wrong, 1);
  assert.equal(JSON.stringify(result).includes('xylophone-unicorn'), false);
});

test('gradeRetry restricts grading to selected retry numbers', () => {
  const input = {
    questions: [
      { number: 1, type: 'short_answer' },
      { number: 2, type: 'short_answer' },
      { number: 3, type: 'short_answer' }
    ],
    answerKey: { 1: 'one', 2: 'two', 3: 'three' },
    answers: { 1: 'wrong', 2: 'two', 3: '' },
    retryNumbers: [1, 3]
  };
  const result = engine.gradeRetry(input);
  assert.equal(result.total, 2);
  assert.equal(result.score, 0);
  assert.deepEqual(result.wrong, [1, 3]);
  assert.deepEqual(result.unanswered, [3]);
});

test('revealAnswers returns answers and correctness in question number order', () => {
  const input = {
    questions: [
      { number: 2, type: 'gap_fill' },
      { number: 1, type: 'true_false_not_given' }
    ],
    answerKey: { 1: 'TRUE', 2: 'solar panel' },
    answers: { 1: 't', 2: 'wind turbine' }
  };
  assert.deepEqual(engine.revealAnswers(input), [
    { number: 1, type: 'true_false_not_given', userAnswer: 't', correctAnswer: 'TRUE', isCorrect: true },
    { number: 2, type: 'gap_fill', userAnswer: 'wind turbine', correctAnswer: 'solar panel', isCorrect: false }
  ]);
});

test('tracker banks focus time and records real answer changes', () => {
  let now = 100;
  const tracker = engine.createTracker({ now: () => now });
  tracker.focus(1);
  now = 160;
  tracker.recordAnswer(1, ' A ', { confidence: 'sure' });
  tracker.recordAnswer(1, 'a', { confidence: 'guess' });
  tracker.recordAnswer(1, 'B', { confidence: 'guess' });
  tracker.focus(2);
  now = 210;
  tracker.setConfidence(2, 'sure');
  tracker.toggleReview(2);
  tracker.focus(1);
  now = 250;
  const snapshot = tracker.snapshot();

  assert.equal(snapshot.timeMs['1'], 100);
  assert.equal(snapshot.timeMs['2'], 50);
  assert.equal(snapshot.totalTimeMs, 150);
  assert.equal(snapshot.answers['1'], 'B');
  assert.equal(snapshot.confidence['1'], 'guess');
  assert.deepEqual(snapshot.review, [2]);
  assert.equal(snapshot.changes.length, 2);
  assert.deepEqual(snapshot.changes[0], { number: 1, from: '', to: ' A ', at: 160 });
  assert.deepEqual(snapshot.changes[1], { number: 1, from: ' A ', to: 'B', at: 160 });
});

test('summarizeAttempt detects direction of answer changes and aggregates', () => {
  const result = engine.summarizeAttempt({
    questions: [
      { number: 1, type: 'true_false_not_given' },
      { number: 2, type: 'gap_fill' },
      { number: 3, type: 'gap_fill' }
    ],
    answerKey: { 1: 'TRUE', 2: 'solar panel', 3: 'wind turbine' },
    answers: { 1: 'FALSE', 2: 'solar panel', 3: '' },
    changes: [
      { number: 1, from: 'TRUE', to: 'FALSE', at: 1 },
      { number: 2, from: 'solar panel', to: 'solar panel ', at: 2 }
    ],
    confidence: { 1: 'guess', 2: 'sure' },
    timeMs: { 1: 30, 2: 50, 3: 20 }
  });
  assert.equal(result.score, 1);
  assert.deepEqual(result.changedCorrectToWrong, [1]);
  assert.deepEqual(result.changedWrongToCorrect, []);
  assert.equal(result.perQuestion[0].changeCount, 1);
  assert.equal(result.perQuestion[0].changedCorrectToWrong, true);
  assert.equal(result.confidence.sure.total, 1);
  assert.equal(result.confidence.sure.correct, 1);
  assert.equal(result.confidence.guess.total, 1);
  assert.equal(result.confidence.guess.correct, 0);
  assert.equal(result.confidence.unmarked.total, 1);
  assert.equal(result.byType.gap_fill.total, 2);
  assert.equal(result.byType.gap_fill.avgTimeMs, 35);
  assert.equal(result.totalTimeMs, 100);
  assert.equal(result.avgTimeMs, 100 / 3);
});

test('error notebook adds, deduplicates, progresses and graduates immutably', () => {
  const start = new Date('2025-01-01T00:00:00.000Z');
  const original = [{
    id: 't:1',
    testId: 't',
    questionNumber: 1,
    type: 'gap_fill',
    prompt: 'Prompt',
    correctAnswer: 'solar panel',
    stage: 2,
    dueAt: '2025-01-08T00:00:00.000Z',
    addedAt: '2025-01-01T00:00:00.000Z',
    lastReviewedAt: null,
    history: []
  }];
  const added = engine.addToErrorNotebook(original, [
    { testId: 't', questionNumber: 1, userAnswer: 'wrong' },
    { testId: 't', questionNumber: 2, type: 'short_answer', prompt: 'P2', correctAnswer: 'two', userAnswer: 'three' }
  ], start);

  assert.equal(original[0].stage, 2);
  assert.equal(original[0].history.length, 0);
  assert.equal(added.length, 2);
  assert.equal(added[0].stage, 0);
  assert.equal(added[0].dueAt, '2025-01-02T00:00:00.000Z');
  assert.equal(added[0].history.length, 1);

  let entry = added[1];
  assert.equal(entry.dueAt, '2025-01-02T00:00:00.000Z');
  entry = engine.reviewError(entry, true, new Date('2025-01-02T00:00:00.000Z'), 'two');
  assert.equal(entry.stage, 1);
  assert.equal(entry.dueAt, '2025-01-05T00:00:00.000Z');
  entry = engine.reviewError(entry, true, '2025-01-05T00:00:00.000Z', 'two');
  assert.equal(entry.stage, 2);
  assert.equal(entry.dueAt, '2025-01-12T00:00:00.000Z');
  entry = engine.reviewError(entry, true, Date.parse('2025-01-12T00:00:00.000Z'), 'two');
  assert.equal(entry.graduated, true);
  assert.equal(entry.dueAt, null);

  const reset = engine.reviewError(added[0], false, start, 'wrong');
  assert.equal(reset.stage, 0);
  assert.equal(reset.dueAt, '2025-01-02T00:00:00.000Z');
  assert.equal(added[0].stage, 0);
  assert.equal(added[0].history.length, 1);

  const due = engine.dueEntries(added, '2025-01-02T00:00:00.000Z');
  assert.deepEqual(due.map(item => item.questionNumber), [1, 2]);
});

test('due entries are filtered and sorted by due date', () => {
  const notebook = [
    { questionNumber: 1, dueAt: '2025-01-03T00:00:00.000Z', graduated: false },
    { questionNumber: 2, dueAt: '2025-01-01T00:00:00.000Z', graduated: false },
    { questionNumber: 3, dueAt: '2025-01-01T00:00:00.000Z', graduated: true },
    { questionNumber: 4, dueAt: '2025-01-05T00:00:00.000Z', graduated: false }
  ];
  assert.deepEqual(
    engine.dueEntries(notebook, '2025-01-03T00:00:00.000Z').map(item => item.questionNumber),
    [2, 1]
  );
});

test('raw score converts to approximate IELTS bands', () => {
  assert.equal(engine.rawScoreToBand(40, 40, 'listening'), 9);
  assert.equal(engine.rawScoreToBand(30, 40, 'listening'), 7);
  assert.equal(engine.rawScoreToBand(23, 40, 'reading'), 6);
  assert.equal(engine.rawScoreToBand(15, 20, 'listening'), 7);
  assert.equal(engine.rawScoreToBand(10, 40, 'reading'), 4);
  assert.equal(engine.rawScoreToBand(-1, 40, 'reading'), null);
  assert.equal(engine.rawScoreToBand(10, 0, 'reading'), null);
});
