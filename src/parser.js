(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.BandMateParser = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var TYPES = {
    TFNG: 'true_false_not_given',
    YNNG: 'yes_no_not_given',
    MCQ: 'multiple_choice',
    GAP: 'gap_fill',
    HEADINGS: 'matching_headings',
    INFORMATION: 'matching_information',
    SHORT: 'short_answer',
    UNKNOWN: 'unknown'
  };

  function emptyResult() {
    return {
      title: null,
      passages: [],
      groups: [],
      questions: [],
      answerKey: null,
      warnings: [],
      uncertain: []
    };
  }

  function addWarning(target, code, message, questionNumber) {
    var warning = { code: code, message: message };
    if (questionNumber !== undefined && questionNumber !== null) {
      warning.questionNumber = questionNumber;
    }
    target.push(warning);
  }

  function addUncertain(target, reason, questionNumber) {
    var item = { reason: reason };
    if (questionNumber !== undefined && questionNumber !== null) {
      item.questionNumber = questionNumber;
    }
    target.push(item);
  }

  function normalizeText(value) {
    return String(value || '')
      .replace(/\u00a0/g, ' ')
      .replace(/[ \t]+/g, ' ')
      .replace(/\s+([,.;:!?])/g, '$1')
      .trim();
  }

  function normalizeTypeText(value) {
    return normalizeText(value).toLowerCase().replace(/[’]/g, "'");
  }

  function detectQuestionType(instructionText) {
    var text = normalizeTypeText(instructionText);
    if (!text) return TYPES.UNKNOWN;

    if (/which paragraph contains (?:the following )?information/.test(text) ||
        /which paragraph contains/.test(text)) {
      return TYPES.INFORMATION;
    }

    if (/correct heading for each paragraph/.test(text) ||
        (/list of headings/.test(text) && /paragraph/.test(text))) {
      return TYPES.HEADINGS;
    }

    if (/agree with the information given/.test(text) ||
        /true\s*\/\s*false\s*\/\s*not given/.test(text) ||
        /\btrue\s*,?\s*false\s*,?\s*not given\b/.test(text)) {
      return TYPES.TFNG;
    }

    if (/agree with the views of the writer/.test(text) ||
        /yes\s*\/\s*no\s*\/\s*not given/.test(text) ||
        /\byes\s*,?\s*no\s*,?\s*not given\b/.test(text)) {
      return TYPES.YNNG;
    }

    if (/choose the correct letter/.test(text) ||
        /choose the correct answer/.test(text) ||
        /choose one letter/.test(text)) {
      return TYPES.MCQ;
    }

    if (/answer the questions below/.test(text) ||
        /answer the following questions/.test(text)) {
      return TYPES.SHORT;
    }

    if (/complete the (?:sentences?|summary|notes?|table|flow[\s-]?chart)/.test(text)) {
      return TYPES.GAP;
    }

    return TYPES.UNKNOWN;
  }

  function parseWordLimit(text, type) {
    var source = normalizeTypeText(text);
    var match = source.match(/(?:no more than|no more)\s+(one|two|three|\d+)\s+words?/i);
    if (match) {
      var value = match[1].toLowerCase();
      return value === 'one' ? 1 : value === 'two' ? 2 :
        value === 'three' ? 3 : Number(value);
    }

    match = source.match(/\b(one|two|three)\s+word\s+only\b/i);
    if (match) return match[1] === 'one' ? 1 : match[1] === 'two' ? 2 : 3;

    if (/\bone word and\/or a number\b/i.test(source)) return 2;
    if (/\bone word only\b/i.test(source)) return 1;
    if (/\btwo words? and\/or a number\b/i.test(source)) return 3;
    if (/\bthree words? and\/or a number\b/i.test(source)) return 4;

    return type === TYPES.GAP || type === TYPES.SHORT ? null : null;
  }

  function parseRange(line) {
    var match = normalizeText(line).match(/^questions?\s+(\d+)\s*(?:[-–—]\s*(\d+))?\s*$/i);
    if (!match) return null;
    var first = Number(match[1]);
    var last = match[2] ? Number(match[2]) : first;
    return { first: first, last: last };
  }

  function isAnswerHeading(line) {
    return /^\s*(?:answer\s*key|answers|answer\s*sheet)\s*:?\s*$/i.test(line);
  }

  function isPassageHeader(line) {
    return /^\s*(?:(?:reading\s+)?passage)\s+\d+\s*$/i.test(line);
  }

  function isPageFooter(line) {
    return /^\s*(?:page\s+\d+|\d+)\s*$/i.test(line);
  }

  function parseQuestionLine(line) {
    var match = line.match(/^\s*(\d+)\s*(?:[.)])\s*(.*?)\s*$/);
    if (!match) return null;
    return { number: Number(match[1]), prompt: normalizeText(match[2]) };
  }

  function parseOptionLine(line) {
    var match = line.match(/^\s*([A-H])\s*(?:[.)]\s*|\s+)(.*?)\s*$/i);
    if (!match) return null;
    return { label: match[1].toUpperCase(), text: normalizeText(match[2]) };
  }

  function parseHeadingChoiceLine(line) {
    var match = line.match(/^\s*((?:[ivxlcdm]+)|[A-H])\s*[.)]?\s+(.+?)\s*$/i);
    if (!match) return null;
    return { label: match[1], text: normalizeText(match[2]) };
  }

  function parseAnswerKey(text) {
    var answers = {};
    var warnings = [];
    if (typeof text !== 'string' || !text.trim()) {
      return { answers: answers, warnings: warnings };
    }

    var lines = text.replace(/\r\n?/g, '\n').split('\n');
    var body = [];
    var inAnswers = false;

    lines.forEach(function (line) {
      if (isAnswerHeading(line)) {
        inAnswers = true;
        return;
      }
      if (inAnswers) body.push(line);
    });

    if (!inAnswers) body = lines;

    function put(number, value) {
      var key = String(number);
      var answer = normalizeText(value).replace(/^[,;]+|[,;]+$/g, '').trim();
      if (!answer) return;
      var upper = answer.toUpperCase();
      var aliases = {
        T: 'TRUE',
        TRUE: 'TRUE',
        F: 'FALSE',
        FALSE: 'FALSE',
        NG: 'NOT GIVEN',
        'NOT GIVEN': 'NOT GIVEN',
        Y: 'YES',
        YES: 'YES',
        N: 'NO',
        NO: 'NO'
      };
      answers[key] = aliases[upper] || (/^[a-h]$/i.test(answer) ? upper : answer);
    }

    body.forEach(function (line) {
      var trimmed = normalizeText(line);
      if (!trimmed || isPageFooter(trimmed)) return;

      var range = trimmed.match(/^(\d+)\s*[-–]\s*(\d+)\s*:\s*(.+)$/);
      if (range) {
        var first = Number(range[1]);
        var values = range[3].split(/[,\s]+/).filter(Boolean);
        for (var i = 0; i < values.length && first + i <= Number(range[2]); i += 1) {
          put(first + i, values[i]);
        }
        return;
      }

      var pairRegex = /(?:^|[\s,;])(\d+)\s*(?:[.)])?\s+((?:NOT\s+GIVEN)|(?:NOT\s+STATED)|[A-Za-z]+(?:[ '-][A-Za-z]+)*|\d+(?:\.\d+)?)(?=\s+\d+\s*(?:[.)])?\s+|$)/gi;
      var pairMatches = [];
      var pairMatch;
      while ((pairMatch = pairRegex.exec(trimmed)) !== null) {
        pairMatches.push({ number: Number(pairMatch[1]), value: pairMatch[2] });
      }
      if (pairMatches.length) {
        pairMatches.forEach(function (pair) { put(pair.number, pair.value); });
        return;
      }

      var colon = trimmed.match(/^(\d+)\s*:\s*(.+)$/);
      if (colon) {
        put(Number(colon[1]), colon[2]);
      }
    });

    return { answers: answers, warnings: warnings };
  }

  function looksLikeInstruction(line) {
    var text = String(line || '').toLowerCase();

    return /\b(?:choose|complete|do the following|answer the questions|which paragraph|list of headings|no more than|true\s*\/\s*false|not given|correct letter|correct heading|agree with|write your answers|for each answer|select|match|fill in|write no more than|use the information|classify|label|identify|circle|tick|mark|one word|two words|three words|a number|the correct answer)\b/.test(text);
  }

  function parseTest(text, options) {
    var result = emptyResult();
    if (typeof text !== 'string' || !text.trim()) {
      addWarning(result.warnings, 'empty_input', 'Input is empty or is not a string.');
      return result;
    }

    var source = text.replace(/\r\n?/g, '\n').replace(/\u00a0/g, ' ');
    var lines = source.split('\n');
    var answerStart = -1;
    for (var ai = 0; ai < lines.length; ai += 1) {
      if (isAnswerHeading(lines[ai])) {
        answerStart = ai;
        break;
      }
    }
    if (answerStart >= 0) {
      result.answerKey = parseAnswerKey(lines.slice(answerStart).join('\n')).answers;
      lines = lines.slice(0, answerStart);
    }

    var passage = null;
    var group = null;
    var activeQuestion = null;
    var mode = 'general';
    var instructionLines = [];
    var titleCaptured = false;
    var headingsMode = false;
    var expectedRanges = [];

    function flushQuestion() {
      if (!activeQuestion) return;
      activeQuestion.prompt = normalizeText(activeQuestion.promptParts.join(' '));
      delete activeQuestion.promptParts;
      result.questions.push(activeQuestion);
      if (!activeQuestion.prompt) {
        addWarning(result.warnings, 'empty_prompt', 'Question has no prompt.', activeQuestion.number);
        addUncertain(result.uncertain, 'Question prompt is empty.', activeQuestion.number);
      }
      if (activeQuestion.type === TYPES.MCQ && activeQuestion.options.length < 3) {
        addWarning(result.warnings, 'too_few_options', 'Multiple-choice question has fewer than three options.', activeQuestion.number);
        addUncertain(result.uncertain, 'Multiple-choice question has fewer than three options.', activeQuestion.number);
      }
      activeQuestion = null;
    }

    function flushInstruction() {
      if (!group || !instructionLines.length) return;
      group.instruction = normalizeText(instructionLines.join(' '));
      group.type = detectQuestionType(group.instruction);
      group.wordLimitText = findWordLimitText(group.instruction);
      group.wordLimit = parseWordLimit(group.instruction, group.type);
      if (group.type === TYPES.UNKNOWN) {
        addWarning(result.warnings, 'unknown_instruction', 'Could not identify the question instruction for ' + group.id + '.');
        addUncertain(result.uncertain, 'Question group instruction was not recognised.');
      }
      instructionLines = [];
    }

    function findWordLimitText(instruction) {
      var match = instruction.match(/(?:no more than\s+(?:one|two|three|\d+)\s+words?(?:\s+and\/or\s+a\s+number)?|one word only|one word and\/or a number|two words? and\/or a number|three words? and\/or a number)/i);
      return match ? normalizeText(match[0]) : null;
    }

    function makeGroup(range) {
      flushQuestion();
      flushInstruction();
      group = {
        id: 'group-' + (result.groups.length + 1),
        passageId: passage ? passage.id : null,
        type: TYPES.UNKNOWN,
        instruction: '',
        questionNumbers: [],
        wordLimit: null,
        wordLimitText: null,
        choices: []
      };
      result.groups.push(group);
      expectedRanges.push({ group: group, first: range.first, last: range.last });
      mode = 'instruction';
      instructionLines = [];
      headingsMode = false;
    }

    function attachQuestion(number, prompt) {
      flushQuestion();
      flushInstruction();
      if (!group) {
        group = {
          id: 'group-' + (result.groups.length + 1),
          passageId: passage ? passage.id : null,
          type: TYPES.UNKNOWN,
          instruction: '',
          questionNumbers: [],
          wordLimit: null,
          wordLimitText: null,
          choices: []
        };
        result.groups.push(group);
      }
      var q = {
        number: number,
        type: group.type,
        prompt: '',
        options: [],
        groupId: group.id,
        passageId: group.passageId,
        wordLimit: group.wordLimit
      };
      q.promptParts = prompt ? [prompt] : [];
      activeQuestion = q;
      group.questionNumbers.push(number);
      mode = 'questions';
    }

    for (var li = 0; li < lines.length; li += 1) {
      var raw = lines[li];
      var line = normalizeText(raw);
      if (!line || isPageFooter(line)) continue;

      if (isPassageHeader(line)) {
        flushQuestion();
        flushInstruction();
        var passageMatch = line.match(/(\d+)/);
        passage = {
          id: 'passage-' + (result.passages.length + 1),
          title: null,
          body: ''
        };
        result.passages.push(passage);
        group = null;
        mode = 'passage';
        titleCaptured = false;
        continue;
      }

      if (/^\s*(?:reading\s+)?passage\s+\d+\s*[:\-–]\s*(.+)$/i.test(raw)) {
        var titleMatch = raw.match(/^\s*(?:reading\s+)?passage\s+\d+\s*[:\-–]\s*(.+)$/i);
        flushQuestion();
        passage = {
          id: 'passage-' + (result.passages.length + 1),
          title: normalizeText(titleMatch[1]),
          body: ''
        };
        result.passages.push(passage);
        group = null;
        mode = 'passage';
        titleCaptured = true;
        continue;
      }

      var range = parseRange(line);
      if (range) {
        makeGroup(range);
        continue;
      }

      if (/^(?:questions?|reading questions?)\b/i.test(line) && !range) {
        continue;
      }

      var question = parseQuestionLine(raw);
      if (question) {
        attachQuestion(question.number, question.prompt);
        continue;
      }

      if (mode === 'instruction' && group) {
        var choice = parseHeadingChoiceLine(line);
        if (group.type === TYPES.HEADINGS && choice) {
          headingsMode = true;
          group.choices.push(choice);
        } else if (instructionLines.length || looksLikeInstruction(line)) {
          instructionLines.push(line);
        } else if (group.type === TYPES.UNKNOWN) {
          instructionLines.push(line);
        } else {
          instructionLines.push(line);
        }
        if (instructionLines.length) {
          group.instruction = normalizeText(instructionLines.join(' '));
          group.type = detectQuestionType(group.instruction);
          group.wordLimit = parseWordLimit(group.instruction, group.type);
          group.wordLimitText = findWordLimitText(group.instruction);
        }
        continue;
      }

      if (activeQuestion) {
        var option = parseOptionLine(raw);
        if (option && activeQuestion.type === TYPES.MCQ) {
          activeQuestion.options.push(option);
          mode = 'options';
          continue;
        }
        if (mode === 'options' && activeQuestion.type === TYPES.MCQ && activeQuestion.options.length > 0) {
          activeQuestion.options[activeQuestion.options.length - 1].text += ' ' + line;
          continue;
        }
        activeQuestion.promptParts.push(line);
        continue;
      }

      if (mode === 'passage' && passage) {
        if (!passage.title && !titleCaptured && !passage.body && !/^(?:[A-Z][A-Z\s]{4,}|instructions?)$/.test(line) && !(/[.!?]$/.test(line) && line.trim().split(/\s+/).length > 8)) {
          passage.title = line;
          titleCaptured = true;
          continue;
        }
        if (/^[A-Z]$/.test(line)) {
          passage.body += (passage.body ? '\n' : '') + line;
        } else {
          passage.body += (passage.body ? ' ' : '') + line;
        }
        continue;
      }

      if (!result.title && /^(?:ielts|reading|listening)\b/i.test(line) && !isPassageHeader(line)) {
        result.title = line;
      }
    }

    flushQuestion();
    flushInstruction();

    result.groups.forEach(function (currentGroup) {
      currentGroup.questionNumbers.sort(function (a, b) { return a - b; });
    });

    var seen = {};
    result.questions.forEach(function (q, index) {
      if (seen[q.number]) {
        addWarning(result.warnings, 'duplicate_question', 'Question number is duplicated.', q.number);
        addUncertain(result.uncertain, 'Question number is duplicated.', q.number);
      }
      seen[q.number] = true;
      if (index > 0 && q.number !== result.questions[index - 1].number + 1) {
        addWarning(result.warnings, 'question_sequence', 'Question numbers are not contiguous in the parsed order.', q.number);
        addUncertain(result.uncertain, 'Question number is out of sequence.', q.number);
      }
      if (q.type === TYPES.UNKNOWN) {
        addUncertain(result.uncertain, 'Question type is unknown.', q.number);
      }
    });

    expectedRanges.forEach(function (entry) {
      var actual = entry.group.questionNumbers.slice().sort(function (a, b) { return a - b; });
      if (actual.length !== entry.last - entry.first + 1 ||
          (actual.length && (actual[0] !== entry.first || actual[actual.length - 1] !== entry.last))) {
        addWarning(result.warnings, 'group_range_mismatch', 'Question group range does not match questions found.');
        addUncertain(result.uncertain, 'Question group range does not match questions found.');
      }
    });

    return result;
  }

  function countWords(value) {
    var matches = String(value || '').trim().match(/\S+/g);
    return matches ? matches.length : 0;
  }

  function validateTest(test, options) {
    options = options || {};
    var issues = [];
    var missingQuestions = [];
    var missingAnswers = [];
    var duplicateQuestions = [];
    if (!test || typeof test !== 'object') {
      addWarning(issues, 'invalid_test', 'Test must be an object.');
      return {
        ok: false,
        issues: issues,
        missingQuestions: missingQuestions,
        missingAnswers: missingAnswers,
        duplicateQuestions: duplicateQuestions
      };
    }

    var questions = Array.isArray(test.questions) ? test.questions : [];
    var byNumber = {};
    var maxNumber = 0;
    questions.forEach(function (question) {
      if (!question || typeof question.number !== 'number') return;
      var number = question.number;
      if (byNumber[number]) {
        if (duplicateQuestions.indexOf(number) === -1) duplicateQuestions.push(number);
        addWarning(issues, 'duplicate_question', 'Duplicate question number.', number);
      } else {
        byNumber[number] = question;
      }
      if (number > maxNumber) maxNumber = number;
    });

    var expected = options.expectedCount;
    if (expected === undefined || expected === null) {
      expected = options.requireForty ? 40 : maxNumber;
    }
    expected = Number(expected);
    for (var n = 1; n <= expected; n += 1) {
      if (!byNumber[n]) missingQuestions.push(n);
    }
    if (missingQuestions.length) {
      addWarning(issues, 'missing_questions', 'Question numbers are missing from the expected sequence.');
    }

    if (!test.answerKey) {
      addWarning(issues, 'missing_answer_key', 'Test has no answer key.');
    } else {
      for (var ai = 1; ai <= expected; ai += 1) {
        if (!Object.prototype.hasOwnProperty.call(test.answerKey, String(ai))) {
          missingAnswers.push(ai);
        }
      }
      if (missingAnswers.length) {
        addWarning(issues, 'missing_answers', 'Answers are missing for one or more questions.');
      }
    }

    questions.forEach(function (question) {
      if (!question || typeof question.number !== 'number') return;
      if (question.type === TYPES.MCQ && (!Array.isArray(question.options) || question.options.length < 3)) {
        addWarning(issues, 'too_few_options', 'Multiple-choice question has fewer than three options.', question.number);
      }
      if (question.type === TYPES.HEADINGS) {
        var parent = (Array.isArray(test.groups) ? test.groups : []).find(function (item) {
          return item.id === question.groupId;
        });
        if (!parent || !Array.isArray(parent.choices) || !parent.choices.length) {
          addWarning(issues, 'missing_heading_choices', 'Matching-headings group has no heading choices.', question.number);
        }
      }
      if ((question.type === TYPES.GAP || question.type === TYPES.SHORT) &&
          question.wordLimit !== null && question.wordLimit !== undefined &&
          test.answerKey && Object.prototype.hasOwnProperty.call(test.answerKey, String(question.number))) {
        var count = countWords(test.answerKey[String(question.number)]);
        if (count > question.wordLimit) {
          addWarning(issues, 'word_limit_exceeded', 'Answer exceeds the word limit.', question.number);
        }
      }
    });

    return {
      ok: issues.length === 0,
      issues: issues,
      missingQuestions: missingQuestions,
      missingAnswers: missingAnswers,
      duplicateQuestions: duplicateQuestions
    };
  }

  return {
    parseTest: parseTest,
    parseAnswerKey: parseAnswerKey,
    validateTest: validateTest,
    detectQuestionType: detectQuestionType
  };
});
