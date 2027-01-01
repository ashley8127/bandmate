'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const parser = require('../src/parser.js');
const engine = require('../src/engine.js');
const exporters = require('../src/exporters.js');

const miniTestText = `Reading

Passage 1
Mira founded a small observatory beside Lake Orin in 2018. The observatory opens to visitors on clear nights. Its telescope was built by a local engineer, and the first public event took place in May. Mira now runs workshops for school groups.

Questions 1-3
Do the following statements agree with the information in the passage?
Write TRUE, FALSE or NOT GIVEN.

1. The observatory is beside Lake Orin.
2. The observatory opens every night.
3. Mira studied astronomy at university.

Questions 4-5
Choose the correct letter, A, B, C or D.

4. Who built the telescope?
A. Mira
B. A local engineer
C. A school group
D. A visitor

5. When was the first public event?
A. In 2018
B. In April
C. In May
D. On a clear night

Questions 6-7
Complete the sentences below.
Write NO MORE THAN TWO WORDS.

6. Mira founded the observatory in ________.
7. Mira runs workshops for ________.

Answers
1 TRUE
2 FALSE
3 NOT GIVEN
4 B
5 C
6 2018
7 school groups`;

test('mini Reading test flows from parsing through grading and error review', () => {
  const parsed = parser.parseTest(miniTestText);

  assert.equal(parser.validateTest(parsed).ok, true);

  let now = new Date('2027-01-01T12:00:00.000Z');
  const tracker = engine.createTracker({ now: () => now });

  tracker.recordAnswer(1, 'TRUE', { confidence: 'sure' });
  tracker.recordAnswer(2, 'TRUE', { confidence: 'guess' });
  tracker.recordAnswer(3, 'NOT GIVEN', { confidence: 'sure' });
  tracker.recordAnswer(4, 'B', { confidence: 'sure' });
  tracker.recordAnswer(5, 'A', { confidence: 'guess' });
  tracker.recordAnswer(6, '2018', { confidence: 'sure' });
  tracker.recordAnswer(7, 'school groups', { confidence: 'guess' });

  tracker.recordAnswer(1, 'FALSE', { confidence: 'guess' });
  tracker.recordAnswer(1, 'TRUE', { confidence: 'sure' });
  tracker.recordAnswer(1, 'FALSE', { confidence: 'guess' });

  const answers = tracker.snapshot().answers;
  const blind = engine.gradeBlind({
    questions: parsed.questions,
    answerKey: parsed.answerKey,
    answers,
  });

  assert.equal(blind.score, 4);
  assert.deepEqual(blind.wrong, [1, 2, 5]);
  assert.deepEqual(blind.correct, [3, 4, 6, 7]);
  assert.equal(JSON.stringify(blind).includes('school groups'), false);

  const retried = engine.gradeRetry({
    questions: parsed.questions,
    answerKey: parsed.answerKey,
    answers,
    retryNumbers: blind.wrong,
  });
  assert.ok(retried);

  const revealed = engine.revealAnswers({
    questions: parsed.questions,
    answerKey: parsed.answerKey,
    answers,
  });
  assert.ok(revealed.some((item) => item.number === 6 && item.correctAnswer === '2018'));

  const wrongItems = blind.wrong.map((questionNumber) => {
    const question = parsed.questions.find((item) => item.number === questionNumber);
    return {
      testId: 'mini-reading',
      questionNumber,
      type: question.type,
      prompt: question.prompt,
      correctAnswer: parsed.answerKey[questionNumber],
      userAnswer: answers[questionNumber],
    };
  });

  const notebook = engine.addToErrorNotebook([], wrongItems, now);
  assert.deepEqual(engine.dueEntries(notebook, now), []);
  const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  assert.equal(engine.dueEntries(notebook, tomorrow).length, wrongItems.length);

  const reviewed = engine.reviewError(notebook[0], true, tomorrow);
  assert.equal(reviewed.stage, 1);
  assert.equal(Date.parse(reviewed.dueAt), tomorrow.getTime() + 3 * 24 * 60 * 60 * 1000);
});

test('saved vocabulary exports to CozyInk, Quizlet, and Anki', () => {
  const entries = [
    {
      word: 'luminous',
      ipa: '/ˈluːmɪnəs/',
      meaning: 'giving off light',
      context: 'The luminous moon crossed the lake.',
      tags: ['reading', 'nature'],
    },
  ];

  const cozy = exporters.toCozyInk(entries);
  const quizlet = exporters.toQuizlet(entries);
  const anki = exporters.toAnki(entries);

  assert.equal(cozy.count, 1);
  assert.ok(cozy.text.includes('luminous'));
  assert.equal(cozy.text.trim().split('\n').length, 4);
  assert.ok(quizlet.text.includes('luminous'));
  assert.ok(quizlet.text.split('\n')[0].includes('\t'));
  assert.ok(anki.text.includes('luminous'));
  assert.ok(anki.text.startsWith('#separator:Tab'));
  assert.equal(anki.text.split('\n').find(l => l.includes('luminous')).split('\t').length, 3);
});

test('source files expose their UMD APIs as browser globals', () => {
  const sandbox = { console };
  sandbox.self = sandbox;

  const sources = [
    ['parser.js', 'BandMateParser', 'parseTest'],
    ['engine.js', 'BandMateEngine', 'gradeBlind'],
    ['exporters.js', 'BandMateExporters', 'toCozyInk'],
  ];

  for (const [file, globalName, methodName] of sources) {
    const source = fs.readFileSync(
      path.join(__dirname, '..', 'src', file),
      'utf8',
    );
    vm.runInNewContext(source, sandbox, { filename: file });
    assert.equal(typeof sandbox[globalName][methodName], 'function');
  }
});
