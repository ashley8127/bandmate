'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const parser = require('../src/parser.js');

const MINI_TEST = `
IELTS Reading Practice
READING PASSAGE 1
The Quiet Work of City Bees
In a small invented city, rooftop gardens provide a steady source of flowers for bees.
A
Researchers at the local library recorded visits during warm afternoons.
The notes describe how gardens connect green spaces across several blocks.

Questions 1-3
Do the following statements agree with the information given in Reading Passage 1?
Write TRUE, FALSE or NOT GIVEN.

1. Rooftop gardens offer flowers to bees.
2. The records were made at the city museum.
3. Gardens link green spaces across blocks.

Questions 4-5
Choose the correct letter, A, B, C or D.

4. Where did researchers record bee visits?
A. In a library
B. In a school
C. In a station
D. In a market

5. When were visits recorded?
A. On warm afternoons
B. During winter nights
C. At sunrise
D. In heavy rain

Questions 6-7
Complete the sentences below. Choose NO MORE THAN TWO WORDS from the passage for each answer.

6. The gardens provide a source of ________.
7. Researchers recorded bee ________.

Questions 8-9
Choose the correct heading for each paragraph from the list of headings below.
List of Headings
i. Linking green places
ii. A city library study
iii. Winter food supplies
iv. Measuring garden size

8. Paragraph A
9. Paragraph B

Answers
1 TRUE  2 FALSE  3 NOT GIVEN
4 A 5 A
6 flowers 7 visits
8 i 9 ii
`;

test('parses a complete invented reading test and answer key', () => {
  const parsed = parser.parseTest(MINI_TEST);

  assert.equal(parsed.title, 'IELTS Reading Practice');
  assert.equal(parsed.passages.length, 1);
  assert.equal(parsed.passages[0].title, 'The Quiet Work of City Bees');
  assert.match(parsed.passages[0].body, /rooftop gardens provide a steady source of flowers/);
  assert.doesNotMatch(parsed.passages[0].body, /flowers 7 visits/);
  assert.deepEqual(parsed.groups.map(group => group.type), [
    'true_false_not_given',
    'multiple_choice',
    'gap_fill',
    'matching_headings'
  ]);
  assert.deepEqual(parsed.questions.map(question => question.number), [1, 2, 3, 4, 5, 6, 7, 8, 9]);
  assert.deepEqual(parsed.questions[3].options.map(option => option.label), ['A', 'B', 'C', 'D']);
  assert.equal(parsed.questions[5].wordLimit, 2);
  assert.deepEqual(parsed.groups[3].choices.map(choice => choice.label), ['i', 'ii', 'iii', 'iv']);
  assert.equal(parsed.answerKey['1'], 'TRUE');
  assert.equal(parsed.answerKey['2'], 'FALSE');
  assert.equal(parsed.answerKey['3'], 'NOT GIVEN');
  assert.equal(parsed.answerKey['8'], 'i');
});

test('parseAnswerKey handles compact pairs and normalises abbreviations', () => {
  const result = parser.parseAnswerKey(`
Answers
1. T
2 F
3. NG
4 Y
5 N
6. B
7. photosynthesis
8 TRUE  9 FALSE
10 NOT GIVEN
`);

  assert.equal(result.answers['1'], 'TRUE');
  assert.equal(result.answers['2'], 'FALSE');
  assert.equal(result.answers['3'], 'NOT GIVEN');
  assert.equal(result.answers['4'], 'YES');
  assert.equal(result.answers['5'], 'NO');
  assert.equal(result.answers['6'], 'B');
  assert.equal(result.answers['7'], 'photosynthesis');
  assert.equal(result.answers['8'], 'TRUE');
  assert.equal(result.answers['9'], 'FALSE');
  assert.equal(result.answers['10'], 'NOT GIVEN');
});

test('validateTest reports missing answers, gaps, options and long gap answers', () => {
  const complete = parser.parseTest(MINI_TEST);
  assert.equal(parser.validateTest(complete).ok, true);

  const missingAnswer = JSON.parse(JSON.stringify(complete));
  delete missingAnswer.answerKey['4'];
  const missingResult = parser.validateTest(missingAnswer);
  assert.deepEqual(missingResult.missingAnswers, [4]);

  const missingQuestion = JSON.parse(JSON.stringify(complete));
  missingQuestion.questions = missingQuestion.questions.filter(question => question.number !== 3);
  const missingQuestionResult = parser.validateTest(missingQuestion);
  assert.ok(missingQuestionResult.missingQuestions.includes(3));

  const fewOptions = JSON.parse(JSON.stringify(complete));
  fewOptions.questions[3].options = [{ label: 'A', text: 'Only one' }, { label: 'B', text: 'Only two' }];
  assert.ok(parser.validateTest(fewOptions).issues.some(issue => issue.code === 'too_few_options'));

  const longAnswer = JSON.parse(JSON.stringify(complete));
  longAnswer.answerKey['6'] = 'bright rooftop flowers';
  assert.ok(parser.validateTest(longAnswer).issues.some(issue => issue.code === 'word_limit_exceeded'));
});

test('handles en dash ranges, wrapped prompts, blank lines and page footers', () => {
  const parsed = parser.parseTest(`
READING PASSAGE 1
Small Bridges
A bridge can connect two river paths in a quiet town.
Page 2

Questions 1–2
Answer the questions below. Choose NO MORE THAN THREE WORDS from the passage for each answer.

1. What can a bridge connect
in a quiet town?
2) Name the kind of town described.

Answers
1 river paths
2 quiet town
`);

  assert.equal(parsed.groups[0].type, 'short_answer');
  assert.deepEqual(parsed.groups[0].questionNumbers, [1, 2]);
  assert.match(parsed.questions[0].prompt, /in a quiet town/);
  assert.doesNotMatch(parsed.passages[0].body, /Page 2/);
  assert.equal(parsed.questions[0].wordLimit, 3);
});

test('garbage and empty input return a structure without throwing', () => {
  assert.doesNotThrow(() => parser.parseTest(''));
  assert.doesNotThrow(() => parser.parseTest(null));
  assert.doesNotThrow(() => parser.parseTest('nothing recognizable'));
  const empty = parser.parseTest('');
  assert.deepEqual(empty.questions, []);
  assert.ok(empty.warnings.length > 0);
});
