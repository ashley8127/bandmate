'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const parser = require('../src/parser.js');

test('detectQuestionType recognizes supported instruction types', () => {
  assert.equal(
    parser.detectQuestionType('Do the following statements agree with the views of the writer? YES / NO / NOT GIVEN'),
    'yes_no_not_given'
  );
  assert.equal(
    parser.detectQuestionType('Which paragraph contains the following information?'),
    'matching_information'
  );
  assert.equal(
    parser.detectQuestionType('Answer the questions below. Choose NO MORE THAN THREE WORDS from the passage for each answer.'),
    'short_answer'
  );

  assert.equal(parser.detectQuestionType('Do the following statements agree with the information in the passage? TRUE / FALSE / NOT GIVEN'), 'true_false_not_given');
  assert.equal(parser.detectQuestionType('Choose the correct letter, A, B, C or D.'), 'multiple_choice');
  assert.equal(parser.detectQuestionType('Complete the sentences below. NO MORE THAN TWO WORDS'), 'gap_fill');
  assert.equal(parser.detectQuestionType('Choose the correct heading for each paragraph from the list of headings.'), 'matching_headings');
  assert.equal(parser.detectQuestionType('The writer discusses several topics. Select the relevant items.'), 'unknown');
});

test('parses a YES/NO/NOT GIVEN group and its answer key', () => {
  const text = `The Solar Garden

Questions 1–3
Do the following statements agree with the views of the writer?
Write YES, NO or NOT GIVEN.

1. The garden opened in 2020.
2. Local schools helped design it.
3. Visitors can buy plants there.

Answers
1. YES
2. NO
3. NOT GIVEN`;

  const parsed = parser.parseTest(text);

  assert.equal(parsed.groups.length, 1);
  assert.equal(parsed.groups[0].type, 'yes_no_not_given');
  assert.deepEqual(parsed.groups[0].questionNumbers, [1, 2, 3]);
  assert.equal(parsed.questions.length, 3);
  assert.deepEqual(parsed.questions.map((question) => question.type), [
    'yes_no_not_given',
    'yes_no_not_given',
    'yes_no_not_given'
  ]);
  assert.equal(parsed.answerKey['1'], 'YES');
  assert.equal(parsed.answerKey['2'], 'NO');
  assert.equal(parsed.answerKey['3'], 'NOT GIVEN');
});

test('extracts clear word limits from instructions', () => {
  const oneWord = parser.parseTest(`Questions 1–2
Complete the notes below. Write ONE WORD ONLY for each answer.
1. The project began in ____.
2. Its first location was ____.`);

  assert.equal(oneWord.groups[0].wordLimit, 1);

  const twoWords = parser.parseTest(`Questions 1–2
Complete the sentences below. NO MORE THAN TWO WORDS.
1. The team planted ____.
2. The event took place in ____.`);

  assert.equal(twoWords.groups[0].wordLimit, 2);
});

test('validateTest reports the missing questions when forty are required', () => {
  const questions = Array.from({ length: 3 }, (_, index) => ({
    number: index + 1,
    type: 'short_answer',
    prompt: `Question ${index + 1}`,
    options: [],
    groupId: 'g1',
    passageId: 'p1',
    wordLimit: 3
  }));

  const result = parser.validateTest({
    title: 'Short Sample',
    passages: [{ id: 'p1', title: 'Passage', body: 'An invented passage.' }],
    groups: [{
      id: 'g1',
      passageId: 'p1',
      type: 'short_answer',
      instruction: 'Answer the questions below.',
      questionNumbers: [1, 2, 3],
      wordLimit: 3,
      wordLimitText: 'NO MORE THAN THREE WORDS',
      choices: []
    }],
    questions,
    answerKey: null,
    warnings: [],
    uncertain: []
  }, { requireForty: true });

  assert.equal(result.ok, false);
  assert.equal(result.missingQuestions.length, 37);
  assert.ok(result.missingQuestions.includes(40));
});

test('unknown instructions are surfaced as uncertain or as a warning', () => {
  const parsed = parser.parseTest(`Questions 1–2
Consider the following peculiar statements and mark each one with a suitable response.
1. A red kite was seen.
2. The clock stopped.`);

  assert.equal(parsed.groups[0].type, 'unknown');
  assert.ok(
    parsed.warnings.some((warning) => warning.code === 'unknown_instruction') ||
    parsed.uncertain.length > 0
  );
});

test('parses dotted answer-key lines and T/F/NG abbreviations', () => {
  const parsed = parser.parseAnswerKey(`Answers
1. TRUE
2. B
3. solar panel
4. T
5. F
6. NG`);

  assert.equal(parsed.answers['1'], 'TRUE');
  assert.equal(parsed.answers['2'], 'B');
  assert.equal(parsed.answers['3'], 'solar panel');
  assert.equal(parsed.answers['4'], 'TRUE');
  assert.equal(parsed.answers['5'], 'FALSE');
  assert.equal(parsed.answers['6'], 'NOT GIVEN');
});

test('joins a wrapped continuation into the preceding MCQ option', () => {
  const parsed = parser.parseTest(`Questions 1–1
Choose the correct letter, A, B, C or D.

1. Why did the team build the greenhouse?
A. To grow vegetables for the market
B. To teach children about plants
C. To store tools during winter
D. To test a new roof design
   before the rainy season`);

  const question = parsed.questions.find((item) => item.number === 1);
  assert.ok(question);
  const optionD = question.options.find((option) => option.label === 'D');
  assert.ok(optionD);
  assert.match(optionD.text, /test a new roof design/);
  assert.match(optionD.text, /before the rainy season/);
});
