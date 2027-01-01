'use strict';
/* BandMate local data model (0.1) — pure functions, no DOM/Electron.
   Shared by the renderer (window.BandMateStore) and node
   (module.exports), same pattern as Daily Knowledge src/vocab.js.
   Persistence itself stays with the caller: main.js already exposes
   window.bandmate.load()/save(data) (userData/bandmate-data.json);
   the renderer does save(serialize(state)) / deserialize(await load()).

   State shape (version 1):
   {
     version: 1,
     tests: [Test],            // imported + sample tests, see sample-tests.js
     attempts: [Attempt],      // finished (or in-progress) sittings
     errorNotebook: [ErrorEntry], // spaced review 1/3/7 days
     vocabulary: [VocabEntry], // saved words, exportable
     settings: {...},
     createdAt, updatedAt      // ISO strings
   }

   Test:      { id, skill: 'reading'|'listening', title, source,
                shortened?, durationMinutes, instructions?,
                passages?/sections?, groups: [Group], questions: [Question] }
   Group:     { id, passageId?/sectionId?, type, instruction,
                questionNumbers: [n..], options? }   // shared options (matching…)
   Question:  { id, number, groupId, type, prompt, options?, wordLimit?,
                answer, acceptedAnswers?, evidence: { quote, explanation,
                paragraph?/sectionId? } }
              `answer` is the canonical key; keep it out of the exam UI
              until the user explicitly reveals it (blind marking).
   Attempt:   { id, testId, skill, mode: 'exam'|'practice'|'retry',
                startedAt, finishedAt|null, durationSeconds,
                answers: { [number]: string },
                perQuestion: [{ number, questionId, type, answer, correct,
                                seconds, confidence: 'sure'|'guess'|null,
                                review: bool, changedFromCorrect: bool }],
                score: { correct, total } | null }
   ErrorEntry:{ id, testId, questionId, number, type, stage: 0|1|2,
                status: 'learning'|'mastered', dueAt, lastResult,
                history: [{ at, correct, source }] }
   VocabEntry:{ id, lemma, word, ipa, pos, vi, en, context,
                sourceTestId, sourceTitle, savedAt }
              Field names mirror Daily Knowledge so the three apps share
              one export format (see export section below).
*/
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.BandMateStore = api;
})(typeof window !== 'undefined' ? window : null, function () {
  const VERSION = 1;
  const DAY_MS = 24 * 60 * 60 * 1000;
  // Error-notebook spaced review: wrong -> +1d, then correct steps
  // through +3d and +7d; correct at the 7-day step = mastered.
  const ERROR_INTERVALS_DAYS = [1, 3, 7];

  const DEFAULT_SETTINGS = {
    fontSize: 16,            // exam text size (px)
    theme: 'light',          // 'light' | 'cream' | 'dark'
    volume: 0.8,             // listening volume 0..1
    targetBand: null,        // e.g. 7.0
    examDate: null,          // 'YYYY-MM-DD'
    hideTimer: false,
  };

  let counter = 0;
  const uid = prefix =>
    prefix + '-' + Date.now().toString(36) + '-' + (++counter).toString(36) +
    Math.random().toString(36).slice(2, 7);
  const iso = d => (d instanceof Date ? d : new Date(d == null ? Date.now() : d)).toISOString();
  const asArray = v => (Array.isArray(v) ? v : []);
  const clone = v => (v == null ? v : JSON.parse(JSON.stringify(v)));

  function createInitialState(sampleTests, now) {
    const at = iso(now);
    return {
      version: VERSION,
      tests: clone(asArray(sampleTests)),
      attempts: [],
      errorNotebook: [],
      vocabulary: [],
      settings: { ...DEFAULT_SETTINGS },
      createdAt: at,
      updatedAt: at,
    };
  }

  /* ---- Migration -------------------------------------------------
     v0 = anything unversioned / partial (early scaffold data, a bare
     {tests:[...]} dump, null). Unknown future versions are refused
     loudly instead of silently dropping fields. */
  function migrate(raw, now) {
    if (raw == null) return createInitialState([], now);
    if (typeof raw !== 'object' || Array.isArray(raw)) {
      throw new Error('BandMate data is not an object');
    }
    const v = raw.version == null ? 0 : raw.version;
    if (!Number.isInteger(v) || v < 0) throw new Error('Bad data version: ' + raw.version);
    if (v > VERSION) {
      throw new Error('BandMate data version ' + v + ' is newer than this app (' + VERSION + ')');
    }
    const state = createInitialState([], now);
    state.tests = clone(asArray(raw.tests));
    state.attempts = clone(asArray(raw.attempts));
    state.errorNotebook = clone(asArray(raw.errorNotebook));
    state.vocabulary = clone(asArray(raw.vocabulary));
    state.settings = { ...DEFAULT_SETTINGS, ...(raw.settings || {}) };
    if (raw.createdAt) state.createdAt = raw.createdAt;
    if (raw.updatedAt) state.updatedAt = raw.updatedAt;
    // v0 -> v1: backfill ids / error-entry fields older dumps may lack.
    for (const t of state.tests) if (!t.id) t.id = uid('test');
    for (const a of state.attempts) if (!a.id) a.id = uid('attempt');
    for (const e of state.errorNotebook) {
      if (!e.id) e.id = uid('err');
      if (!Number.isInteger(e.stage)) e.stage = 0;
      if (!e.status) e.status = 'learning';
      if (!Array.isArray(e.history)) e.history = [];
    }
    for (const w of state.vocabulary) if (!w.id) w.id = uid('vocab');
    return state;
  }

  const serialize = state => JSON.stringify({ ...state, version: VERSION });
  function deserialize(text, now) {
    if (text == null || text === '') return createInitialState([], now);
    return migrate(typeof text === 'string' ? JSON.parse(text) : text, now);
  }
  const touch = (state, now) => { state.updatedAt = iso(now); return state; };

  /* ---- Tests ------------------------------------------------------ */
  function addTest(state, test, now) {
    if (!test || !test.skill || !Array.isArray(test.questions)) {
      throw new Error('addTest: test needs skill + questions[]');
    }
    const stored = clone(test);
    if (!stored.id) stored.id = uid('test');
    const i = state.tests.findIndex(t => t.id === stored.id);
    if (i >= 0) state.tests[i] = stored; else state.tests.push(stored);
    return touch(state, now), stored;
  }
  const getTest = (state, testId) => state.tests.find(t => t.id === testId) || null;
  function removeTest(state, testId, now) {
    state.tests = state.tests.filter(t => t.id !== testId);
    state.errorNotebook = state.errorNotebook.filter(e => e.testId !== testId);
    return touch(state, now);
  }
  // Exam-safe view: same test with every answer/evidence stripped, so
  // blind marking cannot leak keys through the UI layer by accident.
  function publicTest(test) {
    if (!test) return null;
    const t = clone(test);
    for (const q of asArray(t.questions)) {
      delete q.answer; delete q.acceptedAnswers; delete q.evidence;
    }
    return t;
  }

  /* ---- Error notebook (1/3/7) ------------------------------------- */
  const errorKey = (testId, questionId) => testId + '::' + questionId;
  function findError(state, testId, questionId) {
    return state.errorNotebook.find(e => e.testId === testId && e.questionId === questionId) || null;
  }
  // One graded answer feeds the notebook. Wrong (re)starts the cycle
  // at +1 day; correct advances 1 -> 3 -> 7 -> mastered. A mastered
  // entry answered wrong again re-enters at stage 0.
  function recordQuestionResult(state, { testId, questionId, number, type, correct, source }, now) {
    const at = iso(now);
    let entry = findError(state, testId, questionId);
    if (!entry) {
      if (correct) return null; // never wrong -> nothing to review
      entry = {
        id: uid('err'), testId, questionId, number: number == null ? null : number,
        type: type || null, stage: 0, status: 'learning',
        dueAt: null, lastResult: null, history: [],
      };
      state.errorNotebook.push(entry);
    }
    entry.history.push({ at, correct: !!correct, source: source || 'attempt' });
    entry.lastResult = correct ? 'correct' : 'wrong';
    if (!correct) {
      entry.stage = 0;
      entry.status = 'learning';
      entry.dueAt = iso(new Date(at).getTime() + ERROR_INTERVALS_DAYS[0] * DAY_MS);
    } else if (entry.status === 'mastered') {
      entry.dueAt = null;
    } else if (entry.stage >= ERROR_INTERVALS_DAYS.length - 1) {
      entry.status = 'mastered';
      entry.dueAt = null;
    } else {
      entry.stage += 1;
      entry.dueAt = iso(new Date(at).getTime() + ERROR_INTERVALS_DAYS[entry.stage] * DAY_MS);
    }
    return entry;
  }
  function dueErrors(state, now) {
    const t = new Date(now == null ? Date.now() : now).getTime();
    return state.errorNotebook
      .filter(e => e.status === 'learning' && e.dueAt && new Date(e.dueAt).getTime() <= t)
      .sort((a, b) => String(a.dueAt).localeCompare(String(b.dueAt)));
  }
  function errorStatsByType(state) {
    const out = {};
    for (const e of state.errorNotebook) {
      const k = e.type || 'unknown';
      out[k] = out[k] || { learning: 0, mastered: 0, wrongCount: 0 };
      out[k][e.status === 'mastered' ? 'mastered' : 'learning'] += 1;
      out[k].wrongCount += e.history.filter(h => !h.correct).length;
    }
    return out;
  }

  /* ---- Attempts -----------------------------------------------------
     Grading itself belongs to the engine; the store records the
     graded per-question results and feeds wrong answers (and retry
     results) into the error notebook. Pass feedErrors:false for a
     pure re-sit that should not move the schedule. */
  function recordAttempt(state, attempt, now) {
    if (!attempt || !attempt.testId) throw new Error('recordAttempt: testId required');
    const at = iso(now);
    const perQuestion = asArray(attempt.perQuestion).map(p => ({
      number: p.number, questionId: p.questionId || null, type: p.type || null,
      answer: p.answer == null ? '' : String(p.answer),
      correct: !!p.correct,
      seconds: Number.isFinite(p.seconds) ? p.seconds : null,
      confidence: p.confidence === 'sure' || p.confidence === 'guess' ? p.confidence : null,
      review: !!p.review,
      changedFromCorrect: !!p.changedFromCorrect,
    }));
    const stored = {
      id: attempt.id || uid('attempt'),
      testId: attempt.testId,
      skill: attempt.skill || null,
      mode: attempt.mode || 'exam',
      startedAt: attempt.startedAt || at,
      finishedAt: attempt.finishedAt || at,
      durationSeconds: Number.isFinite(attempt.durationSeconds) ? attempt.durationSeconds : null,
      answers: { ...(attempt.answers || {}) },
      perQuestion,
      score: attempt.score || (perQuestion.length
        ? { correct: perQuestion.filter(p => p.correct).length, total: perQuestion.length }
        : null),
    };
    if (!Object.keys(stored.answers).length) {
      for (const p of perQuestion) stored.answers[p.number] = p.answer;
    }
    state.attempts.push(stored);
    if (attempt.feedErrors !== false) {
      for (const p of perQuestion) {
        if (!p.questionId) continue;
        recordQuestionResult(state, {
          testId: stored.testId, questionId: p.questionId, number: p.number,
          type: p.type, correct: p.correct, source: stored.mode,
        }, at);
      }
    }
    touch(state, at);
    return stored;
  }
  const attemptsForTest = (state, testId) =>
    state.attempts.filter(a => a.testId === testId);
  // Sure-vs-guess split + changed-correct-to-wrong count for one attempt.
  function attemptSummary(attempt) {
    const pq = asArray(attempt && attempt.perQuestion);
    const pick = c => pq.filter(p => p.confidence === c);
    const sure = pick('sure'), guess = pick('guess');
    return {
      correct: pq.filter(p => p.correct).length,
      total: pq.length,
      sureCorrect: sure.filter(p => p.correct).length, sureTotal: sure.length,
      guessCorrect: guess.filter(p => p.correct).length, guessTotal: guess.length,
      changedFromCorrect: pq.filter(p => p.changedFromCorrect).length,
      totalSeconds: pq.reduce((s, p) => s + (p.seconds || 0), 0),
    };
  }

  /* ---- Vocabulary --------------------------------------------------- */
  const lemmaKey = e => String((e && (e.lemma || e.word)) || '').trim().toLowerCase();
  function addVocab(state, entry, now) {
    if (!entry || !lemmaKey(entry)) throw new Error('addVocab: word/lemma required');
    const existing = state.vocabulary.find(w => lemmaKey(w) === lemmaKey(entry));
    if (existing) { // refresh context/meaning, keep original savedAt
      Object.assign(existing, clone(entry), { id: existing.id, savedAt: existing.savedAt });
      touch(state, now);
      return existing;
    }
    const stored = {
      id: entry.id || uid('vocab'),
      lemma: entry.lemma || entry.word, word: entry.word || entry.lemma,
      ipa: entry.ipa || '', pos: entry.pos || '', vi: entry.vi || '',
      en: entry.en || '', context: entry.context || '',
      sourceTestId: entry.sourceTestId || null,
      sourceTitle: entry.sourceTitle || null,
      savedAt: entry.savedAt || iso(now),
    };
    state.vocabulary.unshift(stored); // newest first, like Daily Knowledge
    touch(state, now);
    return stored;
  }
  function removeVocab(state, id, now) {
    state.vocabulary = state.vocabulary.filter(w => w.id !== id);
    return touch(state, now);
  }

  /* ---- Vocabulary export -------------------------------------------
     Byte-compatible with Daily Knowledge (tu-kien-thuc-moi-ngay
     src/vocab.js, checked 2027-01-01) so one file imports into the
     same CozyInk / Quizlet / Anki flow from any of the three apps:
       CozyInk: block cards separated by one blank line —
         word / IPA / meaning / context (IPA or context line dropped
         when absent; neither -> one-line "word : meaning"). Cap 100.
       Quizlet: term TAB definition per line, no header/trailing \n.
       Anki:    #separator:Tab / #html:false /
                #columns:Front<TAB>Back<TAB>Tags / #tags column:3
                then front TAB back TAB tags, trailing \n.
     Entries with no Vietnamese meaning are skipped and counted. */
  const COZYINK_CARD_CAP = 100;
  const EXPORT_DESTINATIONS = ['cozyink', 'quizlet', 'anki'];
  const normaliseDestination = d => (EXPORT_DESTINATIONS.includes(d) ? d : 'cozyink');
  const canExport = (destination, count) =>
    normaliseDestination(destination) === 'cozyink'
      ? Number.isInteger(count) && count > 0 && count <= COZYINK_CARD_CAP
      : Number.isInteger(count) && count > 0;

  const cleanField = s => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
  const truncateField = (s, max) => (s.length > max ? s.slice(0, max).trimEnd() : s);
  const looksLikePronunciation = t =>
    /^\/[^/]+\/?$/.test(t) || /^\[[^\]]+\]$/.test(t) ||
    (!/\s/.test(t) && /[əɪʊæʌɑɔɛðθʃʒŋˈˌː]/.test(t));

  function cozyInkCard(entry) {
    if (!entry) return null;
    const rawWord = cleanField(entry.lemma || entry.word);
    const word = truncateField(rawWord
      .replace(/:/g, ' ').replace(/\s[-–—]\s/g, '-')
      .replace(/\s+/g, ' ').trim(), 500);
    let ipaInner = cleanField(entry.ipa)
      .replace(/:/g, ' ').replace(/\s[-–—]\s/g, '-')
      .replace(/\s+/g, ' ').trim();
    const wrapped = ipaInner.match(/^\/(.*)\/$/) || ipaInner.match(/^\[(.*)\]$/);
    if (wrapped) ipaInner = wrapped[1].trim();
    ipaInner = truncateField(ipaInner.replace(/\//g, ''), 498);
    const ipa = ipaInner ? '/' + ipaInner + '/' : '';
    let meaning = truncateField(cleanField(entry.vi), 2000);
    const context = truncateField(cleanField(entry.context), 2000);
    if (!word || !meaning) return null;
    const sanitized = word !== rawWord;
    if (ipa && context) return { text: [word, ipa, meaning, context].join('\n'), sanitized };
    if (ipa) return { text: [word, ipa, meaning].join('\n'), sanitized };
    if (context) {
      if (looksLikePronunciation(meaning)) meaning = 'Nghĩa: ' + meaning;
      return { text: [word, meaning, context].join('\n'), sanitized };
    }
    return { text: word + ' : ' + meaning, sanitized };
  }
  function cozyInkExportText(entries) {
    const cards = []; let skipped = 0, sanitized = 0;
    for (const entry of asArray(entries)) {
      const card = cozyInkCard(entry);
      if (card) { cards.push(card.text); if (card.sanitized) sanitized++; } else skipped++;
    }
    return { text: cards.join('\n\n'), count: cards.length, skipped, sanitized };
  }

  const HTML_ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
  function sanitiseExportField(raw) {
    let s = String(raw == null ? '' : raw).replace(/<[^>]*>/g, ' ');
    s = s.replace(/&#(\d+);/g, (m, n) => {
      const c = Number(n);
      return c > 0 && c <= 0x10FFFF ? String.fromCodePoint(c) : ' ';
    }).replace(/&#[xX]([0-9a-fA-F]+);/g, (m, n) => {
      const c = parseInt(n, 16);
      return c > 0 && c <= 0x10FFFF ? String.fromCodePoint(c) : ' ';
    }).replace(/&([a-z]+);/gi, (m, name) => {
      const v = HTML_ENTITIES[name.toLowerCase()];
      return v == null ? m : v;
    });
    return s.replace(/\s+/g, ' ').trim();
  }
  const needsSanitising = raw =>
    /[\t\r\n]|<[^>]*>|&(?:#\d+|#[xX][0-9a-fA-F]+|[a-z]+);/i.test(String(raw == null ? '' : raw));
  function exportIpa(entry) {
    const ipa = sanitiseExportField(entry && entry.ipa);
    if (!ipa) return '';
    return /^\/.*\/$/.test(ipa) || /^\[.*\]$/.test(ipa) ? ipa : '/' + ipa + '/';
  }
  const fold = s => String(s || '').normalize('NFD')
    .replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase();
  const slugifyTag = raw => fold(sanitiseExportField(raw))
    .replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  function ankiTag(entry) {
    if (!entry) return 'bandmate';
    const title = entry.sourceTitle;
    const raw = entry.topic || (typeof title === 'string' ? title : title && (title.en || title.vi));
    return slugifyTag(raw) || 'bandmate';
  }
  function tsvCard(entry, options) {
    if (!entry) return null;
    const opts = options || {};
    const includeIpa = opts.includeIpa !== false;
    const includeContext = opts.includeContext !== false;
    const word = sanitiseExportField(entry.lemma || entry.word).replace(/^(?:#+\s*)+/, '');
    const meaning = sanitiseExportField(entry.vi);
    if (!word || !meaning) return null;
    const ipa = includeIpa ? exportIpa(entry) : '';
    const context = includeContext ? sanitiseExportField(entry.context) : '';
    const exportedFields = [entry.lemma || entry.word, entry.vi];
    if (includeIpa) exportedFields.push(entry.ipa);
    if (includeContext) exportedFields.push(entry.context);
    const sanitized = exportedFields.some(needsSanitising) ||
      /^#/.test(sanitiseExportField(entry.lemma || entry.word));
    return {
      front: ipa ? word + ' ' + ipa : word,
      back: context ? meaning + ' — ' + context : meaning,
      sanitized,
    };
  }
  function tsvExport(entries, options, build) {
    const rows = []; let skipped = 0, sanitized = 0;
    for (const entry of asArray(entries)) {
      const card = tsvCard(entry, options);
      if (card) { rows.push(build(card, entry)); if (card.sanitized) sanitized++; } else skipped++;
    }
    return { rows, count: rows.length, skipped, sanitized };
  }
  function quizletExportText(entries, options) {
    const out = tsvExport(entries, options, card => card.front + '\t' + card.back);
    return { text: out.rows.join('\n'), count: out.count, skipped: out.skipped, sanitized: out.sanitized };
  }
  const ANKI_HEADERS = ['#separator:Tab', '#html:false', '#columns:Front\tBack\tTags', '#tags column:3'];
  function ankiExportText(entries, options) {
    const out = tsvExport(entries, options,
      (card, entry) => card.front + '\t' + card.back + '\t' + ankiTag(entry));
    return {
      text: out.count ? ANKI_HEADERS.concat(out.rows).join('\n') + '\n' : '',
      count: out.count, skipped: out.skipped, sanitized: out.sanitized,
    };
  }
  function exportVocab(entries, destination, options) {
    const dest = normaliseDestination(destination);
    const out = dest === 'quizlet' ? quizletExportText(entries, options)
      : dest === 'anki' ? ankiExportText(entries, options)
      : cozyInkExportText(entries);
    return { ...out, destination: dest };
  }
  function exportFileName(date, destination) {
    if (typeof date === 'string') { destination = date; date = null; }
    const dest = normaliseDestination(destination);
    const d = date instanceof Date && !isNaN(date) ? date : new Date();
    const ymd = d.getFullYear() +
      String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0');
    return 'bandmate-vocab-' + dest + '-' + ymd + '.txt';
  }

  /* ---- Settings ----------------------------------------------------- */
  function updateSettings(state, patch, now) {
    const next = { ...state.settings, ...(patch || {}) };
    if (!['light', 'cream', 'dark'].includes(next.theme)) next.theme = 'light';
    next.fontSize = Math.min(28, Math.max(12, Number(next.fontSize) || DEFAULT_SETTINGS.fontSize));
    next.volume = Math.min(1, Math.max(0, Number.isFinite(next.volume) ? next.volume : 0.8));
    state.settings = next;
    return touch(state, now);
  }

  return {
    VERSION, ERROR_INTERVALS_DAYS, DEFAULT_SETTINGS,
    createInitialState, migrate, serialize, deserialize,
    addTest, getTest, removeTest, publicTest,
    recordQuestionResult, dueErrors, errorStatsByType, findError, errorKey,
    recordAttempt, attemptsForTest, attemptSummary,
    addVocab, removeVocab,
    COZYINK_CARD_CAP, EXPORT_DESTINATIONS, canExport, sanitiseExportField,
    slugifyTag, ankiTag, cozyInkExportText, quizletExportText, ankiExportText,
    exportVocab, exportFileName,
    updateSettings,
  };
});
