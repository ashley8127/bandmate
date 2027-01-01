/* BandMate 0.1 frontend — Library / Import / Exam (Reading+Listening) /
   blind marking / review / error notebook + statistics / vocabulary + export.
   Writing & Speaking are separate modules (writing-speaking.js); this file
   only reserves their nav routes and mounts them if present.
   Optional sibling modules are used when available:
     window.Parser    — parse(text, meta) | parseTest | parseImport
     window.Engine    — grade(test, answers) | score | checkAnswers | mark
     window.Exporters — cozyInk/toCozyInk, anki/toAnki, quizlet/toQuizlet (vocab)
   Every adapter validates the result and falls back to the built-in
   implementation below, so the UI runs standalone with demo-data.js. */
(function () {
  'use strict';

  /* ---------------- utilities ---------------- */
  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function uid(p) { return (p || 'id') + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8); }
  function fmtClock(sec) {
    sec = Math.max(0, Math.round(sec));
    var m = Math.floor(sec / 60), s = sec % 60;
    return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
  }
  function fmtDate(ts) {
    if (!ts) return '—';
    var d = new Date(ts);
    return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) + ' ' +
      d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
  }
  function toast(msg) {
    var t = document.createElement('div'); t.className = 'toast'; t.textContent = msg;
    $('#toast-root').appendChild(t);
    setTimeout(function () { t.remove(); }, 3400);
  }
  function debounce(fn, ms) {
    var h; return function () { clearTimeout(h); var a = arguments, self = this;
      h = setTimeout(function () { fn.apply(self, a); }, ms); };
  }
  var TYPE_LABEL = { tfng: 'True / False / Not Given', ynng: 'Yes / No / Not Given',
    mcq: 'Multiple choice', completion: 'Completion', matching: 'Matching', short: 'Short answer' };

  /* ---------------- grading (Engine adapter + fallback) ---------------- */
  function normAns(v) {
    var s = String(v == null ? '' : v).trim().toLowerCase()
      .replace(/[£$€]/g, '').replace(/[.,;:!?'"“”‘’()]/g, '')
      .replace(/\s+/g, ' ').trim();
    if (s === 't') s = 'true'; if (s === 'f') s = 'false';
    if (s === 'ng' || s === 'notgiven') s = 'not given';
    if (s === 'y') s = 'yes'; if (s === 'n') s = 'no';
    return s;
  }
  function isCorrect(given, answer) {
    if (!String(given == null ? '' : given).trim()) return false;
    var g = normAns(given);
    return String(answer == null ? '' : answer).split(/\s*(?:\/|;|\|)\s*/)
      .some(function (alt) { return normAns(alt) === g; });
  }
  function gradeLocal(test, answers) {
    var correct = [], wrong = [];
    test.questions.forEach(function (q) {
      (isCorrect(answers[q.id], q.answer) ? correct : wrong).push(q.id);
    });
    return { score: correct.length, total: test.questions.length, correct: correct, wrong: wrong };
  }
  function grade(test, answers) {
    var E = window.Engine;
    if (E) {
      var fn = E.grade || E.score || E.checkAnswers || E.mark;
      if (typeof fn === 'function') {
        try {
          var r = fn.call(E, test, answers);
          if (r && typeof r.score === 'number' && r.score >= 0 && r.score <= test.questions.length) {
            var correct = r.correct || r.correctIds || null;
            var wrong = r.wrong || r.wrongIds || null;
            if (Array.isArray(r.results)) {
              correct = r.results.filter(function (x) { return x.correct; })
                .map(function (x) { return x.questionId || x.id; });
              wrong = r.results.filter(function (x) { return !x.correct; })
                .map(function (x) { return x.questionId || x.id; });
            }
            if (Array.isArray(correct) && Array.isArray(wrong)) {
              return { score: r.score, total: r.total || test.questions.length, correct: correct, wrong: wrong };
            }
          }
        } catch (e) { /* fall through to local grading */ }
      }
    }
    return gradeLocal(test, answers);
  }
  function bandEstimate(score, total) {
    if (!total) return '—';
    var raw = score / total * 40;
    var table = [[39, '9.0'], [37, '8.5'], [35, '8.0'], [33, '7.5'], [30, '7.0'], [27, '6.5'],
      [23, '6.0'], [19, '5.5'], [15, '5.0'], [13, '4.5'], [10, '4.0']];
    for (var i = 0; i < table.length; i++) if (raw >= table[i][0]) return table[i][1];
    return 'below 4.0';
  }

  /* ---------------- exporters (Exporters adapter + fallback) ---------------- */
  function vocabLine(v, withContext) {
    var back = v.meaning || '';
    if (withContext && v.context) back += (back ? ' — ' : '') + '“' + v.context + '”';
    return [v.word, back];
  }
  var localExporters = {
    cozyink: function (vocab) {
      return vocab.map(function (v) {
        var p = vocabLine(v, false);
        return [p[0], p[1], v.context || ''].join('\t');
      }).join('\n') + '\n';
    },
    anki: function (vocab) {
      var head = '#separator:tab\n#html:false\n#columns:Front\tBack\tTags\n';
      return head + vocab.map(function (v) {
        var p = vocabLine(v, true);
        return [p[0], p[1], 'bandmate'].join('\t');
      }).join('\n') + '\n';
    },
    quizlet: function (vocab) {
      return vocab.map(function (v) { return vocabLine(v, true).join('\t'); }).join('\n') + '\n';
    }
  };
  function exportVocab(kind, vocab) {
    var X = window.Exporters;
    if (X) {
      var names = { cozyink: ['cozyInk', 'toCozyInk', 'exportCozyInk', 'cozyink'],
        anki: ['anki', 'toAnki', 'exportAnki'], quizlet: ['quizlet', 'toQuizlet', 'exportQuizlet'] }[kind] || [];
      for (var i = 0; i < names.length; i++) {
        if (typeof X[names[i]] === 'function') {
          try {
            var r = X[names[i]](vocab);
            if (typeof r === 'string' && r.trim()) return r;
            if (r && typeof r.content === 'string' && r.content.trim()) return r.content;
            if (r && typeof r.text === 'string' && r.text.trim()) return r.text;
          } catch (e) { /* fallback below */ }
        }
      }
    }
    return localExporters[kind](vocab);
  }
  function saveTextFile(name, content) {
    if (window.bandmate && window.bandmate.saveText) {
      return window.bandmate.saveText(name, content).then(function (path) {
        toast(path ? 'Saved to ' + path : 'Export cancelled');
      }).catch(function () { downloadFallback(name, content); });
    }
    downloadFallback(name, content);
    return Promise.resolve();
  }
  function downloadFallback(name, content) {
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([content], { type: 'text/plain;charset=utf-8' }));
    a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
    toast('Downloaded ' + name);
  }

  /* ---------------- fallback import parser ---------------- */
  function parseAnswerKey(text) {
    var map = {};
    if (!text) return map;
    var re = /(\d{1,2})\s*[\.\)\:\-]\s*([^\n;]+)/g, m, found = false;
    while ((m = re.exec(text))) { map[+m[1]] = m[2].trim(); found = true; }
    if (!found) { // inline style: "1 TRUE 2 FALSE 3 B"
      var re2 = /(\d{1,2})\s+(TRUE|FALSE|NOT GIVEN|YES|NO|[A-H])\b/gi;
      while ((m = re2.exec(text))) map[+m[1]] = m[2].toUpperCase();
    }
    return map;
  }
  function inferType(instruction, hasOptions) {
    var s = (instruction || '').toLowerCase();
    if (/true\s*\/\s*false|true.*false.*not given/.test(s)) return 'tfng';
    if (/yes\s*\/\s*no|yes.*no.*not given/.test(s)) return 'ynng';
    if (/matching|which paragraph|headings|choose the correct letter.*list/.test(s)) return 'matching';
    if (/complete|fill in|no more than|one word|two words|three words/.test(s) && !hasOptions) return 'completion';
    if (hasOptions || /choose the correct letter|multiple choice/.test(s)) return 'mcq';
    return 'short';
  }
  function parseLocal(text, meta) {
    var warnings = [];
    var lines = String(text || '').replace(/\r/g, '').split('\n');
    var startIdx = lines.findIndex(function (l) {
      return /^\s*questions?\s+\d+/i.test(l) || /^\s*1[\.\)]\s+\S/.test(l);
    });
    if (startIdx < 0) startIdx = lines.length;
    var headLines = lines.slice(0, startIdx).filter(function (l) { return l.trim(); });
    var passageTitle = meta.title || 'Passage';
    if (headLines.length && headLines[0].length < 90 && !/[.!?]$/.test(headLines[0].trim())) {
      passageTitle = headLines.shift().trim();
    }
    var paragraphs = headLines.join('\n').split(/\n\s*\n/).map(function (p) {
      return p.replace(/\n/g, ' ').trim();
    }).filter(Boolean);
    if (meta.skill === 'reading' && !paragraphs.length) {
      warnings.push('No passage text found before the questions — check the pasted text.');
    }
    var groups = [], questions = [], group = null, q = null;
    function newGroup(instruction) {
      group = { id: uid('g'), passageId: 'p1', instruction: instruction || '', type: null, sharedOptions: [] };
      groups.push(group); q = null;
    }
    newGroup('');
    for (var i = startIdx; i < lines.length; i++) {
      var line = lines[i].trim();
      if (!line) continue;
      var gm = line.match(/^questions?\s+(\d+)\s*[-–—]\s*(\d+)\s*[\.:]?\s*(.*)$/i);
      if (gm) { newGroup(line); continue; }
      var qm = line.match(/^(\d{1,2})[\.\)]\s+(.*)$/);
      var om = line.match(/^([A-H])[\.\)]\s+(.*)$/);
      if (qm && +qm[1] >= 1 && +qm[1] <= 40) {
        q = { id: 'q' + qm[1], number: +qm[1], groupId: group.id, passageId: 'p1',
          type: null, prompt: qm[2].trim(), options: [], answer: '', evidence: '', explanation: '' };
        questions.push(q); continue;
      }
      if (om) {
        var opt = { value: om[1], label: om[2].trim() };
        if (q) q.options.push(opt); else group.sharedOptions.push(opt);
        continue;
      }
      if (q) { q.prompt += ' ' + line; }
      else { group.instruction += (group.instruction ? ' ' : '') + line; }
    }
    var answers = parseAnswerKey(meta.answerKey || '');
    var seen = {};
    questions.forEach(function (qq) {
      var g = groups.filter(function (x) { return x.id === qq.groupId; })[0];
      qq.type = inferType(g ? g.instruction : '', qq.options.length > 0);
      if (qq.type === 'matching' && g && g.sharedOptions.length && !qq.options.length) {
        qq.options = g.sharedOptions.slice();
      }
      if ((qq.type === 'completion' || qq.type === 'short') && qq.prompt.indexOf('____') < 0) {
        qq.prompt += ' ____';
      }
      if (answers[qq.number]) qq.answer = answers[qq.number];
      if (seen[qq.number]) warnings.push('Question ' + qq.number + ' appears more than once.');
      seen[qq.number] = true;
      if (qq.type === 'mcq' && qq.options.length < 2) {
        warnings.push('Question ' + qq.number + ' looks like multiple choice but has ' +
          qq.options.length + ' option(s) — please check.');
      }
      if (qq.type === 'matching' && qq.options.length < 2) {
        warnings.push('Question ' + qq.number + ' is matching but no shared option list was found.');
      }
    });
    groups.forEach(function (g) {
      g.type = inferType(g.instruction, false);
      if (!g.instruction) g.instruction = 'Answer the questions below.';
    });
    var missing = questions.filter(function (qq) { return !qq.answer; })
      .map(function (qq) { return qq.number; });
    if (!questions.length) warnings.push('No numbered questions were recognised. Check the format (e.g. "1. …", "Questions 1–5").');
    if (questions.length && questions.length !== 40) {
      warnings.push('Found ' + questions.length + ' question(s); a full test has 40. That is fine for a partial test.');
    }
    if (missing.length) warnings.push('No answer key entry for question(s): ' + missing.join(', ') +
      '. Fill them in the preview before saving, or those questions cannot be marked.');
    var test = {
      id: uid('test'), title: meta.title || passageTitle, skill: meta.skill,
      minutes: meta.minutes || (meta.skill === 'listening' ? 30 : 60), source: 'imported',
      passages: [{ id: 'p1', title: passageTitle, paragraphs: paragraphs,
        transcript: meta.transcript || '' }],
      groups: groups.filter(function (g) {
        return questions.some(function (qq) { return qq.groupId === g.id; });
      }),
      questions: questions.sort(function (a, b) { return a.number - b.number; })
    };
    return { test: test, warnings: warnings };
  }
  function parseImport(text, meta) {
    var P = window.Parser;
    if (P) {
      var fn = P.parse || P.parseTest || P.parseImport || P.parseText;
      if (typeof fn === 'function') {
        try {
          var r = fn.call(P, text, meta);
          var t = r && (r.test || r);
          if (t && Array.isArray(t.questions) && t.questions.length) {
            return { test: normalizeTest(t, meta), warnings: ((r && r.warnings) || []).map(function (w) { return typeof w === 'string' ? w : (w.message || w.code || String(w)); }) };
          }
        } catch (e) { /* fallback below */ }
      }
    }
    return parseLocal(text, meta);
  }
  var PARSER_TYPE_MAP = { true_false_not_given: 'tfng', yes_no_not_given: 'ynng',
    multiple_choice: 'mcq', gap_fill: 'completion', sentence_completion: 'completion',
    summary_completion: 'completion', note_completion: 'completion', table_completion: 'completion',
    form_completion: 'completion', flow_chart_completion: 'completion',
    matching_headings: 'matching', matching_information: 'matching',
    matching_features: 'matching', matching_sentence_endings: 'matching',
    short_answer: 'short', map_labelling: 'completion', diagram_labelling: 'completion' };
  function normalizeTest(t, meta) {
    meta = meta || {};
    t.id = t.id || uid('test');
    t.title = t.title || meta.title || 'Imported test';
    t.skill = t.skill || meta.skill || 'reading';
    t.minutes = t.minutes || meta.minutes || (t.skill === 'listening' ? 30 : 60);
    t.source = t.source || 'imported';
    var rawPassages = (t.passages && t.passages.length) ? t.passages
      : [{ id: 'p1', title: t.title, paragraphs: t.paragraphs || [], transcript: t.transcript || '' }];
    t.passages = rawPassages.map(function (ps, i) {
      var paras = ps.paragraphs;
      if (!Array.isArray(paras) || !paras.length) {
        var body = ps.body || ps.text || '';
        paras = body ? body.split(/\n\s*\n/).map(function (x) { return x.trim(); }).filter(Boolean) : [];
        if (!paras.length && body) paras = [body];
      }
      return { id: ps.id || ('p' + (i + 1)), title: ps.title || t.title,
        paragraphs: paras, transcript: ps.transcript || (i === 0 ? (meta.transcript || '') : '') };
    });
    // answer key: meta field wins, then parser-embedded key
    var key = {};
    if (t.answerKey && typeof t.answerKey === 'object') {
      var src = t.answerKey.answers || t.answerKey;
      Object.keys(src).forEach(function (k) { key[k] = src[k]; });
    }
    if (meta.answerKey) {
      var parsed = null;
      if (window.Parser && typeof window.Parser.parseAnswerKey === 'function') {
        try { parsed = window.Parser.parseAnswerKey(meta.answerKey); } catch (e) {}
      }
      var mk = parsed ? (parsed.answers || parsed) : parseAnswerKey(meta.answerKey);
      Object.keys(mk || {}).forEach(function (k) { key[k] = mk[k]; });
    }
    var groupChoices = {};
    (t.groups || []).forEach(function (g) {
      var ch = (g.choices && g.choices.length) ? g.choices : g.sharedOptions;
      if (ch && ch.length) groupChoices[g.id] = ch;
    });
    t.groups = (t.groups || []).map(function (g) {
      return { id: g.id, instruction: g.instruction || '', type: PARSER_TYPE_MAP[g.type] || g.type,
        questionNumbers: g.questionNumbers || [], wordLimit: g.wordLimit || null };
    });
    t.questions = t.questions.map(function (q, i) {
      q.number = q.number || i + 1;
      q.id = q.id || 'q' + q.number;
      q.type = PARSER_TYPE_MAP[q.type] || q.type || inferType('', q.options && q.options.length);
      q.prompt = q.prompt || q.text || q.question || '';
      var opts = (q.options && q.options.length) ? q.options : (groupChoices[q.groupId] || []);
      q.options = opts.map(function (o) {
        if (typeof o === 'string') return { value: o, label: o };
        if (o.value != null && o.value !== '') return { value: String(o.value), label: o.label || String(o.value) };
        var label = o.label || '';
        var text = o.text || o.label || '';
        return { value: label || text, label: (label && text && label !== text) ? (label + '  ' + text) : text };
      });
      if (q.answer == null || q.answer === '') q.answer = key[q.number] == null ? '' : key[q.number];
      q.answer = String(q.answer == null ? '' : q.answer);
      return q;
    }).sort(function (a, b) { return a.number - b.number; });
    return t;
  }
  /* Best-effort text extraction from a PDF file (uncompressed + FlateDecode
     streams). Scanned/image PDFs yield little text and produce a warning. */
  function pdfTextFromBytes(bytes) {
    var s = '';
    for (var i = 0; i < bytes.length; i += 8192) {
      s += String.fromCharCode.apply(null, bytes.subarray(i, i + 8192));
    }
    var out = [];
    var re = /\((?:\\.|[^()\\])*\)\s*Tj|\[(?:[^\]])*\]\s*TJ/g, m;
    while ((m = re.exec(s))) {
      var parts = m[0].match(/\((?:\\.|[^()\\])*\)/g) || [];
      out.push(parts.map(function (p) {
        return p.slice(1, -1).replace(/\\([()\\])/g, '$1').replace(/\\n/g, '\n');
      }).join(''));
    }
    return out.join('\n');
  }
  function extractPdfText(file) {
    return file.arrayBuffer().then(function (buf) {
      var bytes = new Uint8Array(buf);
      var direct = pdfTextFromBytes(bytes);
      if (direct.replace(/\s/g, '').length > 200) return direct;
      if (typeof DecompressionStream === 'undefined') return direct;
      var latin = '';
      for (var i = 0; i < bytes.length; i += 8192) {
        latin += String.fromCharCode.apply(null, bytes.subarray(i, i + 8192));
      }
      var jobs = [], idx = 0;
      while (true) {
        var a = latin.indexOf('stream', idx); if (a < 0) break;
        var b = latin.indexOf('endstream', a); if (b < 0) break;
        var start = a + 6;
        if (latin[start] === '\r') start++;
        if (latin[start] === '\n') start++;
        var slice = bytes.subarray(start, b);
        idx = b + 9;
        ['deflate', 'deflate-raw'].forEach(function (fmt) {
          jobs.push(new Response(new Blob([slice]).stream()
            .pipeThrough(new DecompressionStream(fmt))).arrayBuffer()
            .then(function (ab) { return pdfTextFromBytes(new Uint8Array(ab)); })
            .catch(function () { return ''; }));
        });
      }
      return Promise.all(jobs).then(function (parts) {
        var joined = parts.filter(Boolean).join('\n');
        return joined.replace(/\s/g, '').length > direct.replace(/\s/g, '').length ? joined : direct;
      });
    });
  }

  /* ---------------- state ---------------- */
  var LS_KEY = 'bandmate-data-v1';
  var state = { importedTests: [], attempts: [], vocab: [], errors: [],
    settings: { font: 'm', theme: 'white', volume: 0.8 } };
  var route = { name: 'library', attemptId: null };
  var audioUrls = {}; // testId -> object URL (session only, not persisted)
  var importDraft = null; // {test, warnings}

  function allTests() {
    var demo = (window.BandMateDemo || []).map(function (t) { return normalizeTest(JSON.parse(JSON.stringify(t))); });
    var byId = {};
    demo.concat(state.importedTests).forEach(function (t) { byId[t.id] = t; });
    return Object.keys(byId).map(function (k) { return byId[k]; });
  }
  function getTest(id) {
    return allTests().filter(function (t) { return t.id === id; })[0] || null;
  }
  function getAttempt(id) {
    return state.attempts.filter(function (a) { return a.id === id; })[0] || null;
  }
  var saveState = debounce(function () {
    try { localStorage.setItem(LS_KEY, JSON.stringify(state)); } catch (e) {}
    if (window.bandmate && window.bandmate.save) {
      window.bandmate.save(JSON.parse(JSON.stringify(state))).catch(function () {});
    }
    var el = $('#saved-indicator');
    if (el) el.textContent = 'Saved ' + new Date().toLocaleTimeString(undefined,
      { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  }, 350);
  function loadState() {
    var fromLs = null;
    try { fromLs = JSON.parse(localStorage.getItem(LS_KEY) || 'null'); } catch (e) {}
    var apply = function (data) {
      if (data && typeof data === 'object') {
        state.importedTests = data.importedTests || [];
        state.attempts = data.attempts || [];
        state.vocab = data.vocab || [];
        state.errors = data.errors || [];
        state.settings = Object.assign(state.settings, data.settings || {});
        state.writingSpeaking = data.writingSpeaking || state.writingSpeaking || {};
      }
      render();
    };
    if (window.bandmate && window.bandmate.load) {
      window.bandmate.load().then(function (data) { apply(data || fromLs); })
        .catch(function () { apply(fromLs); });
    } else apply(fromLs);
  }

  /* ---------------- modal helpers ---------------- */
  function openModal(html, wide) {
    $('#modal-root').innerHTML = '<div class="modal-back"><div class="modal' +
      (wide ? ' wide' : '') + '" role="dialog" aria-modal="true">' + html + '</div></div>';
    $('.modal-back').addEventListener('mousedown', function (e) {
      if (e.target === this) closeModal();
    });
  }
  function closeModal() { $('#modal-root').innerHTML = ''; }
  function confirmModal(title, body, okLabel, danger) {
    return new Promise(function (resolve) {
      openModal('<h2>' + esc(title) + '</h2><p>' + body + '</p>' +
        '<div class="row" style="justify-content:flex-end;margin-top:18px">' +
        '<button class="btn ghost" id="cm-cancel">Cancel</button>' +
        '<button class="btn' + (danger ? ' danger' : '') + '" id="cm-ok">' + esc(okLabel) + '</button></div>');
      $('#cm-cancel').onclick = function () { closeModal(); resolve(false); };
      $('#cm-ok').onclick = function () { closeModal(); resolve(true); };
    });
  }
  function showMenu(x, y, items) {
    var root = $('#menu-root');
    root.innerHTML = '<div class="ctx-menu" style="left:' + Math.min(x, innerWidth - 230) +
      'px;top:' + Math.min(y, innerHeight - items.length * 38 - 20) + 'px">' +
      items.map(function (it, i) {
        return it === '-' ? '<hr>' : '<button data-i="' + i + '"' +
          (it.disabled ? ' disabled' : '') + '>' + esc(it.label) + '</button>';
      }).join('') + '</div>';
    $$('.ctx-menu button').forEach(function (b) {
      b.onclick = function () { hideMenu(); var it = items[+b.dataset.i]; if (it && it.fn) it.fn(); };
    });
    setTimeout(function () {
      document.addEventListener('mousedown', function h(e) {
        if (!e.target.closest('.ctx-menu')) { hideMenu(); document.removeEventListener('mousedown', h); }
      });
    }, 0);
  }
  function hideMenu() { $('#menu-root').innerHTML = ''; }

  /* ---------------- shell / navigation ---------------- */
  var NAV = [['library', 'Library'], ['import', 'Import'], ['errors', 'Error Notebook'],
    ['vocab', 'Vocabulary'], ['writing', 'Writing'], ['speaking', 'Speaking'], ['settings', 'Settings']];
  function shellHtml(inner) {
    var due = state.errors.filter(function (e) { return !e.resolved && e.due <= Date.now(); }).length;
    return '<div class="topnav"><div class="topnav-in">' +
      '<div class="logo">Band<span class="dot">Mate</span></div>' +
      '<nav class="navlinks">' + NAV.map(function (n) {
        return '<button data-nav="' + n[0] + '"' +
          (route.name === n[0] ? ' class="active"' : '') + '>' + n[1] +
          (n[0] === 'errors' && due ? ' (' + due + ' due)' : '') + '</button>';
      }).join('') + '</nav><div class="spacer"></div>' +
      '<span class="badge grey">0.1</span></div></div>' +
      '<div class="shell">' + inner + '</div>';
  }
  function bindNav() {
    $$('[data-nav]').forEach(function (b) {
      b.onclick = function () { route = { name: b.dataset.nav, attemptId: null }; render(); };
    });
  }
  function render() {
    stopExamTimers();
    var app = $('#app');
    if (route.name === 'exam') { renderExam(); return; }
    var html;
    if (route.name === 'import') html = importHtml();
    else if (route.name === 'result') html = resultHtml();
    else if (route.name === 'review') html = reviewHtml();
    else if (route.name === 'errors') html = errorsHtml();
    else if (route.name === 'vocab') html = vocabHtml();
    else if (route.name === 'writing' || route.name === 'speaking') html = placeholderHtml(route.name);
    else if (route.name === 'settings') html = settingsHtml();
    else html = libraryHtml();
    app.innerHTML = shellHtml(html);
    bindNav();
    ({ library: bindLibrary, import: bindImport, result: bindResult, review: bindReview,
       errors: bindErrors, vocab: bindVocab }[route.name] || function () {})();
    if (route.name === 'writing' || route.name === 'speaking') mountWritingSpeaking(route.name);
    if (route.name === 'settings' && window.BandMateUpdateUI) { var ue = $('#update-settings'); if (ue) window.BandMateUpdateUI.mount(ue); }
    window.scrollTo(0, 0);
  }
  function settingsHtml() {
    return '<div class="hero"><h1>Settings</h1><p class="muted">App updates come from the BandMate GitHub repo. Your tests, attempts, error notebook and vocabulary are kept when updating.</p></div>' +
      '<div class="card"><h3>Software update</h3><div id="update-settings"></div></div>' +
      '<div class="card" style="margin-top:16px"><h3>About</h3><p class="muted small">BandMate 0.1 — IELTS computer-test practice. Writing/Speaking AI grading uses your own Gemini key if you add one in those screens; otherwise it shows an offline estimate.</p></div>';
  }
  function placeholderHtml(kind) {
    return '<div class="hero"><h1>' + (kind === 'writing' ? 'Writing' : 'Speaking') + '</h1>' +
      '<p class="muted">This module is being built separately and will appear here.</p></div>' +
      '<div class="card empty" id="ws-mount">Coming in BandMate 0.1 — ' +
      (kind === 'writing'
        ? 'Task 1 &amp; Task 2 with word count and AI feedback per criterion.'
        : 'Part 1 / 2 / 3 recording practice with cue-card timing.') + '</div>';
  }
  function mountWritingSpeaking(kind) {
    var mod = window.BandMateWritingSpeaking || window.WritingSpeaking;
    var el = $('#ws-mount');
    if (mod && el && typeof mod.mount === 'function') {
      try {
        el.className = ''; el.innerHTML = '';
        mod.mount(el, { kind: kind, state: state, save: saveState, toast: toast });
      } catch (e) { el.textContent = 'The ' + kind + ' module failed to load.'; }
    }
  }

  /* ---------------- library ---------------- */
  function bestScore(testId) {
    var done = state.attempts.filter(function (a) { return a.testId === testId && a.finished; });
    if (!done.length) return null;
    return done.reduce(function (best, a) {
      return (!best || a.score / a.total > best.score / best.total) ? a : best;
    }, null);
  }
  function libraryHtml() {
    var tests = allTests();
    var done = state.attempts.filter(function (a) { return a.finished; });
    var avg = done.length ? Math.round(done.reduce(function (s, a) {
      return s + a.score / a.total * 100; }, 0) / done.length) : null;
    var due = state.errors.filter(function (e) { return !e.resolved && e.due <= Date.now(); }).length;
    var cards = tests.map(function (t) {
      var best = bestScore(t.id);
      var inProg = state.attempts.filter(function (a) {
        return a.testId === t.id && !a.finished; })[0];
      return '<div class="card test-card"><div class="row">' +
        '<span class="badge' + (t.skill === 'listening' ? ' amber' : '') + '">' +
        (t.skill === 'listening' ? 'Listening' : 'Reading') + '</span>' +
        (t.source === 'demo' ? '<span class="badge grey">Demo</span>' : '') +
        '<span class="spacer"></span><span class="muted small">' + t.questions.length +
        ' questions · ' + t.minutes + ' min</span></div>' +
        '<h3>' + esc(t.title) + '</h3>' +
        '<div class="muted small">' + (best
          ? 'Best: <b>' + best.score + '/' + best.total + '</b> (band ≈ ' +
            bandEstimate(best.score, best.total) + ')'
          : 'Not attempted yet') + '</div>' +
        '<div class="row" style="margin-top:auto">' +
        (inProg
          ? '<button class="btn" data-resume="' + inProg.id + '">Resume test</button>' +
            '<button class="btn ghost small" data-discard="' + inProg.id + '">Discard</button>'
          : '<button class="btn" data-start="' + t.id + '">Start test</button>') +
        (t.source !== 'demo'
          ? '<button class="btn ghost small" data-del-test="' + t.id + '">Delete</button>' : '') +
        '</div></div>';
    }).join('');
    var history = done.slice().reverse().slice(0, 8).map(function (a) {
      var t = getTest(a.testId);
      return '<tr><td>' + fmtDate(a.finishedAt) + '</td><td>' + esc(t ? t.title : a.testId) +
        '</td><td><b>' + a.score + '/' + a.total + '</b></td><td>≈ ' +
        bandEstimate(a.score, a.total) + '</td>' +
        '<td class="row"><button class="btn secondary small" data-result="' + a.id + '">Result</button>' +
        (a.revealed ? '<button class="btn ghost small" data-review="' + a.id + '">Review</button>' : '') + '</td></tr>';
    }).join('');
    return '<div class="hero"><h1>Your test library</h1>' +
      '<p class="muted">Computer-test conditions: timer, highlights, notes and Review marks — ' +
      'answers are only revealed when you choose to open them.</p></div>' +
      '<div class="stat-strip">' +
      '<div class="card"><div class="stat-num">' + tests.length + '</div><div class="muted small">Tests in library</div></div>' +
      '<div class="card"><div class="stat-num">' + done.length + '</div><div class="muted small">Tests completed</div></div>' +
      '<div class="card"><div class="stat-num">' + (avg == null ? '—' : avg + '%') + '</div><div class="muted small">Average score</div></div>' +
      '<div class="card"><div class="stat-num">' + due + '</div><div class="muted small">Error-notebook questions due</div></div>' +
      '<div class="card"><div class="stat-num">' + state.vocab.length + '</div><div class="muted small">Saved words</div></div>' +
      '</div><div class="grid">' + cards + '</div>' +
      '<div class="grid" style="margin-top:16px">' +
      '<div class="card test-card"><span class="badge">Writing</span><h3>Writing practice</h3>' +
      '<p class="muted small">Task 1 &amp; Task 2 — arriving with the Writing module.</p>' +
      '<div><button class="btn secondary" data-nav="writing">Open Writing</button></div></div>' +
      '<div class="card test-card"><span class="badge amber">Speaking</span><h3>Speaking practice</h3>' +
      '<p class="muted small">Part 1 / 2 / 3 recording — arriving with the Speaking module.</p>' +
      '<div><button class="btn secondary" data-nav="speaking">Open Speaking</button></div></div></div>' +
      (history ? '<h2 style="margin:30px 0 10px">Recent attempts</h2><div class="card">' +
        '<table class="plain"><tr><th>Date</th><th>Test</th><th>Score</th><th>Band est.</th><th></th></tr>' +
        history + '</table></div>' : '');
  }
  function bindLibrary() {
    bindNav();
    $$('[data-start]').forEach(function (b) { b.onclick = function () { startExam(getTest(b.dataset.start)); }; });
    $$('[data-resume]').forEach(function (b) {
      b.onclick = function () { resumeExam(getAttempt(b.dataset.resume)); };
    });
    $$('[data-discard]').forEach(function (b) {
      b.onclick = function () {
        confirmModal('Discard this attempt?', 'Your answers in the unfinished test will be deleted.',
          'Discard', true).then(function (ok) {
          if (!ok) return;
          state.attempts = state.attempts.filter(function (a) { return a.id !== b.dataset.discard; });
          saveState(); render();
        });
      };
    });
    $$('[data-del-test]').forEach(function (b) {
      b.onclick = function () {
        confirmModal('Delete this test?', 'The imported test will be removed from your library. ' +
          'Past attempts stay in your history.', 'Delete', true).then(function (ok) {
          if (!ok) return;
          state.importedTests = state.importedTests.filter(function (t) { return t.id !== b.dataset.delTest; });
          saveState(); render();
        });
      };
    });
    $$('[data-result]').forEach(function (b) {
      b.onclick = function () { route = { name: 'result', attemptId: b.dataset.result }; render(); };
    });
    $$('[data-review]').forEach(function (b) {
      b.onclick = function () { route = { name: 'review', attemptId: b.dataset.review }; render(); };
    });
  }

  /* ---------------- import ---------------- */
  function importHtml() {
    var preview = '';
    if (importDraft) {
      var t = importDraft.test;
      preview = '<div class="card" style="margin-top:18px"><h2>Preview — check before saving</h2>' +
        (importDraft.warnings.length
          ? '<div class="warn-list"><b>Please check:</b><ul>' +
            importDraft.warnings.map(function (w) { return '<li>' + esc(w) + '</li>'; }).join('') +
            '</ul></div>'
          : '<div class="ok-list">Everything parsed cleanly.</div>') +
        '<p class="muted small">' + t.passages.length + ' passage/section · ' + t.groups.length +
        ' question group(s) · ' + t.questions.length + ' question(s). ' +
        'Edit any prompt, type or answer below, then save. Answers stay hidden during the test.</p>' +
        '<div class="field"><label>Test title</label>' +
        '<input type="text" id="imp-title" value="' + esc(t.title) + '"></div>' +
        (t.passages[0] && t.passages[0].paragraphs.length
          ? '<details><summary><b>Passage text (' + t.passages[0].paragraphs.length +
            ' paragraphs)</b></summary><div class="transcript-box" style="margin-top:8px">' +
            t.passages[0].paragraphs.map(esc).join('\n\n') + '</div></details>' : '') +
        '<table class="plain" id="imp-table"><tr><th style="width:44px">#</th><th>Question</th>' +
        '<th style="width:170px">Type</th><th style="width:150px">Answer</th><th style="width:44px"></th></tr>' +
        t.questions.map(function (q) {
          return '<tr data-qid="' + q.id + '"><td><b>' + q.number + '</b></td>' +
            '<td><input type="text" class="imp-prompt" value="' + esc(q.prompt) +
            '" style="width:100%;padding:7px 9px;border:1.5px solid var(--border);border-radius:8px">' +
            (q.options.length ? '<div class="tiny muted">' + q.options.map(function (o) {
              return esc(o.value) + '. ' + esc(o.label); }).join(' &nbsp; ') + '</div>' : '') + '</td>' +
            '<td><select class="imp-type" style="width:100%;padding:7px;border:1.5px solid var(--border);border-radius:8px">' +
            Object.keys(TYPE_LABEL).map(function (k) {
              return '<option value="' + k + '"' + (q.type === k ? ' selected' : '') + '>' +
                TYPE_LABEL[k] + '</option>';
            }).join('') + '</select></td>' +
            '<td><input type="text" class="imp-answer" value="' + esc(q.answer) +
            '" placeholder="answer" style="width:100%;padding:7px 9px;border:1.5px solid ' +
            (q.answer ? 'var(--border)' : '#e0a458') + ';border-radius:8px"></td>' +
            '<td><button class="btn ghost small imp-del" title="Remove question">✕</button></td></tr>';
        }).join('') + '</table>' +
        '<div class="row" style="margin-top:16px;justify-content:flex-end">' +
        '<button class="btn ghost" id="imp-cancel">Discard preview</button>' +
        '<button class="btn" id="imp-save">Save to library</button></div></div>';
    }
    return '<div class="hero"><h1>Import a test</h1>' +
      '<p class="muted">Paste the test text (or choose a .txt / text-based .pdf file), add the ' +
      'answer key, and BandMate will split it into passage, question groups and questions. ' +
      'You check the preview before anything is saved.</p></div>' +
      '<div class="card"><div class="two-col"><div>' +
      '<div class="field"><label>Title</label><input type="text" id="imp-new-title" ' +
      'placeholder="e.g. Cambridge 18 — Reading Test 2"></div>' +
      '<div class="row"><div class="field" style="flex:1"><label>Skill</label>' +
      '<select id="imp-skill"><option value="reading">Reading</option>' +
      '<option value="listening">Listening</option></select></div>' +
      '<div class="field" style="width:130px"><label>Time (minutes)</label>' +
      '<input type="number" id="imp-minutes" value="60" min="1" max="180"></div></div>' +
      '<div class="field"><label>Test file (.txt, .md or text PDF)</label>' +
      '<input type="file" id="imp-file" accept=".txt,.md,.pdf,text/plain,application/pdf"></div>' +
      '<div class="field"><label>Listening audio file (optional, this session)</label>' +
      '<input type="file" id="imp-audio" accept="audio/*">' +
      '<div class="tiny muted">Audio plays once in the test, with no pause or rewind. ' +
      'Without an audio file, BandMate reads the transcript aloud.</div></div></div><div>' +
      '<div class="field"><label>Answer key (one per line, e.g. “1. TRUE”)</label>' +
      '<textarea id="imp-answers" placeholder="1. TRUE&#10;2. FALSE&#10;3. B"></textarea></div>' +
      '<div class="field"><label>Transcript (Listening, optional)</label>' +
      '<textarea id="imp-transcript" placeholder="Paste the transcript for review and read-aloud fallback"></textarea></div>' +
      '</div></div>' +
      '<div class="field"><label>Test text</label>' +
      '<textarea id="imp-text" class="tall" placeholder="Paste the passage and questions here…&#10;&#10;Questions 1–4&#10;Do the following statements agree…&#10;1. …"></textarea></div>' +
      '<div class="row"><button class="btn" id="imp-parse">Parse &amp; preview</button>' +
      '<span class="muted small" id="imp-status"></span></div></div>' + preview;
  }
  function bindImport() {
    var pendingAudio = null;
    $('#imp-skill').onchange = function () {
      $('#imp-minutes').value = this.value === 'listening' ? 30 : 60;
    };
    $('#imp-file').onchange = function () {
      var f = this.files[0]; if (!f) return;
      var status = $('#imp-status'); status.textContent = 'Reading ' + f.name + '…';
      var done = function (text) {
        $('#imp-text').value = text;
        if (!$('#imp-new-title').value) $('#imp-new-title').value = f.name.replace(/\.[^.]+$/, '');
        status.textContent = text.replace(/\s/g, '').length < 200
          ? 'Very little text could be extracted — this may be a scanned PDF (OCR is not available yet). Paste the text manually instead.'
          : 'Loaded ' + f.name + ' (' + text.length.toLocaleString() + ' characters). Now parse & preview.';
      };
      if (/\.pdf$/i.test(f.name)) extractPdfText(f).then(done).catch(function () {
        status.textContent = 'Could not read that PDF. Paste the text manually instead.';
      });
      else f.text().then(done);
    };
    $('#imp-audio').onchange = function () {
      if (this.files[0]) { pendingAudio = URL.createObjectURL(this.files[0]);
        $('#imp-status').textContent = 'Audio attached for this session.'; }
    };
    $('#imp-parse').onclick = function () {
      var text = $('#imp-text').value.trim();
      if (!text) { toast('Paste the test text or choose a file first'); return; }
      importDraft = parseImport(text, {
        title: $('#imp-new-title').value.trim(),
        skill: $('#imp-skill').value,
        minutes: Math.max(1, +$('#imp-minutes').value || 60),
        answerKey: $('#imp-answers').value,
        transcript: $('#imp-transcript').value.trim()
      });
      importDraft.audioUrl = pendingAudio;
      render();
      var card = $('#imp-table'); if (card) card.scrollIntoView({ behavior: 'smooth' });
    };
    if (!importDraft) return;
    $('#imp-cancel').onclick = function () { importDraft = null; render(); };
    $$('.imp-del').forEach(function (b) {
      b.onclick = function () {
        var qid = b.closest('tr').dataset.qid;
        importDraft.test.questions = importDraft.test.questions.filter(function (q) { return q.id !== qid; });
        render();
      };
    });
    $('#imp-save').onclick = function () {
      var t = importDraft.test;
      t.title = $('#imp-title').value.trim() || t.title;
      $$('#imp-table tr[data-qid]').forEach(function (row) {
        var q = t.questions.filter(function (x) { return x.id === row.dataset.qid; })[0];
        if (!q) return;
        q.prompt = $('.imp-prompt', row).value;
        q.type = $('.imp-type', row).value;
        q.answer = $('.imp-answer', row).value.trim();
        if ((q.type === 'completion' || q.type === 'short') && q.prompt.indexOf('____') < 0) {
          q.prompt += ' ____';
        }
      });
      if (!t.questions.length) { toast('No questions to save'); return; }
      var noAns = t.questions.filter(function (q) { return !q.answer; }).length;
      var save = function () {
        state.importedTests = state.importedTests.filter(function (x) { return x.id !== t.id; });
        state.importedTests.push(JSON.parse(JSON.stringify(t)));
        if (importDraft.audioUrl) audioUrls[t.id] = importDraft.audioUrl;
        importDraft = null; saveState();
        route = { name: 'library', attemptId: null }; render();
        toast('Saved “' + t.title + '” to your library');
      };
      if (noAns) {
        confirmModal('Save without all answers?',
          noAns + ' question(s) have no answer yet, so they will always be marked wrong. Save anyway?',
          'Save anyway').then(function (ok) { if (ok) save(); });
      } else save();
    };
  }

  /* ---------------- question rendering (shared) ---------------- */
  function questionOptions(q, test) {
    if (q.type === 'tfng') return ['TRUE', 'FALSE', 'NOT GIVEN'].map(function (v) { return { value: v, label: v }; });
    if (q.type === 'ynng') return ['YES', 'NO', 'NOT GIVEN'].map(function (v) { return { value: v, label: v }; });
    if (q.options && q.options.length) return q.options;
    var g = test && test.groups.filter(function (x) { return x.id === q.groupId; })[0];
    return (g && g.sharedOptions) || [];
  }
  function questionHtml(q, test, opts) {
    opts = opts || {};
    var name = (opts.prefix || 'q') + '-' + q.id;
    var value = opts.value == null ? '' : String(opts.value);
    var dis = opts.disabled ? ' disabled' : '';
    var body = '';
    if (q.type === 'completion' || q.type === 'short') {
      var input = '<input type="text" class="gap" name="' + name + '" data-qid="' + q.id +
        '" value="' + esc(value) + '" autocomplete="off" spellcheck="false"' + dis +
        ' aria-label="Answer for question ' + q.number + '">';
      var prompt = esc(q.prompt);
      body = prompt.indexOf('____') >= 0 ? prompt.replace('____', input)
        : prompt + ' ' + input;
      return '<div class="q-block" data-qblock="' + q.id + '"><span class="q-num">' +
        q.number + '</span>' + body + '</div>';
    }
    if (q.type === 'matching') {
      var optsList = questionOptions(q, test);
      body = '<div style="margin:8px 0 2px 30px"><select class="match" name="' + name +
        '" data-qid="' + q.id + '"' + dis + ' aria-label="Answer for question ' + q.number + '">' +
        '<option value="">— choose —</option>' + optsList.map(function (o) {
          return '<option value="' + esc(o.value) + '"' +
            (value === String(o.value) ? ' selected' : '') + '>' +
            esc(o.value) + (o.label && o.label !== o.value ? ' — ' + esc(o.label) : '') + '</option>';
        }).join('') + '</select></div>';
      return '<div class="q-block" data-qblock="' + q.id + '"><span class="q-num">' +
        q.number + '</span>' + esc(q.prompt) + body + '</div>';
    }
    body = questionOptions(q, test).map(function (o) {
      return '<label class="opt"><input type="radio" name="' + name + '" data-qid="' + q.id +
        '" value="' + esc(o.value) + '"' + (value === String(o.value) ? ' checked' : '') + dis + '>' +
        (q.type === 'mcq' || q.type === 'matching'
          ? '<span class="letter">' + esc(o.value) + '</span>' : '') +
        '<span>' + esc(o.label) + '</span></label>';
    }).join('');
    return '<div class="q-block" data-qblock="' + q.id + '"><span class="q-num">' +
      q.number + '</span>' + esc(q.prompt) + '<div style="margin-left:22px">' + body + '</div></div>';
  }
  function questionsPaneHtml(test, answers, prefix) {
    var html = '', lastGroup = null;
    test.questions.forEach(function (q) {
      if (q.groupId !== lastGroup) {
        lastGroup = q.groupId;
        var g = test.groups.filter(function (x) { return x.id === q.groupId; })[0];
        if (g) {
          html += '<div class="group-instruction">' + esc(g.instruction);
          if (g.sharedOptions && g.sharedOptions.length && q.type === 'matching') {
            html += '<ol class="shared-opts" style="list-style:none">' + g.sharedOptions.map(function (o) {
              return '<li><b>' + esc(o.value) + '</b>&nbsp;&nbsp;' + esc(o.label) + '</li>';
            }).join('') + '</ol>';
          }
          html += '</div>';
        }
      }
      html += questionHtml(q, test, { prefix: prefix, value: answers[q.id] });
    });
    return html;
  }
  function passageHtml(test) {
    return test.passages.map(function (p) {
      return '<h2>' + esc(p.title) + '</h2>' + (p.paragraphs || []).map(function (para, i) {
        return '<p><span class="para-letter">' + String.fromCharCode(65 + i) + '</span>' +
          esc(para) + '</p>';
      }).join('');
    }).join('');
  }

  /* ---------------- exam ---------------- */
  var EX = null; // {test, attempt, timerId, audio, utterances, phase, elapsedAudio}
  function stopExamTimers() {
    if (EX && EX.timerId) { clearInterval(EX.timerId); EX.timerId = null; }
    if (EX && EX.audio) { try { EX.audio.pause(); } catch (e) {} EX.audio = null; }
    if (window.speechSynthesis && EX && EX.speaking) { speechSynthesis.cancel(); EX.speaking = false; }
  }
  function startExam(test) {
    if (!test) return;
    var attempt = {
      id: uid('att'), testId: test.id, skill: test.skill, startedAt: Date.now(),
      finished: false, finishedAt: null, answers: {}, review: {}, confidence: {},
      timePerQ: {}, changes: [], notes: {}, highlightsHtml: {},
      currentQ: test.questions[0] && test.questions[0].id,
      secondsLeft: test.minutes * 60, phase: test.skill === 'listening' ? 'ready' : 'running',
      score: null, total: test.questions.length, correct: [], wrong: [], redo: null, revealed: false
    };
    state.attempts.push(attempt); saveState();
    EX = { test: test, attempt: attempt };
    route = { name: 'exam', attemptId: attempt.id };
    render();
  }
  function resumeExam(attempt) {
    if (!attempt) return;
    var test = getTest(attempt.testId);
    if (!test) { toast('That test is no longer in your library'); return; }
    if (attempt.phase === 'playing') attempt.phase = 'ready'; // audio restarts on resume
    EX = { test: test, attempt: attempt };
    route = { name: 'exam', attemptId: attempt.id };
    render();
  }
  function renderExam() {
    var test = EX.test, a = EX.attempt, s = state.settings;
    var isListening = test.skill === 'listening';
    var main;
    if (isListening) {
      main = '<div class="exam-pane single questions" id="pane-questions">' +
        '<div class="audio-bar"><span style="font-size:22px">🎧</span>' +
        '<div style="flex:1"><b id="audio-status">' +
        (a.phase === 'ready' ? 'The recording plays once. You cannot pause or rewind it.'
          : a.phase === 'checking' ? 'Recording finished — check your answers.'
          : 'Recording playing…') + '</b>' +
        '<div class="track" style="margin-top:8px"><div id="audio-progress"></div></div></div>' +
        (a.phase === 'ready'
          ? '<button class="finish-btn" id="audio-start">▶ Start recording</button>' : '') +
        '</div>' +
        (a.phase === 'checking'
          ? '<div class="checking-banner">You now have 2 minutes to check your answers. ' +
            'The test will be submitted automatically when the time runs out.</div>' : '') +
        questionsPaneHtml(test, a.answers, 'exam') + '</div>';
    } else {
      main = '<div class="exam-pane passage" id="pane-passage">' + passageHtml(test) + '</div>' +
        '<div class="exam-pane questions" id="pane-questions">' +
        questionsPaneHtml(test, a.answers, 'exam') + '</div>';
    }
    $('#app').innerHTML =
      '<div class="exam font-' + s.font + ' theme-' + s.theme + '" id="exam-root">' +
      '<div class="exam-top"><div class="who"><b>BandMate</b><br>' +
      esc(isListening ? 'Listening' : 'Reading') + ' · ' + esc(test.title) + '</div>' +
      '<div class="exam-timer" id="exam-timer">' +
      (isListening && a.phase === 'ready' ? '--:--' : fmtClock(a.secondsLeft)) + '</div>' +
      '<div class="exam-tools">' +
      (isListening ? '<label class="small" title="Volume">🔊 <input type="range" id="vol" ' +
        'min="0" max="1" step="0.05" value="' + s.volume + '" aria-label="Volume"></label>' : '') +
      '<button id="tool-settings">⚙ Settings</button>' +
      '<button id="tool-hide">Hide</button>' +
      '<button id="tool-help">? Help</button></div></div>' +
      '<div class="exam-sub"><span id="answered-count"></span>' +
      '<span class="muted">Select text and right-click to highlight or add a note. ' +
      'Dictionary, saving words and pausing are locked during the test.</span>' +
      '<span class="spacer"></span><span class="muted" id="saved-indicator"></span>' +
      '<button class="btn ghost small" id="exam-quit">Quit test</button></div>' +
      '<div class="exam-main" id="exam-main">' + main + '</div>' +
      '<div class="exam-bottom">' +
      '<button class="review-btn" id="btn-review" title="Mark this question to review">⚑ Review</button>' +
      '<button class="conf-btn" id="btn-sure" title="I am sure about this answer">Sure</button>' +
      '<button class="conf-btn" id="btn-guess" title="I am guessing this answer">Guess</button>' +
      '<div class="qnav" id="qnav">' + test.questions.map(function (q) {
        return '<button data-qnav="' + q.id + '" title="Question ' + q.number + '">' +
          q.number + '</button>';
      }).join('') + '</div>' +
      '<button class="arrow-btn" id="btn-prev" aria-label="Previous question">‹</button>' +
      '<button class="arrow-btn" id="btn-next" aria-label="Next question">›</button>' +
      '<button class="finish-btn" id="btn-finish">Finish test</button>' +
      '</div></div>';
    // restore highlights/notes snapshot
    ['passage', 'questions'].forEach(function (pane) {
      var el = $('#pane-' + pane);
      if (el && a.highlightsHtml[pane]) {
        if (pane === 'questions') {
          // only the question blocks were snapshotted; keep the audio bar fresh
          var tmp = document.createElement('div'); tmp.innerHTML = a.highlightsHtml[pane];
          $$('.q-block,.group-instruction', el).forEach(function (n) { n.remove(); });
          while (tmp.firstChild) el.appendChild(tmp.firstChild);
          applyAnswersToDom(a);
        } else el.innerHTML = a.highlightsHtml[pane];
      }
    });
    bindExam();
    updateExamChrome();
    startExamTimer();
  }
  function applyAnswersToDom(a) {
    $$('#pane-questions [data-qid]').forEach(function (input) {
      var v = a.answers[input.dataset.qid];
      if (input.type === 'radio') input.checked = String(v == null ? '' : v) === input.value;
      else input.value = v == null ? '' : v;
    });
  }
  function snapshotHighlights() {
    var a = EX.attempt;
    var p = $('#pane-passage'); if (p) a.highlightsHtml.passage = p.innerHTML;
    var q = $('#pane-questions');
    if (q) {
      var clone = q.cloneNode(true);
      $$('.audio-bar,.checking-banner', clone).forEach(function (n) { n.remove(); });
      a.highlightsHtml.questions = clone.innerHTML;
    }
    saveState();
  }
  function currentQuestion() {
    return EX.test.questions.filter(function (q) { return q.id === EX.attempt.currentQ; })[0]
      || EX.test.questions[0];
  }
  function setCurrent(qid, scroll) {
    EX.attempt.currentQ = qid;
    updateExamChrome();
    if (scroll) {
      var block = $('[data-qblock="' + qid + '"]');
      if (block) block.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }
  function updateExamChrome() {
    if (!EX) return;
    var a = EX.attempt, test = EX.test;
    var answered = test.questions.filter(function (q) {
      return String(a.answers[q.id] == null ? '' : a.answers[q.id]).trim();
    }).length;
    var ac = $('#answered-count');
    if (ac) ac.innerHTML = '<b>' + answered + ' / ' + test.questions.length + '</b> answered';
    $$('#qnav button').forEach(function (b) {
      var qid = b.dataset.qnav;
      b.className = [
        String(a.answers[qid] == null ? '' : a.answers[qid]).trim() ? 'answered' : '',
        a.review[qid] ? 'review' : '',
        a.currentQ === qid ? 'current' : ''
      ].join(' ').trim();
      var old = $('.conf-dot', b); if (old) old.remove();
      if (a.confidence[qid]) {
        var d = document.createElement('span');
        d.className = 'conf-dot ' + a.confidence[qid]; b.appendChild(d);
      }
    });
    $$('.q-block').forEach(function (b) {
      b.classList.toggle('active', b.dataset.qblock === a.currentQ);
    });
    var cur = currentQuestion();
    var rb = $('#btn-review');
    if (rb) { rb.classList.toggle('on', !!a.review[cur.id]);
      rb.textContent = a.review[cur.id] ? '⚑ Marked for review' : '⚑ Review'; }
    var sb = $('#btn-sure'), gb = $('#btn-guess');
    if (sb) sb.className = 'conf-btn' + (a.confidence[cur.id] === 'sure' ? ' on-sure' : '');
    if (gb) gb.className = 'conf-btn' + (a.confidence[cur.id] === 'guess' ? ' on-guess' : '');
    var idx = test.questions.indexOf(cur);
    if ($('#btn-prev')) $('#btn-prev').disabled = idx <= 0;
    if ($('#btn-next')) $('#btn-next').disabled = idx >= test.questions.length - 1;
    var timer = $('#exam-timer');
    if (timer && !(test.skill === 'listening' && a.phase === 'ready')) {
      timer.textContent = fmtClock(a.secondsLeft);
      var warnAt = a.phase === 'checking' ? 60 : 600, blinkAt = a.phase === 'checking' ? 30 : 300;
      timer.className = 'exam-timer' + (a.secondsLeft <= blinkAt ? ' blink'
        : a.secondsLeft <= warnAt ? ' warn' : '');
    }
  }
  function startExamTimer() {
    stopExamTimers();
    EX.timerId = setInterval(function () {
      var a = EX.attempt;
      if (a.finished) return;
      var counting = EX.test.skill === 'reading' || a.phase === 'checking';
      if (counting) {
        a.secondsLeft--;
        var cur = currentQuestion();
        if (cur) a.timePerQ[cur.id] = (a.timePerQ[cur.id] || 0) + 1;
        if (a.secondsLeft % 10 === 0) saveState();
        if (a.secondsLeft <= 0) { a.secondsLeft = 0; updateExamChrome(); finishExam(true); return; }
      } else if (a.phase === 'playing') {
        var cur2 = currentQuestion();
        if (cur2) a.timePerQ[cur2.id] = (a.timePerQ[cur2.id] || 0) + 1;
        var t = $('#exam-timer');
        if (t) t.textContent = fmtClock(a.secondsLeft); // time left incl. checking
      }
      updateExamChrome();
    }, 1000);
  }
  function recordAnswer(qid, value) {
    var a = EX.attempt, prev = a.answers[qid];
    if (String(prev == null ? '' : prev).trim() && prev !== value && String(value).trim()) {
      a.changes.push({ qid: qid, from: prev, to: value, at: Date.now() });
    }
    a.answers[qid] = value;
    a.currentQ = qid;
    saveState(); updateExamChrome();
  }
  function bindExam() {
    var a = EX.attempt, test = EX.test;
    var main = $('#exam-main');
    main.addEventListener('input', function (e) {
      if (e.target.dataset && e.target.dataset.qid && e.target.type === 'text') {
        recordAnswer(e.target.dataset.qid, e.target.value);
      }
    });
    main.addEventListener('change', function (e) {
      if (e.target.dataset && e.target.dataset.qid && e.target.type !== 'text') {
        recordAnswer(e.target.dataset.qid, e.target.value);
      }
    });
    main.addEventListener('click', function (e) {
      var block = e.target.closest('.q-block');
      if (block) setCurrent(block.dataset.qblock, false);
      var mark = e.target.closest('mark.hl');
      if (mark && !window.getSelection().toString()) showNoteMenu(mark, e.clientX, e.clientY);
    });
    main.addEventListener('contextmenu', function (e) {
      e.preventDefault();
      showHighlightMenu(e);
    });
    $$('#qnav button').forEach(function (b) {
      b.onclick = function () { setCurrent(b.dataset.qnav, true); };
    });
    $('#btn-prev').onclick = function () { stepQuestion(-1); };
    $('#btn-next').onclick = function () { stepQuestion(1); };
    $('#btn-review').onclick = function () {
      var q = currentQuestion();
      a.review[q.id] = !a.review[q.id]; saveState(); updateExamChrome();
    };
    var conf = function (kind) {
      var q = currentQuestion();
      a.confidence[q.id] = a.confidence[q.id] === kind ? null : kind;
      if (!a.confidence[q.id]) delete a.confidence[q.id];
      saveState(); updateExamChrome();
    };
    $('#btn-sure').onclick = function () { conf('sure'); };
    $('#btn-guess').onclick = function () { conf('guess'); };
    $('#btn-finish').onclick = function () {
      var unanswered = test.questions.filter(function (q) {
        return !String(a.answers[q.id] == null ? '' : a.answers[q.id]).trim();
      }).map(function (q) { return q.number; });
      confirmModal('Finish the test?',
        (unanswered.length
          ? 'You have not answered question(s): <b>' + unanswered.join(', ') + '</b>. '
          : 'You have answered every question. ') +
        'Once submitted you cannot change your answers. Your score and the numbers of ' +
        'any wrong questions will be shown — the correct answers stay hidden until you open them.',
        'Submit answers').then(function (ok) { if (ok) finishExam(false); });
    };
    $('#exam-quit').onclick = function () {
      confirmModal('Quit the test?', 'Your answers are saved and you can resume from the library' +
        (test.skill === 'listening' ? ' (the recording will start again from the beginning).' : '.'),
        'Quit').then(function (ok) {
        if (!ok) return;
        stopExamTimers(); saveState();
        route = { name: 'library', attemptId: null }; EX = null; render();
      });
    };
    $('#tool-settings').onclick = openSettings;
    $('#tool-hide').onclick = function () {
      var ov = document.createElement('div');
      ov.className = 'hide-overlay';
      ov.innerHTML = '<div style="font-size:26px;font-weight:800">Screen hidden</div>' +
        '<div>The timer keeps running. Click anywhere to return to the test.</div>';
      ov.onclick = function () { ov.remove(); };
      document.body.appendChild(ov);
    };
    $('#tool-help').onclick = openHelp;
    var vol = $('#vol');
    if (vol) vol.oninput = function () {
      state.settings.volume = +vol.value;
      if (EX.audio) EX.audio.volume = +vol.value;
      saveState();
    };
    var startBtn = $('#audio-start');
    if (startBtn) startBtn.onclick = startListeningAudio;
  }
  function stepQuestion(dir) {
    var qs = EX.test.questions, idx = qs.indexOf(currentQuestion());
    var next = qs[Math.min(qs.length - 1, Math.max(0, idx + dir))];
    if (next) setCurrent(next.id, true);
  }
  function openSettings() {
    var s = state.settings;
    var radio = function (name, val, label, cur) {
      return '<label class="opt"><input type="radio" name="' + name + '" value="' + val + '"' +
        (cur === val ? ' checked' : '') + '><span>' + label + '</span></label>';
    };
    openModal('<h2>Settings</h2><h3 style="margin-top:14px">Text size</h3>' +
      radio('set-font', 's', 'Standard', s.font) + radio('set-font', 'm', 'Large', s.font) +
      radio('set-font', 'l', 'Extra large', s.font) +
      '<h3 style="margin-top:14px">Colour scheme</h3>' +
      radio('set-theme', 'white', 'Black on white', s.theme) +
      radio('set-theme', 'cream', 'Black on cream', s.theme) +
      radio('set-theme', 'dark', 'White on black', s.theme) +
      radio('set-theme', 'yellow', 'Yellow on black', s.theme) +
      '<div class="row" style="justify-content:flex-end;margin-top:18px">' +
      '<button class="btn" id="set-done">Done</button></div>');
    $$('input[name=set-font]').forEach(function (r) {
      r.onchange = function () { s.font = r.value; applyExamLook(); saveState(); };
    });
    $$('input[name=set-theme]').forEach(function (r) {
      r.onchange = function () { s.theme = r.value; applyExamLook(); saveState(); };
    });
    $('#set-done').onclick = closeModal;
  }
  function applyExamLook() {
    var root = $('#exam-root'); if (!root) return;
    root.className = 'exam font-' + state.settings.font + ' theme-' + state.settings.theme;
  }
  function openHelp() {
    var types = {};
    EX.test.questions.forEach(function (q) { types[q.type] = true; });
    var help = {
      tfng: '<b>True / False / Not Given</b> — TRUE if the statement agrees with the passage, ' +
        'FALSE if it contradicts it, NOT GIVEN if the passage says nothing about it.',
      ynng: '<b>Yes / No / Not Given</b> — judge the writer\'s views: YES if they agree, ' +
        'NO if they contradict, NOT GIVEN if the view is not expressed.',
      mcq: '<b>Multiple choice</b> — choose one letter. Watch for distractors that copy words from the text.',
      completion: '<b>Completion</b> — copy words from the text, respecting the word limit. ' +
        'Check spelling: a misspelled answer is marked wrong.',
      matching: '<b>Matching</b> — choose from the shared list. Options may be used more than once ' +
        'unless the instruction says otherwise.',
      short: '<b>Short answer</b> — answer briefly, respecting any word limit.'
    };
    openModal('<h2>Help</h2>' + Object.keys(types).map(function (t) {
      return '<p>' + (help[t] || '') + '</p>';
    }).join('') +
      '<p><b>Highlight &amp; notes:</b> select text, then right-click. Click a highlight to see or remove its note.</p>' +
      '<p><b>Review:</b> the ⚑ Review button turns the question number from a square into a circle so you can find it again. ' +
      '<b>Sure / Guess</b> marks how confident you are (green / amber dot).</p>' +
      '<p>Answers save automatically. When the timer reaches zero the test is submitted for you. ' +
      'Dictionary lookup, saving vocabulary and pausing are locked during the test, as in the real exam.</p>' +
      '<div class="row" style="justify-content:flex-end"><button class="btn" id="help-done">Close</button></div>', true);
    $('#help-done').onclick = closeModal;
  }

  /* ---- highlight + notes (select, then right-click) ---- */
  function wrapSelectionInMark() {
    var sel = window.getSelection();
    if (!sel.rangeCount || sel.isCollapsed) return null;
    var range = sel.getRangeAt(0);
    var pane = range.commonAncestorContainer.nodeType === 1
      ? range.commonAncestorContainer.closest('.exam-pane')
      : range.commonAncestorContainer.parentElement.closest('.exam-pane');
    if (!pane) return null;
    var mark = document.createElement('mark');
    mark.className = 'hl'; mark.dataset.hl = uid('hl');
    try { range.surroundContents(mark); }
    catch (e) {
      try { mark.appendChild(range.extractContents()); range.insertNode(mark); }
      catch (e2) { return null; }
    }
    sel.removeAllRanges();
    return mark;
  }
  function unwrapMark(mark) {
    var parent = mark.parentNode;
    while (mark.firstChild) parent.insertBefore(mark.firstChild, mark);
    parent.removeChild(mark); parent.normalize();
  }
  function editNote(mark) {
    var a = EX.attempt, id = mark.dataset.hl;
    openModal('<h2>Note</h2><p class="muted small">“' + esc(mark.textContent.slice(0, 140)) + '”</p>' +
      '<div class="field"><textarea id="note-text" style="min-height:100px" ' +
      'placeholder="Your note on this highlight…">' + esc(a.notes[id] || '') + '</textarea></div>' +
      '<div class="row" style="justify-content:flex-end">' +
      '<button class="btn ghost" id="note-cancel">Cancel</button>' +
      '<button class="btn" id="note-save">Save note</button></div>');
    $('#note-text').focus();
    $('#note-cancel').onclick = closeModal;
    $('#note-save').onclick = function () {
      var v = $('#note-text').value.trim();
      if (v) { a.notes[id] = v; mark.classList.add('has-note'); mark.title = v; }
      else { delete a.notes[id]; mark.classList.remove('has-note'); mark.removeAttribute('title'); }
      closeModal(); snapshotHighlights();
    };
  }
  function showNoteMenu(mark, x, y) {
    var note = EX.attempt.notes[mark.dataset.hl];
    showMenu(x, y, [
      { label: note ? '📝 ' + note.slice(0, 60) : 'No note on this highlight', disabled: !note,
        fn: function () { editNote(mark); } },
      { label: note ? 'Edit note' : 'Add note', fn: function () { editNote(mark); } },
      { label: 'Remove highlight', fn: function () {
          delete EX.attempt.notes[mark.dataset.hl]; unwrapMark(mark); snapshotHighlights(); } }
    ]);
  }
  function showHighlightMenu(e) {
    var sel = window.getSelection();
    var text = sel ? sel.toString().trim() : '';
    var mark = e.target.closest ? e.target.closest('mark.hl') : null;
    var items = [];
    if (text) {
      items.push({ label: '🖍 Highlight', fn: function () {
        if (wrapSelectionInMark()) snapshotHighlights(); } });
      items.push({ label: '📝 Highlight and add note', fn: function () {
        var m = wrapSelectionInMark(); if (m) { snapshotHighlights(); editNote(m); } } });
      items.push({ label: 'Copy', fn: function () {
        if (navigator.clipboard) navigator.clipboard.writeText(text); } });
    }
    if (mark) {
      items.push({ label: 'Remove this highlight', fn: function () {
        delete EX.attempt.notes[mark.dataset.hl]; unwrapMark(mark); snapshotHighlights(); } });
    }
    if ($$('mark.hl').length) {
      items.push({ label: 'Remove all highlights and notes', fn: function () {
        $$('mark.hl').forEach(unwrapMark); EX.attempt.notes = {}; snapshotHighlights(); } });
    }
    if (!items.length) items.push({ label: 'Select text first, then right-click', disabled: true });
    items.push('-');
    items.push({ label: '🔒 Look up word (locked during test)', disabled: true });
    items.push({ label: '🔒 Save to vocabulary (locked during test)', disabled: true });
    items.push({ label: '🔒 Pause (locked during test)', disabled: true });
    showMenu(e.clientX, e.clientY, items);
  }

  /* ---- listening audio: plays once, no pause / rewind ---- */
  function startListeningAudio() {
    var a = EX.attempt, test = EX.test;
    a.phase = 'playing'; saveState();
    var btn = $('#audio-start'); if (btn) btn.remove();
    var status = $('#audio-status');
    var url = audioUrls[test.id] || test.audioUrl;
    var transcript = (test.passages[0] && test.passages[0].transcript) || '';
    var done = function () {
      if (!EX || a.finished || a.phase !== 'playing') return;
      a.phase = 'checking'; a.secondsLeft = 120; saveState(); renderExam();
      toast('Recording finished — 2 minutes to check your answers');
    };
    if (url) {
      var audio = new Audio(url);
      EX.audio = audio;
      audio.volume = state.settings.volume;
      if (status) status.textContent = 'Recording playing… (it cannot be paused or rewound)';
      audio.ontimeupdate = function () {
        var bar = $('#audio-progress');
        if (bar && audio.duration) bar.style.width = (audio.currentTime / audio.duration * 100) + '%';
        a.secondsLeft = Math.max(0, Math.ceil(audio.duration - audio.currentTime)) + 120;
      };
      audio.onpause = function () { // no pausing during the test
        if (EX && a.phase === 'playing' && !audio.ended) audio.play().catch(function () {});
      };
      audio.onended = done;
      audio.play().catch(function () {
        if (status) status.textContent = 'Audio could not start — reading the transcript aloud instead.';
        speakTranscript(transcript, done);
      });
    } else if (transcript && window.speechSynthesis) {
      if (status) status.textContent = 'Recording playing… (read aloud; it cannot be paused or rewound)';
      speakTranscript(transcript, done);
    } else {
      if (status) status.textContent = 'No audio or transcript attached — timed practice.';
      a.phase = 'checking'; a.secondsLeft = test.minutes * 60; saveState(); renderExam();
    }
    updateExamChrome();
  }
  function speakTranscript(transcript, done) {
    var lines = transcript.split('\n').filter(function (l) { return l.trim(); });
    var totalChars = lines.join('').length || 1, spoken = 0, i = 0;
    EX.speaking = true;
    var next = function () {
      if (!EX || EX.attempt.phase !== 'playing') { EX && (EX.speaking = false); return; }
      if (i >= lines.length) { EX.speaking = false; done(); return; }
      var line = lines[i++].replace(/^[A-Za-z ]+:\s*/, '');
      var u = new SpeechSynthesisUtterance(line);
      u.rate = 0.98; u.volume = state.settings.volume;
      u.onend = function () {
        spoken += line.length;
        var bar = $('#audio-progress');
        if (bar) bar.style.width = Math.min(100, spoken / totalChars * 100) + '%';
        EX.attempt.secondsLeft = Math.max(0,
          Math.round((totalChars - spoken) / 13)) + 120; // ~13 chars/sec estimate
        next();
      };
      u.onerror = u.onend;
      speechSynthesis.speak(u);
    };
    next();
  }
  function finishExam(auto) {
    var a = EX.attempt, test = EX.test;
    if (a.finished) return;
    stopExamTimers();
    var r = grade(test, a.answers);
    a.finished = true; a.finishedAt = Date.now(); a.phase = 'done';
    a.score = r.score; a.total = r.total; a.correct = r.correct; a.wrong = r.wrong;
    a.changes.forEach(function (c) {
      var q = test.questions.filter(function (x) { return x.id === c.qid; })[0];
      c.wasCorrect = q ? isCorrect(c.from, q.answer) : false;
      c.nowCorrect = q ? isCorrect(c.to, q.answer) : false;
    });
    updateErrorNotebook(a, test);
    saveState();
    var id = a.id; EX = null;
    route = { name: 'result', attemptId: id };
    render();
    if (auto) toast('Time is up — your test was submitted automatically');
  }
  var SRS_DAYS = [1, 3, 7];
  function updateErrorNotebook(attempt, test) {
    attempt.wrong.forEach(function (qid) {
      var e = state.errors.filter(function (x) {
        return x.testId === test.id && x.qid === qid && !x.resolved; })[0];
      if (e) { e.stage = 0; e.due = Date.now() + SRS_DAYS[0] * 864e5; e.lastWrongAt = Date.now(); }
      else state.errors.push({ id: uid('err'), testId: test.id, qid: qid, stage: 0,
        due: Date.now() + SRS_DAYS[0] * 864e5, resolved: false,
        addedAt: Date.now(), lastWrongAt: Date.now(), history: [] });
    });
    attempt.correct.forEach(function (qid) {
      state.errors.forEach(function (e) {
        if (e.testId === test.id && e.qid === qid && !e.resolved) e.resolved = true;
      });
    });
  }
  function practiceResult(entry, correct) {
    entry.history = entry.history || [];
    entry.history.push({ at: Date.now(), correct: correct });
    if (correct) {
      // stage 0 (due +1d) -> correct -> stage 1 (due +3d) -> stage 2 (due +7d)
      // -> correct again -> resolved.
      entry.stage += 1;
      if (entry.stage >= SRS_DAYS.length) { entry.resolved = true; }
      else entry.due = Date.now() + SRS_DAYS[entry.stage] * 864e5;
    } else {
      entry.stage = 0; entry.due = Date.now() + SRS_DAYS[0] * 864e5;
    }
    saveState();
  }

  /* ---------------- blind result + redo ---------------- */
  function resultHtml() {
    var a = getAttempt(route.attemptId);
    if (!a) return '<div class="card empty">Attempt not found.</div>';
    var test = getTest(a.testId);
    var wrongQs = test ? test.questions.filter(function (q) { return a.wrong.indexOf(q.id) >= 0; }) : [];
    var sure = { n: 0, ok: 0 }, guess = { n: 0, ok: 0 };
    if (test) test.questions.forEach(function (q) {
      var bucket = a.confidence[q.id] === 'sure' ? sure
        : a.confidence[q.id] === 'guess' ? guess : null;
      if (bucket) { bucket.n++; if (a.correct.indexOf(q.id) >= 0) bucket.ok++; }
    });
    var redo = '';
    if (wrongQs.length && !a.redo) {
      redo = '<div class="card" style="margin-top:18px"><h2>Try the wrong questions again</h2>' +
        '<p class="muted">The correct answers are still hidden. Re-read the passage in your head, ' +
        'change your approach, and answer only these ' + wrongQs.length + ' question(s).</p>' +
        '<div id="redo-form">' + wrongQs.map(function (q) {
          return questionHtml(q, test, { prefix: 'redo', value: '' });
        }).join('') + '</div>' +
        '<div class="row" style="justify-content:flex-end;margin-top:12px">' +
        '<button class="btn" id="redo-submit">Mark my second attempt</button></div></div>';
    } else if (a.redo) {
      redo = '<div class="card" style="margin-top:18px"><h2>Second attempt</h2>' +
        '<p>You fixed <b>' + a.redo.score + ' of ' + a.redo.total + '</b> wrong question(s)' +
        (a.redo.score === a.redo.total ? ' — all of them. 🎉' : '.') +
        ' They stay in your error notebook for spaced review (1 / 3 / 7 days) until you ' +
        'answer them correctly there too.</p></div>';
    }
    return '<div class="card score-hero"><div class="muted" style="font-weight:700;' +
      'text-transform:uppercase;letter-spacing:.08em;font-size:12.5px">' +
      esc(test ? test.title : '') + '</div>' +
      '<div class="score-big">' + a.score + '<span style="color:var(--muted);font-size:34px"> / ' +
      a.total + '</span></div>' +
      '<p>Estimated band <b>≈ ' + bandEstimate(a.score, a.total) + '</b> · ' + fmtDate(a.finishedAt) + '</p>' +
      '<div class="progressbar" style="max-width:420px;margin:14px auto"><div style="width:' +
      (a.total ? a.score / a.total * 100 : 0) + '%"></div></div>' +
      (wrongQs.length
        ? '<p><b>Wrong questions:</b></p><div>' + wrongQs.map(function (q) {
            return '<span class="qchip wrong">' + q.number + '</span>'; }).join('') + '</div>' +
          '<p class="muted small">Correct answers are not shown yet — that is deliberate.</p>'
        : '<p>🎉 Every answer correct.</p>') +
      ((sure.n || guess.n)
        ? '<p class="small muted">Confidence: ' +
          [sure.n ? '<b>' + sure.ok + '/' + sure.n + '</b> of your “Sure” answers were right' : '',
           guess.n ? '<b>' + guess.ok + '/' + guess.n + '</b> of your “Guess” answers were right' : '']
            .filter(Boolean).join(' · ') + '.</p>'
        : '') +
      '<div class="row" style="justify-content:center;margin-top:16px">' +
      '<button class="btn" id="reveal-btn">Open answers &amp; review</button>' +
      '<button class="btn secondary" data-nav="library">Back to library</button>' +
      '<button class="btn ghost" data-nav="errors">Error notebook</button></div></div>' + redo;
  }
  function bindResult() {
    bindNav();
    var a = getAttempt(route.attemptId); if (!a) return;
    var test = getTest(a.testId);
    var reveal = $('#reveal-btn');
    if (reveal) reveal.onclick = function () {
      a.revealed = true; saveState();
      route = { name: 'review', attemptId: a.id }; render();
    };
    var submit = $('#redo-submit');
    if (submit) submit.onclick = function () {
      var answers = {};
      $$('#redo-form [data-qid]').forEach(function (input) {
        if (input.type === 'radio') { if (input.checked) answers[input.dataset.qid] = input.value; }
        else answers[input.dataset.qid] = input.value;
      });
      var wrongQs = test.questions.filter(function (q) { return a.wrong.indexOf(q.id) >= 0; });
      var fixed = wrongQs.filter(function (q) { return isCorrect(answers[q.id], q.answer); });
      a.redo = { answers: answers, score: fixed.length, total: wrongQs.length, at: Date.now() };
      wrongQs.forEach(function (q) {
        var e = state.errors.filter(function (x) {
          return x.testId === test.id && x.qid === q.id && !x.resolved; })[0];
        if (e) practiceResult(e, fixed.indexOf(q) >= 0);
      });
      saveState(); render();
    };
  }

  /* ---------------- review / answer key ---------------- */
  function reviewHtml() {
    var a = getAttempt(route.attemptId);
    if (!a) return '<div class="card empty">Attempt not found.</div>';
    var test = getTest(a.testId);
    if (!test) return '<div class="card empty">That test is no longer in your library.</div>';
    if (!a.revealed) return '<div class="card empty"><h2>Answers are still hidden</h2><p class="muted">Finish the blind-marking flow first: retry the wrong questions, then choose “Open answers”.</p></div>';
    var passage = a.highlightsHtml && a.highlightsHtml.passage
      ? '<div class="card" style="margin-bottom:18px"><h2>' + esc(test.passages[0].title) +
        '</h2><div class="passage" id="review-passage">' +
        // strip the duplicated title heading from the snapshot
        a.highlightsHtml.passage.replace(/<h2>[\s\S]*?<\/h2>/, '') + '</div>' +
        '<p class="tiny muted">Your highlights and notes from the test are kept. ' +
        'Select any word or phrase to save it to your vocabulary.</p></div>'
      : (test.skill === 'reading'
        ? '<div class="card" style="margin-bottom:18px"><div class="passage" id="review-passage">' +
          passageHtml(test) + '</div>' +
          '<p class="tiny muted">Select any word or phrase to save it to your vocabulary.</p></div>'
        : '');
    var transcript = test.skill === 'listening' && test.passages[0].transcript
      ? '<div class="card" style="margin-bottom:18px"><div class="row"><h2 style="margin:0">Transcript</h2>' +
        '<span class="spacer"></span><label class="small muted">Replay speed ' +
        '<select id="replay-speed"><option value="0.75">0.75×</option>' +
        '<option value="1" selected>1×</option><option value="1.25">1.25×</option></select></label>' +
        '<button class="btn secondary small" id="replay-btn">▶ Replay recording</button></div>' +
        '<div class="transcript-box" id="review-passage" style="margin-top:12px">' +
        esc(test.passages[0].transcript) + '</div>' +
        '<p class="tiny muted">Select any word or phrase to save it to your vocabulary.</p></div>'
      : '';
    var qs = test.questions.map(function (q) {
      var right = a.correct.indexOf(q.id) >= 0;
      var yours = a.answers[q.id];
      var redoNote = a.redo && a.redo.answers[q.id] != null
        ? '<div class="small muted">Second attempt: <b>' + esc(a.redo.answers[q.id] || '(blank)') +
          '</b> ' + (isCorrect(a.redo.answers[q.id], q.answer) ? '✓' : '✗') + '</div>' : '';
      return '<div class="review-q ' + (right ? 'right' : 'wrong') + '">' +
        '<div class="row"><b>Question ' + q.number + '</b>' +
        '<span class="badge ' + (right ? '' : 'red') + '">' + (right ? 'Correct' : 'Wrong') + '</span>' +
        '<span class="badge grey">' + TYPE_LABEL[q.type] + '</span>' +
        (a.confidence[q.id] ? '<span class="badge ' +
          (a.confidence[q.id] === 'sure' ? '' : 'amber') + '">' +
          (a.confidence[q.id] === 'sure' ? 'Sure' : 'Guess') + '</span>' : '') +
        '<span class="spacer"></span><span class="tiny muted">' +
        Math.round(a.timePerQ[q.id] || 0) + 's on this question</span></div>' +
        '<p style="margin:8px 0">' + esc(q.prompt.replace(/____/g, '______')) + '</p>' +
        '<div class="small">Your answer: <b>' + esc(yours == null || yours === '' ? '(blank)' : yours) +
        '</b> &nbsp;·&nbsp; Correct answer: <b style="color:var(--green)">' + esc(q.answer) + '</b></div>' +
        redoNote +
        (q.evidence ? '<div class="evidence">“' + esc(q.evidence) + '”' +
          (test.skill === 'listening'
            ? ' <button class="btn ghost small" data-speak="' + esc(q.evidence) +
              '">🔊 Hear this part</button>' : '') + '</div>' : '') +
        (q.explanation ? '<p class="small" style="margin:6px 0">' + esc(q.explanation) + '</p>' : '') +
        (q.paraphrase && q.paraphrase.length
          ? '<div class="small"><b>Paraphrase map:</b> ' + q.paraphrase.map(function (pair) {
              return '<span class="para-pair">' + esc(pair[0]) + ' → ' + esc(pair[1]) + '</span>' +
                '<button class="btn ghost small" data-save-pair="' + esc(pair[0]) + '|' +
                esc(pair[1]) + '" title="Save this pair to vocabulary">+ vocab</button>';
            }).join(' ') + '</div>' : '') +
        '</div>';
    }).join('');
    return '<div class="hero"><h1>Review — ' + esc(test.title) + '</h1>' +
      '<p class="muted">Score <b>' + a.score + '/' + a.total + '</b> (band ≈ ' +
      bandEstimate(a.score, a.total) + '). Select text anywhere below to save vocabulary.</p>' +
      '<div class="row"><button class="btn secondary small" data-nav="library">Library</button>' +
      '<button class="btn ghost small" data-nav="errors">Error notebook</button>' +
      '<button class="btn ghost small" data-nav="vocab">Vocabulary</button></div></div>' +
      passage + transcript + qs;
  }
  function bindReview() {
    bindNav();
    $$('[data-speak]').forEach(function (b) {
      b.onclick = function () {
        if (!window.speechSynthesis) { toast('Speech is not available in this browser'); return; }
        speechSynthesis.cancel();
        var u = new SpeechSynthesisUtterance(b.dataset.speak.replace(/^[A-Za-z ]+:\s*/, ''));
        var speed = $('#replay-speed');
        u.rate = speed ? +speed.value : 1;
        speechSynthesis.speak(u);
      };
    });
    var replay = $('#replay-btn');
    if (replay) replay.onclick = function () {
      var a = getAttempt(route.attemptId), test = getTest(a.testId);
      var url = audioUrls[test.id] || test.audioUrl;
      var speed = +($('#replay-speed') || {}).value || 1;
      if (url) { var au = new Audio(url); au.playbackRate = speed; au.play(); }
      else if (window.speechSynthesis && test.passages[0].transcript) {
        speechSynthesis.cancel();
        test.passages[0].transcript.split('\n').filter(Boolean).forEach(function (line) {
          var u = new SpeechSynthesisUtterance(line.replace(/^[A-Za-z ]+:\s*/, ''));
          u.rate = speed; speechSynthesis.speak(u);
        });
      } else toast('No recording or transcript attached to this test');
    };
    $$('[data-save-pair]').forEach(function (b) {
      b.onclick = function () {
        var parts = b.dataset.savePair.split('|');
        openVocabModal(parts[0], 'Paraphrased in the passage as: ' + parts[1]);
      };
    });
    bindSelectionVocab();
  }
  /* Select text in review -> floating "Save to vocabulary" (locked in exam). */
  function bindSelectionVocab() {
    document.onmouseup = function (e) {
      if (route.name !== 'review') return;
      setTimeout(function () {
        var sel = window.getSelection(), text = sel ? sel.toString().trim() : '';
        var old = $('.save-vocab-pop'); if (old) old.remove();
        if (!text || text.length > 80 || e.target.closest('.modal')) return;
        var context = '';
        try {
          var node = sel.anchorNode.parentElement;
          context = (node.textContent || '').trim().slice(0, 220);
        } catch (err) {}
        var btn = document.createElement('button');
        btn.className = 'btn small save-vocab-pop';
        btn.textContent = '＋ Save “' + (text.length > 26 ? text.slice(0, 26) + '…' : text) + '” to vocabulary';
        btn.style.left = e.clientX + 'px'; btn.style.top = e.clientY + 'px';
        btn.onclick = function () { btn.remove(); openVocabModal(text, context); };
        document.body.appendChild(btn);
        setTimeout(function () { btn.remove(); }, 6000);
      }, 10);
    };
  }
  function openVocabModal(word, context) {
    openModal('<h2>Save to vocabulary</h2>' +
      '<div class="field"><label>Word / phrase</label>' +
      '<input type="text" id="voc-word" value="' + esc(word) + '"></div>' +
      '<div class="field"><label>Meaning</label>' +
      '<input type="text" id="voc-meaning" placeholder="Type the meaning, or look it up →">' +
      '</div><div class="row" style="margin:-6px 0 12px">' +
      '<button class="btn secondary small" id="voc-lookup">🔎 Look up (online dictionary)</button>' +
      '<span class="tiny muted" id="voc-lookup-status"></span></div>' +
      '<div class="field"><label>Context sentence</label>' +
      '<textarea id="voc-context" style="min-height:70px">' + esc(context || '') + '</textarea></div>' +
      '<div class="row" style="justify-content:flex-end">' +
      '<button class="btn ghost" id="voc-cancel">Cancel</button>' +
      '<button class="btn" id="voc-save">Save word</button></div>');
    $('#voc-cancel').onclick = closeModal;
    $('#voc-lookup').onclick = function () {
      var w = $('#voc-word').value.trim().split(/\s+/)[0];
      var status = $('#voc-lookup-status');
      if (!w) return;
      status.textContent = 'Looking up…';
      fetch('https://api.dictionaryapi.dev/api/v2/entries/en/' + encodeURIComponent(w))
        .then(function (r) { if (!r.ok) throw new Error('not found'); return r.json(); })
        .then(function (data) {
          var meaning = data && data[0] && data[0].meanings && data[0].meanings[0];
          var def = meaning && meaning.definitions && meaning.definitions[0];
          if (def) {
            $('#voc-meaning').value = '(' + meaning.partOfSpeech + ') ' + def.definition;
            status.textContent = 'Filled from dictionary — edit if you like.';
          } else status.textContent = 'No definition found; type your own.';
        })
        .catch(function () { status.textContent = 'Lookup failed (offline?) — type the meaning yourself.'; });
    };
    $('#voc-save').onclick = function () {
      var w = $('#voc-word').value.trim();
      if (!w) { toast('Enter a word first'); return; }
      if (state.vocab.some(function (v) { return v.word.toLowerCase() === w.toLowerCase(); })) {
        toast('“' + w + '” is already in your vocabulary'); closeModal(); return;
      }
      state.vocab.unshift({ id: uid('voc'), word: w,
        meaning: $('#voc-meaning').value.trim(),
        context: $('#voc-context').value.trim(), addedAt: Date.now() });
      saveState(); closeModal(); toast('Saved “' + w + '” to vocabulary');
    };
  }

  /* ---------------- error notebook + statistics ---------------- */
  function errorsHtml() {
    var now = Date.now();
    var open = state.errors.filter(function (e) { return !e.resolved; })
      .sort(function (x, y) { return x.due - y.due; });
    var due = open.filter(function (e) { return e.due <= now; });
    var later = open.filter(function (e) { return e.due > now; });
    var entryHtml = function (e, practisable) {
      var test = getTest(e.testId);
      if (!test) return '';
      var q = test.questions.filter(function (x) { return x.id === e.qid; })[0];
      if (!q) return '';
      return '<div class="review-q" data-entry="' + e.id + '">' +
        '<div class="row"><b>' + esc(test.title) + '</b>' +
        '<span class="badge grey">Q' + q.number + ' · ' + TYPE_LABEL[q.type] + '</span>' +
        '<span class="badge ' + (e.due <= now ? 'red' : 'amber') + '">' +
        (e.due <= now ? 'Due now' : 'Due ' + fmtDate(e.due)) + '</span>' +
        '<span class="tiny muted">spaced review stage ' + e.stage + '/3 (1 · 3 · 7 days)</span></div>' +
        (practisable
          ? questionHtml(q, test, { prefix: 'err-' + e.id, value: '' }) +
            '<div class="row"><button class="btn small" data-check-entry="' + e.id +
            '">Check answer</button><span class="small" data-entry-feedback></span></div>'
          : '<p class="small muted" style="margin:6px 0">' + esc(q.prompt.replace(/____/g, '______')) + '</p>') +
        '</div>';
    };
    var done = state.attempts.filter(function (a) { return a.finished; });
    var typeStats = {}, confStats = { sure: { n: 0, ok: 0 }, guess: { n: 0, ok: 0 } };
    var changedBad = [];
    done.forEach(function (a) {
      var test = getTest(a.testId); if (!test) return;
      test.questions.forEach(function (q) {
        var t = typeStats[q.type] = typeStats[q.type] || { n: 0, ok: 0 };
        t.n++; if (a.correct.indexOf(q.id) >= 0) t.ok++;
        var bucket = confStats[a.confidence[q.id]];
        if (bucket) { bucket.n++; if (a.correct.indexOf(q.id) >= 0) bucket.ok++; }
      });
      (a.changes || []).forEach(function (c) {
        if (c.wasCorrect && !c.nowCorrect) {
          var q = test.questions.filter(function (x) { return x.id === c.qid; })[0];
          changedBad.push({ test: test.title, number: q ? q.number : '?', from: c.from, to: c.to });
        }
      });
    });
    var latest = done[done.length - 1];
    var latestTest = latest && getTest(latest.testId);
    var maxTime = latestTest ? Math.max(1, Math.max.apply(null,
      latestTest.questions.map(function (q) { return latest.timePerQ[q.id] || 0; }))) : 1;
    return '<div class="hero"><h1>Error notebook &amp; statistics</h1>' +
      '<p class="muted">Wrong questions return after 1, 3 and 7 days until you answer them ' +
      'correctly at every stage.</p></div>' +
      '<h2>Due for review (' + due.length + ')</h2>' +
      (due.length ? due.map(function (e) { return entryHtml(e, true); }).join('')
        : '<div class="card empty">Nothing due. 🎉 Finish a test and any wrong questions will land here.</div>') +
      (later.length ? '<h2 style="margin-top:26px">Coming up (' + later.length + ')</h2>' +
        later.map(function (e) { return entryHtml(e, false); }).join('') : '') +
      '<h2 style="margin-top:34px">Statistics</h2>' +
      (done.length
        ? '<div class="two-col"><div class="card"><h3>Accuracy by question type</h3>' +
          Object.keys(typeStats).map(function (t) {
            var s = typeStats[t], pct = Math.round(s.ok / s.n * 100);
            return '<div class="bar-row"><span>' + TYPE_LABEL[t] + '</span>' +
              '<div class="bar-track"><div class="bar-fill" style="width:' + pct + '%"></div></div>' +
              '<span>' + s.ok + '/' + s.n + ' · ' + pct + '%</span></div>';
          }).join('') +
          '<h3 style="margin-top:18px">Sure vs Guess</h3>' +
          '<p class="small">Sure: <b>' + confStats.sure.ok + '/' + confStats.sure.n + '</b> correct' +
          (confStats.sure.n ? ' (' + Math.round(confStats.sure.ok / confStats.sure.n * 100) + '%)' : '') +
          '<br>Guess: <b>' + confStats.guess.ok + '/' + confStats.guess.n + '</b> correct' +
          (confStats.guess.n ? ' (' + Math.round(confStats.guess.ok / confStats.guess.n * 100) + '%)' : '') +
          '<br><span class="muted">A big gap means your “Sure” really is sure — and guesses are luck.</span></p>' +
          '<h3 style="margin-top:18px">Changed from right to wrong (' + changedBad.length + ')</h3>' +
          (changedBad.length
            ? '<ul class="small">' + changedBad.slice(-8).map(function (c) {
                return '<li>' + esc(c.test) + ' Q' + c.number + ' — changed away from the correct answer (details after you open answers)</li>';
              }).join('') + '</ul><p class="small muted">Trust your first answer unless you find clear evidence.</p>'
            : '<p class="small muted">None recorded. Changing answers has not cost you marks yet.</p>') +
          '</div><div class="card"><h3>Score progress</h3>' +
          done.slice(-10).map(function (a) {
            var t = getTest(a.testId), pct = Math.round(a.score / a.total * 100);
            return '<div class="bar-row"><span title="' + esc(t ? t.title : '') + '">' +
              fmtDate(a.finishedAt).split(' ')[0] + ' ' + fmtDate(a.finishedAt).split(' ')[1] + '</span>' +
              '<div class="bar-track"><div class="bar-fill" style="width:' + pct + '%"></div></div>' +
              '<span>' + a.score + '/' + a.total + '</span></div>';
          }).join('') +
          (latestTest ? '<h3 style="margin-top:18px">Time per question — latest test</h3>' +
            '<p class="tiny muted">' + esc(latestTest.title) + ' · red = wrong</p>' +
            latestTest.questions.map(function (q) {
              var sec = Math.round(latest.timePerQ[q.id] || 0);
              return '<div class="bar-row"><span>Q' + q.number + '</span>' +
                '<div class="bar-track"><div class="bar-fill' +
                (latest.wrong.indexOf(q.id) >= 0 ? ' wrong' : '') + '" style="width:' +
                Math.round(sec / maxTime * 100) + '%"></div></div><span>' + sec + 's</span></div>';
            }).join('') : '') +
          '</div></div>'
        : '<div class="card empty">Finish a test to see your statistics.</div>');
  }
  function bindErrors() {
    $$('[data-check-entry]').forEach(function (btn) {
      btn.onclick = function () {
        var entry = state.errors.filter(function (e) { return e.id === btn.dataset.checkEntry; })[0];
        var test = getTest(entry.testId);
        var q = test.questions.filter(function (x) { return x.id === entry.qid; })[0];
        var box = btn.closest('[data-entry]');
        var value = '';
        $$('[data-qid="' + q.id + '"]', box).forEach(function (input) {
          if (input.type === 'radio') { if (input.checked) value = input.value; }
          else value = input.value;
        });
        var correct = isCorrect(value, q.answer);
        practiceResult(entry, correct);
        var fb = $('[data-entry-feedback]', box);
        fb.innerHTML = correct
          ? '<b style="color:var(--green)">Correct ✓</b> ' + (entry.resolved
              ? 'This question leaves your error notebook.'
              : 'Next review ' + fmtDate(entry.due) + '.')
          : '<b style="color:var(--red)">Not quite.</b> Correct answer: <b>' + esc(q.answer) +
            '</b>' + (q.evidence ? ' — “' + esc(q.evidence) + '”' : '') +
            ' It will come back tomorrow.';
        btn.disabled = true;
        toast(correct ? 'Correct — spaced review updated' : 'Wrong — back tomorrow');
      };
    });
  }

  /* ---------------- vocabulary + export ---------------- */
  function vocabHtml() {
    return '<div class="hero"><h1>Vocabulary</h1>' +
      '<p class="muted">Words you saved while reviewing. Export them to CozyInk, Anki or Quizlet ' +
      'as tab-separated flashcards (word ⇥ meaning ⇥ context).</p></div>' +
      '<div class="card" style="margin-bottom:18px"><h3>Add a word</h3>' +
      '<div class="row" style="align-items:flex-end">' +
      '<div class="field" style="flex:1;margin:0"><label>Word / phrase</label>' +
      '<input type="text" id="add-word"></div>' +
      '<div class="field" style="flex:2;margin:0"><label>Meaning</label>' +
      '<input type="text" id="add-meaning"></div>' +
      '<button class="btn" id="add-btn">Add</button></div>' +
      '<div class="row" style="margin-top:18px"><b>Export ' + state.vocab.length + ' word(s):</b>' +
      '<button class="btn secondary" data-export="cozyink">CozyInk (.txt)</button>' +
      '<button class="btn secondary" data-export="anki">Anki (.tsv)</button>' +
      '<button class="btn secondary" data-export="quizlet">Quizlet (.txt)</button></div></div>' +
      (state.vocab.length
        ? '<div class="card"><table class="plain"><tr><th>Word</th><th>Meaning</th>' +
          '<th>Context</th><th>Saved</th><th></th></tr>' +
          state.vocab.map(function (v) {
            return '<tr><td><b>' + esc(v.word) + '</b></td><td>' + esc(v.meaning || '—') +
              '</td><td class="small muted">' + esc(v.context || '') + '</td>' +
              '<td class="small muted">' + fmtDate(v.addedAt) + '</td>' +
              '<td><button class="btn ghost small" data-del-voc="' + v.id + '">✕</button></td></tr>';
          }).join('') + '</table></div>'
        : '<div class="card empty">No words yet. After a test, open the review and select ' +
          'any word in the passage or transcript to save it here.</div>');
  }
  function bindVocab() {
    $('#add-btn').onclick = function () {
      var w = $('#add-word').value.trim();
      if (!w) { toast('Enter a word first'); return; }
      state.vocab.unshift({ id: uid('voc'), word: w,
        meaning: $('#add-meaning').value.trim(), context: '', addedAt: Date.now() });
      saveState(); render();
    };
    $$('[data-del-voc]').forEach(function (b) {
      b.onclick = function () {
        state.vocab = state.vocab.filter(function (v) { return v.id !== b.dataset.delVoc; });
        saveState(); render();
      };
    });
    $$('[data-export]').forEach(function (b) {
      b.onclick = function () {
        if (!state.vocab.length) { toast('Save some words first'); return; }
        var kind = b.dataset.export;
        var ext = kind === 'anki' ? 'tsv' : 'txt';
        saveTextFile('bandmate-vocab-' + kind + '.' + ext, exportVocab(kind, state.vocab));
      };
    });
  }

  /* ---------------- init ---------------- */
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') { closeModal(); hideMenu(); }
    if (route.name === 'exam' && EX && !e.target.matches('input,textarea,select')) {
      if (e.key === 'ArrowRight') stepQuestion(1);
      if (e.key === 'ArrowLeft') stepQuestion(-1);
    }
  });
  loadState();
})();
