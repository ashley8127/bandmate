(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.BandMateEngine = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var REVIEW_INTERVALS_DAYS = [1, 3, 7];
  var DAY_MS = 24 * 60 * 60 * 1000;

  function normalizeAnswer(value, type) {
    if (value === null || value === undefined) return '';

    var result = String(value).trim().toLowerCase();
    if (!result) return '';

    result = result.replace(/\s+/g, ' ');
    result = result.replace(/^["'“”‘’]+|["'“”‘’]+$/g, '').trim();
    result = result.replace(/[.!?,;:]+$/g, '').trim();

    if (type === 'true_false_not_given') {
      if (result === 't' || result === 'true') return 'true';
      if (result === 'f' || result === 'false') return 'false';
      if (result === 'ng' || result === 'not given' || result === 'notgiven') {
        return 'not given';
      }
    }

    if (type === 'yes_no_not_given') {
      if (result === 'y' || result === 'yes') return 'yes';
      if (result === 'n' || result === 'no') return 'no';
      if (result === 'ng' || result === 'not given' || result === 'notgiven') {
        return 'not given';
      }
    }

    if (type === 'multiple_choice' && /^[a-z]$/.test(result)) {
      return result;
    }

    return result;
  }

  function splitAlternatives(value) {
    var source = value === null || value === undefined ? '' : String(value);
    var parts = source.split(/\s+\/\s+|;/);
    var expanded = [];

    parts.forEach(function (part) {
      var trimmed = part.trim();
      if (trimmed.indexOf('/') === -1) {
        expanded.push(trimmed);
        return;
      }

      // A slash without surrounding spaces is an alternative only when both
      // sides contain non-empty text.
      var slashParts = trimmed.split('/');
      if (slashParts.length > 1 && slashParts.every(function (piece) {
        return piece.trim().length > 0;
      })) {
        Array.prototype.push.apply(expanded, slashParts);
      } else {
        expanded.push(trimmed);
      }
    });

    return expanded;
  }

  function answerForms(value, type) {
    var normalized = normalizeAnswer(value, type);
    if (!normalized) return [];
    var forms = [normalized];
    var spaced = normalized.replace(/-/g, ' ');
    if (spaced !== normalized) forms.push(spaced);
    return forms;
  }

  function optionList(question) {
    if (!question) return [];
    var options = question.options || question.choices || [];
    return Array.isArray(options) ? options : [];
  }

  function optionLabel(option, index) {
    if (typeof option === 'string') return String.fromCharCode(97 + index);
    return String(option && (option.label || option.key || option.id) || String.fromCharCode(97 + index));
  }

  function optionText(option) {
    if (typeof option === 'string') return option;
    return option && (option.text || option.heading || option.title || '') || '';
  }

  function resolveOption(question, value) {
    var normalized = normalizeAnswer(value, 'multiple_choice');
    var options = optionList(question);

    for (var i = 0; i < options.length; i += 1) {
      var label = normalizeAnswer(optionLabel(options[i], i), 'multiple_choice');
      var text = normalizeAnswer(optionText(options[i]), 'multiple_choice');
      if (normalized === label || (text && basicMatch(normalized, text))) {
        return label;
      }
    }

    if (/^[a-z]$/.test(normalized)) return normalized;
    return null;
  }

  function romanValue(value) {
    var roman = String(value).toLowerCase();
    if (!/^(?:i|v|x|l|c|d|m)+$/.test(roman)) return null;
    var values = { i: 1, v: 5, x: 10, l: 50, c: 100, d: 500, m: 1000 };
    var total = 0;
    for (var i = 0; i < roman.length; i += 1) {
      var current = values[roman[i]];
      var next = values[roman[i + 1]] || 0;
      total += current < next ? -current : current;
    }
    return total;
  }

  var NUMBER_WORDS = [
    'zero', 'one', 'two', 'three', 'four', 'five', 'six',
    'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve',
    'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen',
    'eighteen', 'nineteen', 'twenty'
  ];

  function numberEquivalent(value) {
    if (/^(?:0|[1-9]|1\d|20)$/.test(value)) return Number(value);
    var index = NUMBER_WORDS.indexOf(value);
    return index === -1 ? null : index;
  }

  function basicMatch(left, right) {
    var leftForms = answerForms(left);
    var rightForms = answerForms(right);
    for (var i = 0; i < leftForms.length; i += 1) {
      for (var j = 0; j < rightForms.length; j += 1) {
        if (leftForms[i] === rightForms[j]) return true;
        var leftNumber = numberEquivalent(leftForms[i]);
        var rightNumber = numberEquivalent(rightForms[j]);
        if (leftNumber !== null && rightNumber !== null && leftNumber === rightNumber) {
          return true;
        }
      }
    }
    return false;
  }

  function isCorrect(question, userAnswer, correctAnswer) {
    question = question || {};
    var type = question.type || 'unknown';
    if (!normalizeAnswer(userAnswer, type)) return false;

    var alternatives = splitAlternatives(correctAnswer);
    if (!alternatives.length) return false;

    if (type === 'multiple_choice') {
      var userOption = resolveOption(question, userAnswer);
      return alternatives.some(function (alternative) {
        var correctOption = resolveOption(question, alternative);
        if (userOption && correctOption) return userOption === correctOption;
        return basicMatch(userAnswer, alternative);
      });
    }

    if (type === 'matching_headings') {
      var userRoman = romanValue(normalizeAnswer(userAnswer, type));
      return alternatives.some(function (alternative) {
        var correctRoman = romanValue(normalizeAnswer(alternative, type));
        if (userRoman !== null && correctRoman !== null) return userRoman === correctRoman;

        var userOption = resolveOption(question, userAnswer);
        var correctOption = resolveOption(question, alternative);
        if (userOption && correctOption) return userOption === correctOption;

        return basicMatch(userAnswer, alternative);
      });
    }

    return alternatives.some(function (alternative) {
      return basicMatch(
        normalizeAnswer(userAnswer, type),
        normalizeAnswer(alternative, type)
      );
    });
  }

  function questionNumber(question) {
    return question && question.number;
  }

  function numberSort(a, b) {
    var an = Number(a);
    var bn = Number(b);
    if (Number.isFinite(an) && Number.isFinite(bn)) return an - bn;
    return String(a).localeCompare(String(b));
  }

  function gradeQuestions(input, selectedNumbers) {
    input = input || {};
    var questions = Array.isArray(input.questions) ? input.questions : [];
    var key = input.answerKey || {};
    var answers = input.answers || {};
    var selected = selectedNumbers === null ? null : Object.create(null);

    if (selected) {
      selectedNumbers.forEach(function (number) {
        selected[String(number)] = true;
      });
    }

    var result = {
      score: 0,
      total: 0,
      percent: 0,
      wrong: [],
      correct: [],
      unanswered: [],
      byType: {}
    };

    questions.forEach(function (question) {
      var number = questionNumber(question);
      var numberKey = String(number);
      if (selected && !selected[numberKey]) return;

      var type = question.type || 'unknown';
      var correct = isCorrect(question, answers[numberKey], key[numberKey]);
      var hasAnswer = !!normalizeAnswer(answers[numberKey], type);

      result.total += 1;
      if (!result.byType[type]) {
        result.byType[type] = { total: 0, correct: 0, wrong: 0 };
      }
      result.byType[type].total += 1;

      if (correct) {
        result.score += 1;
        result.correct.push(number);
        result.byType[type].correct += 1;
      } else {
        result.wrong.push(number);
        result.byType[type].wrong += 1;
        if (!hasAnswer) result.unanswered.push(number);
      }
    });

    result.percent = result.total ? (result.score / result.total) * 100 : 0;
    return result;
  }

  function gradeBlind(input) {
    return gradeQuestions(input, null);
  }

  function gradeRetry(input) {
    input = input || {};
    return gradeQuestions(input, Array.isArray(input.retryNumbers) ? input.retryNumbers : []);
  }

  function revealAnswers(input) {
    input = input || {};
    var questions = Array.isArray(input.questions) ? input.questions.slice() : [];
    var key = input.answerKey || {};
    var answers = input.answers || {};

    questions.sort(function (a, b) {
      return numberSort(questionNumber(a), questionNumber(b));
    });

    return questions.map(function (question) {
      var number = questionNumber(question);
      var numberKey = String(number);
      return {
        number: number,
        type: question.type || 'unknown',
        userAnswer: answers[numberKey] === undefined ? '' : answers[numberKey],
        correctAnswer: key[numberKey] === undefined ? '' : key[numberKey],
        isCorrect: isCorrect(question, answers[numberKey], key[numberKey])
      };
    });
  }

  function createTracker(options) {
    options = options || {};
    var now = typeof options.now === 'function' ? options.now : Date.now;
    var answers = Object.create(null);
    var confidence = Object.create(null);
    var timeMs = Object.create(null);
    var changes = [];
    var review = Object.create(null);
    var focused = null;
    var focusedAt = null;

    function bankFocusedTime(at) {
      if (focused === null) return;
      var key = String(focused);
      timeMs[key] = (timeMs[key] || 0) + Math.max(0, at - focusedAt);
      focusedAt = at;
    }

    function focus(number) {
      var at = now();
      if (focused !== null) bankFocusedTime(at);
      focused = number;
      focusedAt = at;
    }

    function blur() {
      if (focused === null) return;
      bankFocusedTime(now());
      focused = null;
      focusedAt = null;
    }

    function recordAnswer(number, value, opts) {
      opts = opts || {};
      var key = String(number);
      var previous = answers[key] === undefined ? '' : answers[key];
      var next = value === null || value === undefined ? '' : String(value);
      if (normalizeAnswer(previous) !== normalizeAnswer(next)) {
        changes.push({ number: number, from: previous, to: next, at: now() });
        answers[key] = next;
      }

      if (opts.confidence !== undefined) {
        setConfidence(number, opts.confidence);
      }
    }

    function setConfidence(number, value) {
      var key = String(number);
      if (value === 'sure' || value === 'guess') confidence[key] = value;
      else delete confidence[key];
    }

    function toggleReview(number) {
      var key = String(number);
      if (review[key]) delete review[key];
      else review[key] = true;
      return !!review[key];
    }

    function isReview(number) {
      return !!review[String(number)];
    }

    function snapshot() {
      var at = now();
      var snapshotTimes = Object.assign({}, timeMs);
      if (focused !== null) {
        var key = String(focused);
        snapshotTimes[key] = (snapshotTimes[key] || 0) + Math.max(0, at - focusedAt);
      }

      var reviewNumbers = Object.keys(review).map(function (key) {
        return /^\d+$/.test(key) ? Number(key) : key;
      }).sort(numberSort);

      var totalTimeMs = Object.keys(snapshotTimes).reduce(function (sum, key) {
        return sum + snapshotTimes[key];
      }, 0);

      return {
        answers: Object.assign({}, answers),
        confidence: Object.assign({}, confidence),
        timeMs: snapshotTimes,
        changes: changes.map(function (change) {
          return Object.assign({}, change);
        }),
        review: reviewNumbers,
        totalTimeMs: totalTimeMs
      };
    }

    return {
      focus: focus,
      blur: blur,
      recordAnswer: recordAnswer,
      setConfidence: setConfidence,
      toggleReview: toggleReview,
      isReview: isReview,
      snapshot: snapshot
    };
  }

  function summarizeAttempt(input) {
    input = input || {};
    var questions = Array.isArray(input.questions) ? input.questions : [];
    var key = input.answerKey || {};
    var answers = input.answers || {};
    var times = input.timeMs || {};
    var changes = Array.isArray(input.changes) ? input.changes : [];
    var confidenceInput = input.confidence || {};

    var changesByNumber = Object.create(null);
    changes.forEach(function (change) {
      var numberKey = String(change.number);
      if (!changesByNumber[numberKey]) changesByNumber[numberKey] = [];
      changesByNumber[numberKey].push(change);
    });

    var result = {
      score: 0,
      total: questions.length,
      perQuestion: [],
      changedCorrectToWrong: [],
      changedWrongToCorrect: [],
      byType: {},
      confidence: {
        sure: { total: 0, correct: 0 },
        guess: { total: 0, correct: 0 },
        unmarked: { total: 0, correct: 0 }
      },
      totalTimeMs: 0,
      avgTimeMs: 0
    };

    questions.forEach(function (question) {
      var number = questionNumber(question);
      var numberKey = String(number);
      var type = question.type || 'unknown';
      var finalAnswer = answers[numberKey];
      var isFinalCorrect = isCorrect(question, finalAnswer, key[numberKey]);
      var time = Number(times[numberKey]) || 0;
      var certainty = confidenceInput[numberKey];
      var history = changesByNumber[numberKey] || [];
      var firstAnswer = history.length ? history[0].from : finalAnswer;
      var firstCorrect = isCorrect(question, firstAnswer, key[numberKey]);
      var changedCorrectToWrong = history.length > 0 && firstCorrect && !isFinalCorrect;
      var changedWrongToCorrect = history.length > 0 && !firstCorrect && isFinalCorrect;

      if (isFinalCorrect) result.score += 1;
      if (changedCorrectToWrong) result.changedCorrectToWrong.push(number);
      if (changedWrongToCorrect) result.changedWrongToCorrect.push(number);

      result.perQuestion.push({
        number: number,
        type: type,
        isCorrect: isFinalCorrect,
        timeMs: time,
        confidence: certainty === 'sure' || certainty === 'guess' ? certainty : null,
        changeCount: history.length,
        changedCorrectToWrong: changedCorrectToWrong,
        changedWrongToCorrect: changedWrongToCorrect
      });

      if (!result.byType[type]) {
        result.byType[type] = { total: 0, correct: 0, accuracy: 0, avgTimeMs: 0 };
      }
      var bucket = result.byType[type];
      bucket.total += 1;
      if (isFinalCorrect) bucket.correct += 1;
      bucket.avgTimeMs += time;

      var confidenceBucket = certainty === 'sure'
        ? result.confidence.sure
        : certainty === 'guess'
          ? result.confidence.guess
          : result.confidence.unmarked;
      confidenceBucket.total += 1;
      if (isFinalCorrect) confidenceBucket.correct += 1;

      result.totalTimeMs += time;
    });

    Object.keys(result.byType).forEach(function (type) {
      var bucket = result.byType[type];
      bucket.accuracy = bucket.total ? bucket.correct / bucket.total : 0;
      bucket.avgTimeMs = bucket.total ? bucket.avgTimeMs / bucket.total : 0;
    });

    result.avgTimeMs = result.total ? result.totalTimeMs / result.total : 0;
    return result;
  }

  function toTimestamp(value) {
    if (value instanceof Date) return value.getTime();
    if (typeof value === 'number') return value;
    if (typeof value === 'string') return Date.parse(value);
    return Date.now();
  }

  function isoAt(value) {
    var timestamp = toTimestamp(value);
    if (!Number.isFinite(timestamp)) timestamp = Date.now();
    return new Date(timestamp).toISOString();
  }

  function addToErrorNotebook(notebook, items, now) {
    var entries = Array.isArray(notebook) ? notebook : [];
    var incoming = Array.isArray(items) ? items : [];
    var at = toTimestamp(now === undefined ? Date.now() : now);
    if (!Number.isFinite(at)) at = Date.now();
    var nowIso = new Date(at).toISOString();
    var dueIso = new Date(at + REVIEW_INTERVALS_DAYS[0] * DAY_MS).toISOString();
    var result = entries.map(function (entry) {
      return Object.assign({}, entry, {
        history: Array.isArray(entry.history)
          ? entry.history.map(function (record) { return Object.assign({}, record); })
          : []
      });
    });

    incoming.forEach(function (item) {
      item = item || {};
      var testId = item.testId;
      var questionNo = item.questionNumber;
      var existingIndex = result.findIndex(function (entry) {
        return !entry.graduated &&
          String(entry.testId) === String(testId) &&
          String(entry.questionNumber) === String(questionNo);
      });

      var historyRecord = { at: nowIso, correct: false };
      if (item.userAnswer !== undefined) historyRecord.userAnswer = item.userAnswer;

      if (existingIndex !== -1) {
        var existing = result[existingIndex];
        result[existingIndex] = Object.assign({}, existing, {
          stage: 0,
          dueAt: dueIso,
          history: existing.history.concat([historyRecord])
        });
        return;
      }

      result.push({
        id: String(testId === undefined ? 'test' : testId) + ':' + String(questionNo),
        testId: testId,
        questionNumber: questionNo,
        type: item.type,
        prompt: item.prompt,
        correctAnswer: item.correctAnswer,
        stage: 0,
        dueAt: dueIso,
        addedAt: nowIso,
        lastReviewedAt: null,
        history: [historyRecord],
        graduated: false
      });
    });

    return result;
  }

  function reviewError(entry, correct, now, userAnswer) {
    entry = entry || {};
    var at = toTimestamp(now === undefined ? Date.now() : now);
    if (!Number.isFinite(at)) at = Date.now();
    var atIso = new Date(at).toISOString();
    var stage = Number(entry.stage) || 0;
    var graduated = false;
    var dueAt;

    if (correct) {
      if (stage >= 2) {
        stage = 2;
        graduated = true;
        dueAt = null;
      } else {
        stage += 1;
        dueAt = new Date(at + REVIEW_INTERVALS_DAYS[stage] * DAY_MS).toISOString();
      }
    } else {
      stage = 0;
      dueAt = new Date(at + REVIEW_INTERVALS_DAYS[0] * DAY_MS).toISOString();
    }

    var record = { at: atIso, correct: !!correct };
    if (userAnswer !== undefined) record.userAnswer = userAnswer;

    var history = Array.isArray(entry.history) ? entry.history : [];
    return Object.assign({}, entry, {
      stage: stage,
      dueAt: dueAt,
      lastReviewedAt: atIso,
      history: history.concat([record]),
      graduated: graduated
    });
  }

  function dueEntries(notebook, now) {
    var at = toTimestamp(now === undefined ? Date.now() : now);
    if (!Number.isFinite(at)) return [];
    return (Array.isArray(notebook) ? notebook : [])
      .filter(function (entry) {
        return !entry.graduated && entry.dueAt && Date.parse(entry.dueAt) <= at;
      })
      .slice()
      .sort(function (a, b) {
        return Date.parse(a.dueAt) - Date.parse(b.dueAt);
      });
  }

  var LISTENING_BANDS = [
    [39, 9], [37, 8.5], [35, 8], [32, 7.5], [30, 7],
    [26, 6.5], [23, 6], [18, 5.5], [16, 5], [13, 4.5],
    [10, 4], [8, 3.5], [6, 3], [4, 2.5], [2, 2], [1, 1]
  ];

  var READING_BANDS = [
    [39, 9], [37, 8.5], [35, 8], [33, 7.5], [30, 7],
    [27, 6.5], [23, 6], [19, 5.5], [15, 5], [13, 4.5],
    [10, 4], [8, 3.5], [6, 3], [4, 2.5], [2, 2], [1, 1]
  ];

  function rawScoreToBand(score, total, skill) {
    if (typeof score !== 'number' || !Number.isFinite(score) ||
        typeof total !== 'number' || !Number.isFinite(total) ||
        total <= 0 || score < 0 || score > total) {
      return null;
    }

    var bands;
    if (skill === 'listening') bands = LISTENING_BANDS;
    else if (skill === 'reading') bands = READING_BANDS;
    else return null;

    var scaled = Math.round((score / total) * 40);
    if (scaled >= 40) return 9;
    if (scaled <= 0) return 0;
    for (var i = 0; i < bands.length; i += 1) {
      if (scaled >= bands[i][0]) return bands[i][1];
    }
    return 0;
  }

  return {
    normalizeAnswer: normalizeAnswer,
    isCorrect: isCorrect,
    gradeBlind: gradeBlind,
    gradeRetry: gradeRetry,
    revealAnswers: revealAnswers,
    createTracker: createTracker,
    summarizeAttempt: summarizeAttempt,
    REVIEW_INTERVALS_DAYS: REVIEW_INTERVALS_DAYS.slice(),
    addToErrorNotebook: addToErrorNotebook,
    reviewError: reviewError,
    dueEntries: dueEntries,
    rawScoreToBand: rawScoreToBand
  };
});
