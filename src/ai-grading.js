/* BandMate AI grading — Writing & Speaking.
   Browser: window.BandMateAI. Node: module.exports (for tests).
   Two independent grading passes are averaged; the result is shown as a
   0.5-wide band range because AI grading can be ~0.5 band more generous
   than a human examiner. Without a Gemini key everything falls back to an
   on-device heuristic labelled "offline estimate". */
(function (root, factory) {
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.BandMateAI = api;
})(typeof window !== 'undefined' ? window : null, function () {
  'use strict';

  function countWords(text) {
    var m = String(text || '').match(/[A-Za-z0-9]+(?:['’-][A-Za-z0-9]+)*/g);
    return m ? m.length : 0;
  }
  function words(text) {
    return (String(text || '').toLowerCase().match(/[a-z]+(?:['-][a-z]+)*/g) || []);
  }
  function splitSentences(text) {
    return String(text || '').replace(/\s+/g, ' ')
      .split(/(?<=[.!?])\s+(?=[A-Z0-9"“])/)
      .map(function (s) { return s.trim(); }).filter(Boolean);
  }
  function clamp(n, lo, hi) { return Math.min(hi, Math.max(lo, n)); }
  function roundHalf(n) { return clamp(Math.round(Number(n) * 2) / 2, 0, 9); }
  function rangeFor(overall) {
    var low = clamp(Math.floor(overall * 2) / 2, 0, 8.5);
    if (overall - low > 0.25) low = clamp(low + 0.5, 0, 8.5);
    return [low, clamp(low + 0.5, 0, 9)];
  }

  var ISSUE_RULES = [
    { re: /\b(\w+)(\s+)\1\b/gi, type: 'Repeated word', fix: function (m) { return 'Delete one “' + m[1] + '”.'; } },
    { re: /\binformations\b/gi, type: 'Uncountable noun', fix: function () { return 'Use “information” (uncountable).'; } },
    { re: /\bchildrens\b/gi, type: 'Irregular plural', fix: function () { return 'Use “children”.'; } },
    { re: /\bpeoples\b/gi, type: 'Irregular plural', fix: function () { return 'Use “people”.'; } },
    { re: /\bmore better\b/gi, type: 'Double comparative', fix: function () { return 'Use “better” on its own.'; } },
    { re: /\bdiscuss about\b/gi, type: 'Verb pattern', fix: function () { return 'Use “discuss” without “about”.'; } },
    { re: /\bpeople is\b/gi, type: 'Subject–verb agreement', fix: function () { return 'Use “people are”.'; } },
    { re: /\b(gonna|wanna|kids|a lot of stuff)\b/gi, type: 'Informal language', fix: function (m) { return 'Avoid “' + m[0] + '” in academic writing.'; } },
    { re: /(?<=\s)i(?=[\s,.!?])/g, type: 'Capitalisation', fix: function () { return 'Write “I” with a capital letter.'; } },
    { re: / {2,}/g, type: 'Double space', fix: function () { return 'Use a single space.'; } }
  ];

  function highlightIssues(text) {
    text = String(text || '');
    var out = [];
    ISSUE_RULES.forEach(function (rule) {
      rule.re.lastIndex = 0;
      var m;
      while ((m = rule.re.exec(text))) {
        out.push({ start: m.index, end: m.index + m[0].length, text: m[0],
                   type: rule.type, suggestion: rule.fix(m) });
        if (m[0].length === 0) rule.re.lastIndex++;
      }
    });
    // Very long sentences hurt clarity.
    var pos = 0;
    splitSentences(text).forEach(function (s) {
      var idx = text.indexOf(s.slice(0, 40), pos);
      if (idx >= 0) pos = idx + s.length;
      if (countWords(s) > 45 && idx >= 0) {
        out.push({ start: idx, end: Math.min(text.length, idx + s.length),
          text: s.slice(0, 60) + '…', type: 'Long sentence',
          suggestion: 'This sentence is over 45 words — split it into two.' });
      }
    });
    out.sort(function (a, b) { return a.start - b.start || a.end - b.end; });
    var clean = [], lastEnd = -1;
    out.forEach(function (it) { if (it.start >= lastEnd) { clean.push(it); lastEnd = it.end; } });
    return clean;
  }

  var LINKERS = ['however', 'therefore', 'moreover', 'furthermore', 'in addition', 'on the other hand',
    'in contrast', 'consequently', 'as a result', 'for example', 'for instance', 'in conclusion',
    'firstly', 'secondly', 'finally', 'overall', 'in summary', 'nevertheless', 'meanwhile', 'similarly'];
  var COMPLEX = ['although', 'because', 'which', 'who', 'if', 'while', 'whereas', 'despite',
    'unless', 'since', 'when', 'that', 'so that', 'in order to', 'not only'];

  function stats(text) {
    var ws = words(text), sents = splitSentences(text);
    var uniq = {}; ws.forEach(function (w) { uniq[w] = 1; });
    var lens = sents.map(countWords);
    var mean = lens.length ? lens.reduce(function (a, b) { return a + b; }, 0) / lens.length : 0;
    var sd = lens.length ? Math.sqrt(lens.reduce(function (a, l) { return a + (l - mean) * (l - mean); }, 0) / lens.length) : 0;
    var lower = ' ' + String(text || '').toLowerCase() + ' ';
    function hits(list) { return list.reduce(function (n, p) {
      return n + (lower.split(p).length - 1); }, 0); }
    return {
      wordCount: countWords(text), sentences: sents,
      paragraphs: String(text || '').split(/\n\s*\n/).filter(function (p) { return p.trim(); }).length,
      diversity: ws.length ? Object.keys(uniq).length / ws.length : 0,
      longWords: ws.length ? ws.filter(function (w) { return w.length >= 8; }).length / ws.length : 0,
      meanLen: mean, sdLen: sd, linkers: hits(LINKERS), complex: hits(COMPLEX),
      issues: highlightIssues(text)
    };
  }
  function evidence(sents, pick) {
    if (!sents.length) return [];
    var idx = pick === 'last' ? [sents.length - 1] : pick === 'mid'
      ? [Math.floor(sents.length / 2)] : [0];
    if (sents.length > 2 && pick !== 'last') idx.push(sents.length - 1);
    return idx.map(function (i) { return sents[i].slice(0, 220); });
  }
  function finish(criteria, extra) {
    var overall = roundHalf(criteria.reduce(function (a, c) { return a + c.band; }, 0) / criteria.length);
    return Object.assign({ source: 'offline estimate', criteria: criteria,
      overall: overall, range: rangeFor(overall) }, extra || {});
  }

  function heuristicWriting(text, taskType) {
    text = String(text || '');
    var min = taskType === 'task1' ? 150 : 250;
    var st = stats(text);
    if (st.wordCount < 20) {
      var low = function (key, name) { return { key: key, name: name, band: st.wordCount ? 2.5 : 0,
        evidence: evidence(st.sentences), feedback: 'Far too little text to assess — write a full answer first.' }; };
      return finish([low('taskResponse', taskType === 'task1' ? 'Task Achievement' : 'Task Response'),
        low('coherence', 'Coherence & Cohesion'), low('lexical', 'Lexical Resource'),
        low('grammar', 'Grammatical Range & Accuracy')],
        { issues: st.issues, wordCount: st.wordCount });
    }
    var ratio = st.wordCount / min;
    var task = 4.5 + clamp(ratio, 0, 1.15) * 2.2 + (st.paragraphs >= 4 ? 0.5 : st.paragraphs >= 3 ? 0.25 : -0.5);
    if (ratio < 1) task = Math.min(task, 4 + ratio * 1.5);           // under-length cap
    var coh = 4.5 + clamp(st.linkers / Math.max(1, st.sentences.length), 0, 0.8) * 2.5
      + (st.paragraphs >= 4 ? 0.75 : st.paragraphs === 3 ? 0.4 : st.paragraphs <= 1 ? -0.75 : 0)
      + clamp(st.sdLen / 12, 0, 0.5);
    var lex = 4 + clamp((st.diversity - 0.35) * 6, -0.5, 2) + clamp(st.longWords * 8, 0, 1.2)
      - clamp((180 - st.wordCount) / 180, 0, 0.7) * 1.5; // diversity is inflated in short texts
    var errRate = st.issues.length / Math.max(1, st.sentences.length);
    var gra = 4.5 + clamp(st.complex / Math.max(1, st.sentences.length), 0, 1.2) * 1.6
      + clamp(st.sdLen / 14, 0, 0.6) - clamp(errRate * 1.5, 0, 1.5);
    var criteria = [
      { key: 'taskResponse', name: taskType === 'task1' ? 'Task Achievement' : 'Task Response',
        band: roundHalf(clamp(task, 3, 8)), evidence: evidence(st.sentences),
        feedback: ratio < 1
          ? 'Under the ' + min + '-word minimum (' + st.wordCount + ' words) — this caps the band. Develop each main idea with an explanation and an example.'
          : 'Length is adequate (' + st.wordCount + ' words, ' + st.paragraphs + ' paragraphs). Make sure every part of the question is answered and your position stays clear throughout.' },
      { key: 'coherence', name: 'Coherence & Cohesion', band: roundHalf(clamp(coh, 3, 8)),
        evidence: evidence(st.sentences, 'mid'),
        feedback: st.linkers < 3
          ? 'Few linking devices found. Use a range (however, therefore, in addition…) and one clear main idea per paragraph.'
          : 'Linking devices are present. Check they are varied and not mechanical, and that each paragraph has a clear topic sentence.' },
      { key: 'lexical', name: 'Lexical Resource', band: roundHalf(clamp(lex, 3, 8)),
        evidence: evidence(st.sentences, 'mid'),
        feedback: st.diversity < 0.45
          ? 'Vocabulary repeats quite a lot. Paraphrase key words and add topic-specific collocations.'
          : 'Reasonable vocabulary range. Push further with precise collocations and less common phrasal expressions, used accurately.' },
      { key: 'grammar', name: 'Grammatical Range & Accuracy', band: roundHalf(clamp(gra, 3, 8)),
        evidence: evidence(st.sentences, 'last'),
        feedback: st.issues.length
          ? st.issues.length + ' surface issue(s) highlighted below. Mix complex sentences (although, which, if…) with accurate simple ones.'
          : 'No surface errors detected. Keep a mix of complex and simple sentences and vary sentence openings.' }
    ];
    return finish(criteria, { issues: st.issues, wordCount: st.wordCount });
  }

  var FILLERS = ['um', 'uh', 'er', 'erm', 'like', 'you know', 'actually', 'basically'];
  function heuristicSpeaking(transcript, durationSec) {
    transcript = String(transcript || '');
    var st = stats(transcript);
    var lower = ' ' + transcript.toLowerCase() + ' ';
    var fillers = FILLERS.reduce(function (n, f) {
      return n + (lower.split(' ' + f + ' ').length - 1) + (lower.split(' ' + f + ',').length - 1); }, 0);
    var wpm = durationSec > 0 ? st.wordCount / (durationSec / 60) : 0;
    var limitations = 'Graded from the transcript: fluency, vocabulary and grammar can be judged from text, ' +
      'but pronunciation, intonation and stress cannot — the Pronunciation band is only a rough estimate. ' +
      'A human examiner listens to your voice.';
    if (st.wordCount < 15) {
      var low = function (key, name) { return { key: key, name: name, band: st.wordCount ? 3 : 0,
        evidence: evidence(st.sentences), feedback: 'Too little speech to assess — aim for a full, developed answer.' }; };
      return finish([low('fluency', 'Fluency & Coherence'), low('lexical', 'Lexical Resource'),
        low('grammar', 'Grammatical Range & Accuracy'), low('pronunciation', 'Pronunciation')],
        { issues: st.issues, wordCount: st.wordCount, limitations: limitations });
    }
    var pace = !wpm ? 0.3 : (wpm >= 120 && wpm <= 170) ? 1 : (wpm >= 95 && wpm <= 195) ? 0.5 : 0;
    var flu = 4.5 + pace + clamp(st.wordCount / 220, 0, 1) - clamp(fillers / Math.max(1, st.wordCount) * 18, 0, 1.2)
      + clamp(st.linkers / 6, 0, 0.5);
    var lex = 4 + clamp((st.diversity - 0.35) * 6, -0.5, 2) + clamp(st.longWords * 8, 0, 1.2)
      - clamp((80 - st.wordCount) / 80, 0, 0.7); // diversity is inflated in short answers
    var gra = 4.5 + clamp(st.complex / Math.max(1, st.sentences.length), 0, 1.2) * 1.6
      - clamp(st.issues.length / Math.max(1, st.sentences.length) * 1.2, 0, 1.2);
    var pron = roundHalf(clamp((flu + lex) / 2, 3.5, 7.5));
    var criteria = [
      { key: 'fluency', name: 'Fluency & Coherence', band: roundHalf(clamp(flu, 3, 8)),
        evidence: evidence(st.sentences),
        feedback: (wpm ? 'Speaking rate about ' + Math.round(wpm) + ' words/minute. ' : '') +
          (fillers > 4 ? fillers + ' filler words detected — pause silently instead of saying “um/like”.'
                       : 'Keep developing each answer with a reason and an example instead of stopping early.') },
      { key: 'lexical', name: 'Lexical Resource', band: roundHalf(clamp(lex, 3, 8)),
        evidence: evidence(st.sentences, 'mid'),
        feedback: st.diversity < 0.45 ? 'Vocabulary repeats — paraphrase and add topic collocations.'
          : 'Reasonable vocabulary range; add idiomatic expressions where they fit naturally.' },
      { key: 'grammar', name: 'Grammatical Range & Accuracy', band: roundHalf(clamp(gra, 3, 8)),
        evidence: evidence(st.sentences, 'last'),
        feedback: 'Use a mix of tenses and complex sentences (because, although, which…) while keeping basic sentences error-free.' },
      { key: 'pronunciation', name: 'Pronunciation', band: pron,
        evidence: evidence(st.sentences, 'mid'),
        feedback: 'Estimate only: pronunciation cannot be judged from a transcript alone. Record yourself, listen back, and check word stress and sentence intonation.' }
    ];
    return finish(criteria, { issues: st.issues, wordCount: st.wordCount,
      limitations: limitations, fillers: fillers, wpm: Math.round(wpm) });
  }

  function averageRuns(a, b) {
    var criteria = (a.criteria || []).map(function (ca, i) {
      var cb = (b.criteria || [])[i] || ca;
      var ev = [];
      (ca.evidence || []).concat(cb.evidence || []).forEach(function (e) {
        if (e && ev.indexOf(e) < 0 && ev.length < 3) ev.push(e); });
      return { key: ca.key, name: ca.name, band: roundHalf((ca.band + cb.band) / 2),
               evidence: ev, feedback: ca.feedback || cb.feedback || '' };
    });
    var overall = roundHalf(criteria.reduce(function (s, c) { return s + c.band; }, 0) / Math.max(1, criteria.length));
    return { criteria: criteria, overall: overall, range: rangeFor(overall) };
  }

  function compareVersions(v1, v2) {
    if (!v1 || !v2 || !v1.criteria || !v2.criteria) return [];
    return v1.criteria.map(function (c, i) {
      var d = v2.criteria[i] || c;
      return { key: c.key, name: c.name, v1: c.band, v2: d.band,
               delta: Math.round((d.band - c.band) * 2) / 2 };
    });
  }

  var WRITING_KEYS = 'taskResponse, coherence, lexical, grammar';
  var SPEAKING_KEYS = 'fluency, lexical, grammar, pronunciation';
  function buildWritingPrompt(o) {
    return 'You are an experienced IELTS examiner. Grade this ' +
      (o.taskType === 'task1' ? 'Writing Task 1 (Task Achievement)' : 'Writing Task 2 (Task Response)') +
      ' answer strictly against the official public band descriptors. The four criteria, each 25%, are: ' +
      WRITING_KEYS + '. Bands are 0-9 in 0.5 steps; be strict, most candidates score 5.5-7.0.\n' +
      'Return ONLY JSON: {"criteria":[{"key":"taskResponse","band":6.5,"evidence":["exact quote from the answer"],"feedback":"specific advice"}]} ' +
      'with all four keys in that order. Evidence must be quoted verbatim from the answer.\n\nQuestion:\n' +
      (o.prompt || '') + '\n\nAnswer (' + countWords(o.text) + ' words):\n' + o.text;
  }
  function buildSpeakingPrompt(o) {
    return 'You are an experienced IELTS examiner. Grade this Speaking ' + (o.part || 'part1') +
      ' transcript strictly against the official public band descriptors. The four criteria, each 25%, are: ' +
      SPEAKING_KEYS + '. Bands are 0-9 in 0.5 steps; be strict. Note: you only have a transcript, so estimate ' +
      'pronunciation cautiously and say so in its feedback.\n' +
      'Return ONLY JSON: {"criteria":[{"key":"fluency","band":6.5,"evidence":["exact quote from the transcript"],"feedback":"specific advice"}]} ' +
      'with all four keys in that order. Evidence must be quoted verbatim.\n\nQuestion:\n' +
      (o.question || '') + '\n\nTranscript (' + countWords(o.transcript) + ' words' +
      (o.durationSec ? ', ' + o.durationSec + ' seconds' : '') + '):\n' + o.transcript;
  }

  var NAMES = { taskResponse: 'Task Response', coherence: 'Coherence & Cohesion',
    lexical: 'Lexical Resource', grammar: 'Grammatical Range & Accuracy',
    fluency: 'Fluency & Coherence', pronunciation: 'Pronunciation' };
  function parseAIResponse(raw) {
    if (!raw) return null;
    var s = String(raw).replace(/```(?:json)?/gi, '').trim();
    var start = s.indexOf('{'), end = s.lastIndexOf('}');
    if (start < 0 || end <= start) return null;
    try {
      var obj = JSON.parse(s.slice(start, end + 1));
      if (!obj || !Array.isArray(obj.criteria) || obj.criteria.length !== 4) return null;
      obj.criteria = obj.criteria.map(function (c) {
        return { key: c.key, name: c.name || NAMES[c.key] || c.key,
          band: roundHalf(clamp(Number(c.band) || 0, 0, 9)),
          evidence: Array.isArray(c.evidence) ? c.evidence.slice(0, 3).map(String) : [],
          feedback: String(c.feedback || '') };
      });
      return obj;
    } catch (e) { return null; }
  }

  function geminiOnce(prompt, settings, fetchFn, temperature) {
    var key = settings.geminiApiKey || settings.geminiKey || settings.apiKey;
    var model = settings.geminiModel || settings.model || 'gemini-2.0-flash';
    var url = 'https://generativelanguage.googleapis.com/v1beta/models/' +
      encodeURIComponent(model) + ':generateContent';
    return fetchFn(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { temperature: temperature, responseMimeType: 'application/json' } })
    }).then(function (res) {
      if (!res.ok) throw new Error('Gemini HTTP ' + res.status);
      return res.json();
    }).then(function (data) {
      var text = data && data.candidates && data.candidates[0] &&
        data.candidates[0].content && data.candidates[0].content.parts &&
        data.candidates[0].content.parts.map(function (p) { return p.text || ''; }).join('');
      var parsed = parseAIResponse(text);
      if (!parsed) throw new Error('Unparseable Gemini response');
      return parsed;
    });
  }

  function grade(kind, opts) {
    var settings = opts.settings || {};
    var key = settings.geminiApiKey || settings.geminiKey || settings.apiKey;
    var fetchFn = opts.fetchFn || (typeof fetch !== 'undefined' ? fetch : null);
    var isW = kind === 'writing';
    var prompt = isW ? buildWritingPrompt(opts) : buildSpeakingPrompt(opts);
    var heuristic = function () {
      return isW ? heuristicWriting(opts.text, opts.taskType)
                 : heuristicSpeaking(opts.transcript, opts.durationSec);
    };
    var offline = function (why) {
      var r1 = heuristic(), r2 = heuristic();
      var avg = averageRuns(r1, r2);
      return Object.assign(avg, { source: 'offline estimate', runs: [r1, r2],
        issues: r1.issues, wordCount: r1.wordCount, limitations: r1.limitations,
        note: 'Offline estimate: graded on this device by heuristic checks, not by an AI examiner. ' +
          why + ' Add a Gemini API key in AI grading settings for AI grading.' });
    };
    if (!key || !fetchFn) return Promise.resolve(offline('No Gemini API key is set.'));
    return Promise.all([geminiOnce(prompt, settings, fetchFn, 0.2),
                        geminiOnce(prompt, settings, fetchFn, 0.7)])
      .then(function (runs) {
        var h = heuristic();
        return Object.assign(averageRuns(runs[0], runs[1]),
          { source: 'Gemini AI', runs: runs, issues: h.issues, wordCount: h.wordCount,
            limitations: h.limitations });
      })
      .catch(function (err) {
        return offline('AI grading was unavailable (' + (err && err.message) + '), so this is a fallback.');
      });
  }

  return {
    countWords: countWords, splitSentences: splitSentences, roundHalf: roundHalf,
    highlightIssues: highlightIssues, heuristicWriting: heuristicWriting,
    heuristicSpeaking: heuristicSpeaking, averageRuns: averageRuns,
    compareVersions: compareVersions, buildWritingPrompt: buildWritingPrompt,
    buildSpeakingPrompt: buildSpeakingPrompt, parseAIResponse: parseAIResponse,
    gradeWriting: function (o) { return grade('writing', o || {}); },
    gradeSpeaking: function (o) { return grade('speaking', o || {}); }
  };
});
