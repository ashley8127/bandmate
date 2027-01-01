/* BandMate — Writing + Speaking module.
   window.BandMateWritingSpeaking.mount(el, ctx)  (alias: window.BandMateWS)
   ctx: { kind?: 'writing'|'speaking', state?: appState, save?: fn, toast?: fn(msg),
          settings?: {geminiApiKey?, geminiModel?} }
   When ctx.state is given, module data lives in ctx.state.writingSpeaking and
   ctx.save() is called after every change; otherwise localStorage is used. */
(function () {
  'use strict';
  var LS = 'bandmate.ws.v1', LS_SET = 'bandmate.settings';

  var TASKS = {
    task1: {
      label: 'Task 1', min: 150, minutes: 20,
      title: 'Writing Task 1 — Academic',
      prompt: 'You should spend about 20 minutes on this task.\n\nThe table below shows how many hours per week teenagers in one city spent on four free-time activities in 2005 and 2025.\n\nSummarise the information by selecting and reporting the main features, and make comparisons where relevant.\n\nWrite at least 150 words.',
      table: [['Activity', '2005 (hours/week)', '2025 (hours/week)'],
        ['Watching TV', '14', '7'], ['Social media', '2', '16'],
        ['Playing sport', '6', '5'], ['Reading books', '5', '3']]
    },
    task2: {
      label: 'Task 2', min: 250, minutes: 40,
      title: 'Writing Task 2',
      prompt: 'You should spend about 40 minutes on this task.\n\nSome people believe that university students should study whatever they like, while others argue that they should only study subjects that are useful for their future careers.\n\nDiscuss both views and give your own opinion.\n\nGive reasons for your answer and include any relevant examples from your own knowledge or experience.\n\nWrite at least 250 words.'
    }
  };

  var SPEAKING = {
    part1: { label: 'Part 1', title: 'Speaking Part 1 — Introduction & interview',
      note: 'Answer each question in 2–3 sentences (about 20–30 seconds each).',
      questions: ['Do you work or are you a student?', 'What do you enjoy most about your studies?',
        'How do you usually spend your weekends?', 'Do you prefer living in a city or in the countryside? Why?'] },
    part2: { label: 'Part 2', title: 'Speaking Part 2 — Long turn (cue card)',
      note: 'You have 1 minute to prepare, then speak for 1–2 minutes.',
      cue: 'Describe a skill you would like to learn in the future.',
      bullets: ['what the skill is', 'why you want to learn it', 'how you would learn it',
        'and explain how this skill would help you in your life.'] },
    part3: { label: 'Part 3', title: 'Speaking Part 3 — Discussion',
      note: 'Give longer, developed answers (about 40–60 seconds each).',
      questions: ['Why do some adults find it harder to learn new skills than children?',
        'Should schools teach practical life skills, or only academic subjects?',
        'How has technology changed the way people learn new skills?',
        'Do you think employers value skills more than qualifications nowadays?'] }
  };

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function fmt(sec) { sec = Math.max(0, Math.round(sec));
    return String(Math.floor(sec / 60)).padStart(2, '0') + ':' + String(sec % 60).padStart(2, '0'); }
  function load(k, d) { try { return JSON.parse(localStorage.getItem(k)) || d; } catch (e) { return d; } }

  /* The app shell loads writing-speaking.js but not ai-grading.js, so pull the
     grading engine in ourselves (same directory as this script). */
  var aiLoading = null;
  function ensureAI(cb) {
    if (window.BandMateAI) { if (cb) cb(window.BandMateAI); return; }
    if (!aiLoading) {
      aiLoading = new Promise(function (resolve) {
        var src = 'ai-grading.js';
        var tags = document.getElementsByTagName ? document.getElementsByTagName('script') : [];
        for (var i = 0; i < tags.length; i++) {
          var s = tags[i].src || '';
          if (/writing-speaking\.js(\?|$)/.test(s)) { src = s.replace(/writing-speaking\.js/, 'ai-grading.js'); break; }
        }
        var sc = document.createElement('script');
        sc.src = src;
        sc.onload = function () { resolve(window.BandMateAI || null); };
        sc.onerror = function () { aiLoading = null; resolve(null); };
        (document.head || document.documentElement).appendChild(sc);
      });
    }
    if (cb) aiLoading.then(cb);
  }
  if (typeof document !== 'undefined') ensureAI();

  function mount(el, ctx) {
    ctx = ctx || {};
    var AI = window.BandMateAI;
    ensureAI(function (ai) { if (ai) AI = ai; });
    var defaults = { tab: 'writing', task: 'task1', part: 'part1',
      task1: '', task2: '', outline1: '', outline2: '', v2: '', transcript: '', notes: '' };
    var state;
    if (ctx.state && typeof ctx.state === 'object') {
      if (!ctx.state.writingSpeaking || typeof ctx.state.writingSpeaking !== 'object')
        ctx.state.writingSpeaking = {};
      /* Merge the localStorage backup underneath: the app shell's loadState
         does not restore state.writingSpeaking yet, so this keeps drafts. */
      state = Object.assign({}, defaults, load(LS, {}), ctx.state.writingSpeaking);
      ctx.state.writingSpeaking = state;
    } else {
      state = Object.assign({}, defaults, load(LS, {}));
    }
    if (ctx.kind === 'writing' || ctx.kind === 'speaking') state.tab = ctx.kind;
    var settings = Object.assign({}, load(LS_SET, {}),
      (ctx.state && ctx.state.settings) || {}, ctx.settings || {});
    function toast(msg) { if (ctx.toast) { try { ctx.toast(msg); } catch (e) {} } }
    var results = { v1: null, v2: null, speaking: null };
    var timers = { writing: { left: 3600, id: null, taskElapsed: { task1: 0, task2: 0 } },
                   prep: { left: 60, id: null }, speak: { left: 120, id: null, elapsed: 0 } };
    var rec = { mr: null, chunks: [], url: null, startedAt: 0, duration: 0, recog: null };

    el.innerHTML =
    '<div class="bmws"><div class="bmws-bar"><h2>' +
    (ctx.kind === 'speaking' ? 'Speaking' : ctx.kind === 'writing' ? 'Writing' : 'BandMate') + '</h2>' +
    (ctx.kind ? '' : '<div class="bmws-tabs"><button data-tab="writing">Writing</button>' +
    '<button data-tab="speaking">Speaking</button></div>') +
    '<span class="bmws-saved" data-r="saved"></span>' +
    '<span class="bmws-clock" data-r="clock">60:00</span></div>' +
    '<div class="bmws-main"><div data-r="writing"></div><div data-r="speaking" hidden></div>' +
    '<details><summary>AI grading settings</summary><div class="bmws-row">' +
    '<label>Gemini API key <input type="password" data-r="key" placeholder="Optional — leave empty for offline estimate" size="42"></label>' +
    '<button data-r="savekey">Save key</button></div>' +
    '<p class="note">With a key, grading runs two independent Gemini passes and averages them. ' +
    'Without a key, BandMate uses an on-device heuristic and labels every result “offline estimate”. ' +
    'The key is stored only in this browser/app storage.</p></details></div></div>';

    function q(sel) { return el.querySelector(sel); }
    function qa(sel) { return Array.prototype.slice.call(el.querySelectorAll(sel)); }

    var saveT = null;
    function save() {
      clearTimeout(saveT);
      saveT = setTimeout(function () {
        try { localStorage.setItem(LS, JSON.stringify(state)); } catch (e) {}
        if (ctx.state) ctx.state.writingSpeaking = state;
        if (ctx.save) { try { ctx.save(); } catch (e) {} }
        if (ctx.onSave) ctx.onSave(state);
        q('[data-r=saved]').textContent = 'Saved ' + new Date().toLocaleTimeString();
      }, 300);
    }

    /* ---------- Writing ---------- */
    function renderWriting() {
      var t = TASKS[state.task];
      var table = t.table ? '<table>' + t.table.map(function (r, i) {
        return '<tr>' + r.map(function (c) { return (i ? '<td>' : '<th>') + esc(c) + (i ? '</td>' : '</th>'); }).join('') + '</tr>';
      }).join('') + '</table>' : '';
      q('[data-r=writing]').innerHTML =
      '<div class="bmws-sub">' +
        Object.keys(TASKS).map(function (k) {
          return '<button data-task="' + k + '"' + (state.task === k ? ' class="on"' : '') + '>' +
            TASKS[k].label + ' (' + TASKS[k].minutes + ' min · ' + TASKS[k].min + '+ words)</button>';
        }).join('') +
        '<span style="margin-left:auto" class="bmws-row">' +
        '<button data-r="wstart">Start 60:00 timer</button><button data-r="wpause">Pause</button>' +
        '<button data-r="wreset">Reset</button></span></div>' +
      '<div class="bmws-banner info show">Suggested split: <b>Task 1 ≈ 20 minutes</b>, <b>Task 2 ≈ 40 minutes</b> ' +
        '(Task 2 carries more weight). Time on ' + t.label + ' so far: <b data-r="tasktime">' +
        fmt(timers.writing.taskElapsed[state.task]) + '</b></div>' +
      '<div class="bmws-banner warn" data-r="wban"></div>' +
      '<div class="bmws-split"><section class="bmws-card"><h3>' + esc(t.title) + '</h3>' +
        '<div class="bmws-prompt">' + esc(t.prompt) + '</div>' + table +
        '<h3 style="margin-top:16px">Outline (plan before you write)</h3>' +
        '<textarea class="bmws-outline" data-r="outline" spellcheck="false" ' +
        'placeholder="Main ideas, paragraph plan, useful vocabulary…">' +
        esc(state.task === 'task1' ? state.outline1 : state.outline2) + '</textarea></section>' +
      '<section class="bmws-card"><div class="bmws-meta"><span class="bmws-wc" data-r="wc"></span>' +
        '<span>Spellcheck is off, like the real computer test.</span></div>' +
        '<textarea class="bmws-essay" data-r="essay" spellcheck="false" autocomplete="off" ' +
        'placeholder="Write your answer here…">' + esc(state[state.task]) + '</textarea>' +
        '<div class="bmws-row"><button class="primary" data-r="grade">Grade with AI</button>' +
        '<button data-r="rewrite">Rewrite as Version 2</button></div>' +
        '<div data-r="v2wrap" hidden><h3>Version 2</h3>' +
        '<div class="bmws-meta"><span class="bmws-wc" data-r="wc2"></span></div>' +
        '<textarea class="bmws-essay" data-r="essay2" spellcheck="false" autocomplete="off">' +
        esc(state.v2) + '</textarea>' +
        '<div class="bmws-row"><button class="primary" data-r="grade2">Grade Version 2 &amp; compare</button></div></div>' +
        '</section></div><div data-r="wresult"></div>';

      qa('[data-task]').forEach(function (b) { b.onclick = function () {
        state.task = b.dataset.task; results.v1 = results.v2 = null; save(); renderWriting(); }; });
      var essay = q('[data-r=essay]'), outline = q('[data-r=outline]');
      function wc() {
        var n = AI ? AI.countWords(essay.value) : essay.value.trim().split(/\s+/).filter(Boolean).length;
        var w = q('[data-r=wc]');
        w.innerHTML = 'Words: <b>' + n + '</b> / minimum ' + t.min;
        w.className = 'bmws-wc' + (n < t.min ? ' short' : '');
        var e2 = q('[data-r=essay2]');
        if (e2) { var n2 = AI ? AI.countWords(e2.value) : 0;
          q('[data-r=wc2]').innerHTML = 'Words: <b>' + n2 + '</b> / minimum ' + t.min; }
      }
      essay.oninput = function () { state[state.task] = essay.value; wc(); save(); };
      outline.oninput = function () {
        state[state.task === 'task1' ? 'outline1' : 'outline2'] = outline.value; save(); };
      q('[data-r=essay2]').oninput = function (e) { state.v2 = e.target.value; wc(); save(); };
      if (state.v2) q('[data-r=v2wrap]').hidden = false;
      wc();

      q('[data-r=wstart]').onclick = startWritingTimer;
      q('[data-r=wpause]').onclick = function () { stopTimer('writing'); };
      q('[data-r=wreset]').onclick = function () { stopTimer('writing');
        timers.writing.left = 3600; timers.writing.taskElapsed = { task1: 0, task2: 0 };
        updateClock(); renderWriting(); };

      q('[data-r=grade]').onclick = function () { gradeWriting(false); };
      q('[data-r=grade2]').onclick = function () { gradeWriting(true); };
      q('[data-r=rewrite]').onclick = function () {
        if (!state.v2) state.v2 = state[state.task];
        q('[data-r=v2wrap]').hidden = false;
        q('[data-r=essay2]').value = state.v2; wc(); save();
        q('[data-r=essay2]').focus();
      };
    }

    function stopTimer(k) { if (timers[k].id) { clearInterval(timers[k].id); timers[k].id = null; } }
    function updateClock() {
      var c = q('[data-r=clock]');
      var left = state.tab === 'writing' ? timers.writing.left
        : (timers.prep.id ? timers.prep.left : timers.speak.left);
      c.textContent = fmt(left);
      c.className = 'bmws-clock' + (left <= 300 ? ' low' : '');
    }
    function startWritingTimer() {
      if (timers.writing.id) return;
      timers.writing.id = setInterval(function () {
        timers.writing.left--; timers.writing.taskElapsed[state.task]++;
        var tt = q('[data-r=tasktime]');
        if (tt) tt.textContent = fmt(timers.writing.taskElapsed[state.task]);
        var ban = q('[data-r=wban]'), elapsed = 3600 - timers.writing.left, msg = '';
        if (state.task === 'task1' && timers.writing.taskElapsed.task1 >= 1200)
          msg = 'You have spent 20 minutes on Task 1 — move on to Task 2 now (about 40 minutes). You can return later if time remains.';
        else if (timers.writing.left === 600) msg = '10 minutes left. Finish your conclusion and check your word count.';
        else if (timers.writing.left === 300) msg = '5 minutes left. Stop adding new ideas; check spelling, punctuation and paragraphing.';
        else if (timers.writing.left <= 0) msg = 'Time is up — in the real test your answers would be submitted now. Your text is saved.';
        if (ban && msg) { ban.textContent = msg; ban.className = 'bmws-banner warn show'; }
        if (timers.writing.left <= 0) { stopTimer('writing'); toast('Writing time is up — your text is saved.'); }
        updateClock();
      }, 1000);
    }

    function resultHTML(r, text) {
      var off = /offline/i.test(r.source || '');
      var hl = text, issues = r.issues || (AI ? AI.highlightIssues(text) : []);
      if (issues.length) {
        hl = ''; var pos = 0;
        issues.forEach(function (it) {
          if (it.start < pos) return;
          hl += esc(text.slice(pos, it.start)) + '<mark title="' + esc(it.type + ': ' + it.suggestion) + '">' +
            esc(text.slice(it.start, it.end)) + '</mark>'; pos = it.end;
        });
        hl += esc(text.slice(pos));
      } else hl = esc(text);
      return '<section class="bmws-card bmws-result"><div class="bmws-overall">' +
        '<span class="bmws-band">' + (r.range ? r.range[0].toFixed(1) + '–' + r.range[1].toFixed(1)
          : Number(r.overall).toFixed(1)) + '</span>' +
        '<span>Estimated band range<br><span class="note">Average of two independent grading passes ' +
        '(overall ' + Number(r.overall).toFixed(1) + '). AI can be about 0.5 band more generous than a real examiner.</span></span>' +
        '<span class="bmws-src' + (off ? ' off' : '') + '">' + esc(r.source || '') + '</span></div>' +
        (r.note ? '<p class="note">' + esc(r.note) + '</p>' : '') +
        (r.limitations ? '<p class="note">' + esc(r.limitations) + '</p>' : '') +
        '<div class="bmws-crit">' + r.criteria.map(function (c) {
          return '<div class="bmws-card"><div>' + esc(c.name) + '</div><div class="b">' +
            Number(c.band).toFixed(1) + '</div>' +
            (c.evidence || []).map(function (e) { return '<div class="bmws-ev">“' + esc(e) + '”</div>'; }).join('') +
            '<div class="bmws-fb">' + esc(c.feedback || '') + '</div></div>';
        }).join('') + '</div>' +
        '<h3 style="margin-top:16px">Your text with highlighted issues</h3><div class="bmws-hl">' + hl + '</div>' +
        (issues.length ? '<ul class="bmws-issues">' + issues.map(function (it) {
          return '<li><b>' + esc(it.text) + '</b> — ' + esc(it.type) + ': ' + esc(it.suggestion) + '</li>';
        }).join('') + '</ul>' : '<p class="note">No surface issues detected.</p>') + '</section>';
    }

    function gradeWriting(isV2) {
      var text = isV2 ? state.v2 : state[state.task];
      var box = q('[data-r=wresult]');
      if (!AI) { box.innerHTML = '<p class="note">Loading grading engine…</p>';
        ensureAI(function (ai) { AI = ai; if (AI) gradeWriting(isV2);
          else box.innerHTML = '<p class="bmws-banner warn show">Grading engine (ai-grading.js) could not be loaded.</p>'; });
        return; }
      if (AI.countWords(text) < 20) {
        box.innerHTML = '<p class="bmws-banner warn show">Write at least a short paragraph first — there is not enough text to grade.</p>'; return; }
      box.innerHTML = '<p class="note">Grading… (two independent passes)</p>';
      AI.gradeWriting({ text: text, taskType: state.task, prompt: TASKS[state.task].prompt, settings: settings })
        .then(function (r) {
          var html = '<h3 style="margin-top:18px">' + (isV2 ? 'Version 2' : 'Version 1') + ' result</h3>' + resultHTML(r, text);
          if (isV2) {
            results.v2 = r;
            if (results.v1 && AI.compareVersions) {
              html += '<section class="bmws-card bmws-result"><h3>Version 1 → Version 2</h3>' +
                '<table class="cmp"><tr><th>Criterion</th><th>Version 1</th><th>Version 2</th><th>Change</th></tr>' +
                AI.compareVersions(results.v1, results.v2).map(function (c) {
                  var cls = c.delta > 0 ? 'up' : c.delta < 0 ? 'down' : '';
                  return '<tr><td>' + esc(c.name) + '</td><td>' + c.v1.toFixed(1) + '</td><td>' + c.v2.toFixed(1) +
                    '</td><td class="' + cls + '">' + (c.delta > 0 ? '+' : '') + c.delta.toFixed(1) + '</td></tr>';
                }).join('') +
                '<tr><td><b>Overall</b></td><td>' + results.v1.overall.toFixed(1) + '</td><td>' +
                results.v2.overall.toFixed(1) + '</td><td>' +
                (results.v2.overall - results.v1.overall > 0 ? '+' : '') +
                (results.v2.overall - results.v1.overall).toFixed(1) + '</td></tr></table></section>';
            } else html += '<p class="note">Grade Version 1 first to see a criterion-by-criterion comparison.</p>';
          } else { results.v1 = r; results.v1Html = html; }
          box.innerHTML = (isV2 && results.v1Html ? results.v1Html : '') + html;
          toast('Writing graded: band ' + r.range[0].toFixed(1) + '–' + r.range[1].toFixed(1) + ' (' + r.source + ')');
        });
    }

    /* ---------- Speaking ---------- */
    function renderSpeaking() {
      var p = SPEAKING[state.part];
      var body = p.cue
        ? '<div class="bmws-cue"><b>' + esc(p.cue) + '</b><p>You should say:</p><ul>' +
          p.bullets.map(function (b) { return '<li>' + esc(b) + '</li>'; }).join('') + '</ul></div>' +
          '<div class="bmws-row"><button data-r="prep">Start 1:00 preparation</button>' +
          '<span class="note">Make notes below, then record for up to 2:00.</span></div>' +
          '<textarea class="bmws-outline" data-r="notes" spellcheck="false" placeholder="Preparation notes…">' +
          esc(state.notes) + '</textarea>'
        : '<ol class="bmws-cue">' + p.questions.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ol>';
      q('[data-r=speaking]').innerHTML =
      '<div class="bmws-sub">' + Object.keys(SPEAKING).map(function (k) {
          return '<button data-part="' + k + '"' + (state.part === k ? ' class="on"' : '') + '>' +
            SPEAKING[k].label + '</button>'; }).join('') + '</div>' +
      '<div class="bmws-split"><section class="bmws-card"><h3>' + esc(p.title) + '</h3>' +
        '<p class="note">' + esc(p.note) + '</p>' + body + '</section>' +
      '<section class="bmws-card"><h3>Record your answer</h3>' +
        '<div class="bmws-row"><button class="primary" data-r="record">● Record</button>' +
        '<button data-r="stoprec" disabled>■ Stop</button>' +
        '<span data-r="recstat" class="note"></span></div>' +
        '<div data-r="player"></div>' +
        '<h3>Transcript</h3><p class="note" data-r="asrnote"></p>' +
        '<textarea class="bmws-essay" style="min-height:180px" data-r="transcript" spellcheck="false" ' +
        'placeholder="Your spoken words appear here if speech recognition is available — otherwise paste or type your transcript.">' +
        esc(state.transcript) + '</textarea>' +
        '<div class="bmws-meta"><span class="bmws-wc" data-r="swc"></span><span data-r="dur"></span></div>' +
        '<div class="bmws-row"><button class="primary" data-r="sgrade">Grade speaking</button></div>' +
        '<p class="note">Grading uses the transcript (fluency, vocabulary, grammar). Pronunciation can only be ' +
        'estimated from text, so treat that criterion as a rough guide — a human examiner listens to your voice.</p>' +
        '</section></div><div data-r="sresult"></div>';

      qa('[data-part]').forEach(function (b) { b.onclick = function () {
        state.part = b.dataset.part; save(); renderSpeaking(); updateClock(); }; });
      var tr = q('[data-r=transcript]');
      function swc() { q('[data-r=swc]').innerHTML = 'Words: <b>' +
        (AI ? AI.countWords(tr.value) : 0) + '</b>'; }
      tr.oninput = function () { state.transcript = tr.value; swc(); save(); }; swc();
      var notes = q('[data-r=notes]');
      if (notes) notes.oninput = function () { state.notes = notes.value; save(); };

      var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
      q('[data-r=asrnote]').textContent = SR
        ? 'Speech recognition is available in this browser/app — your words will be transcribed while you record.'
        : 'Speech recognition is not available here. Record and listen back, then paste or type what you said.';

      var prepBtn = q('[data-r=prep]');
      if (prepBtn) prepBtn.onclick = function () {
        stopTimer('prep'); timers.prep.left = 60; updateClock();
        timers.prep.id = setInterval(function () {
          timers.prep.left--; updateClock();
          if (timers.prep.left <= 0) { stopTimer('prep');
            q('[data-r=recstat]').textContent = 'Preparation time is over — start speaking!'; }
        }, 1000);
      };

      q('[data-r=record]').onclick = startRecording;
      q('[data-r=stoprec]').onclick = stopRecording;
      q('[data-r=sgrade]').onclick = gradeSpeaking;
      if (rec.url) showPlayer();
    }

    function showPlayer() {
      var box = q('[data-r=player]'); if (!box) return;
      box.innerHTML = '<audio controls src="' + rec.url + '"></audio>' +
        '<p class="note">Listen back and compare with your transcript.</p>';
      var d = q('[data-r=dur]');
      if (d && rec.duration) d.textContent = 'Recording length: ' + fmt(rec.duration) +
        (state.transcript ? ' · about ' + Math.round((AI ? AI.countWords(state.transcript) : 0) /
          (rec.duration / 60)) + ' words/minute' : '');
    }

    function startRecording() {
      var stat = q('[data-r=recstat]');
      if (!navigator.mediaDevices || !window.MediaRecorder) {
        stat.textContent = 'Microphone recording is not supported here — paste a transcript instead.'; return; }
      navigator.mediaDevices.getUserMedia({ audio: true }).then(function (stream) {
        rec.chunks = []; rec.mr = new MediaRecorder(stream);
        rec.mr.ondataavailable = function (e) { if (e.data.size) rec.chunks.push(e.data); };
        rec.mr.onstop = function () {
          stream.getTracks().forEach(function (t) { t.stop(); });
          rec.duration = Math.round((Date.now() - rec.startedAt) / 1000);
          if (rec.url) URL.revokeObjectURL(rec.url);
          rec.url = URL.createObjectURL(new Blob(rec.chunks, { type: rec.mr.mimeType || 'audio/webm' }));
          showPlayer();
        };
        rec.startedAt = Date.now(); rec.mr.start();
        q('[data-r=record]').disabled = true; q('[data-r=stoprec]').disabled = false;
        stat.innerHTML = '<span class="bmws-rec">● Recording…</span>';
        stopTimer('speak'); timers.speak.left = 120; timers.speak.elapsed = 0; updateClock();
        timers.speak.id = setInterval(function () {
          timers.speak.left--; timers.speak.elapsed++; updateClock();
          if (timers.speak.left <= 0) stopRecording();
        }, 1000);
        var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
        if (SR) {
          try {
            rec.recog = new SR(); rec.recog.lang = 'en-GB'; rec.recog.continuous = true;
            rec.recog.interimResults = true;
            var base = state.transcript ? state.transcript.replace(/\s+$/, '') + ' ' : '';
            rec.recog.onresult = function (ev) {
              var txt = '';
              for (var i = 0; i < ev.results.length; i++) txt += ev.results[i][0].transcript;
              state.transcript = base + txt;
              var tr = q('[data-r=transcript]'); if (tr) { tr.value = state.transcript;
                tr.dispatchEvent(new Event('input')); }
            };
            rec.recog.onerror = function () {};
            rec.recog.start();
          } catch (e) { rec.recog = null; }
        }
      }).catch(function () {
        stat.textContent = 'Microphone permission was denied — allow it, or paste a transcript instead.';
      });
    }
    function stopRecording() {
      stopTimer('speak');
      if (rec.recog) { try { rec.recog.stop(); } catch (e) {} rec.recog = null; }
      if (rec.mr && rec.mr.state !== 'inactive') rec.mr.stop();
      var r = q('[data-r=record]'), s = q('[data-r=stoprec]'), stat = q('[data-r=recstat]');
      if (r) r.disabled = false; if (s) s.disabled = true;
      if (stat) stat.textContent = 'Recording stopped.';
    }

    function gradeSpeaking() {
      var box = q('[data-r=sresult]'), p = SPEAKING[state.part];
      if (!AI) { box.innerHTML = '<p class="note">Loading grading engine…</p>';
        ensureAI(function (ai) { AI = ai; if (AI) gradeSpeaking();
          else box.innerHTML = '<p class="bmws-banner warn show">Grading engine (ai-grading.js) could not be loaded.</p>'; });
        return; }
      if (AI.countWords(state.transcript) < 15) {
        box.innerHTML = '<p class="bmws-banner warn show">Record (or paste) a longer answer first — at least a few sentences.</p>'; return; }
      box.innerHTML = '<p class="note">Grading… (two independent passes)</p>';
      AI.gradeSpeaking({ transcript: state.transcript, part: state.part,
        question: p.cue || p.questions.join(' '), durationSec: rec.duration || timers.speak.elapsed,
        settings: settings }).then(function (r) {
        results.speaking = r;
        box.innerHTML = '<h3 style="margin-top:18px">Speaking result — ' + esc(p.label) + '</h3>' +
          resultHTML(r, state.transcript);
        toast('Speaking graded: band ' + r.range[0].toFixed(1) + '–' + r.range[1].toFixed(1) + ' (' + r.source + ')');
      });
    }

    /* ---------- Shell ---------- */
    function setTab(tab) {
      state.tab = tab; save();
      qa('[data-tab]').forEach(function (b) { b.className = b.dataset.tab === tab ? 'on' : ''; });
      q('[data-r=writing]').hidden = tab !== 'writing';
      q('[data-r=speaking]').hidden = tab !== 'speaking';
      updateClock();
    }
    qa('[data-tab]').forEach(function (b) { b.onclick = function () { setTab(b.dataset.tab); }; });
    var keyInput = q('[data-r=key]');
    keyInput.value = settings.geminiApiKey || settings.geminiKey || settings.apiKey || '';
    q('[data-r=savekey]').onclick = function () {
      settings.geminiApiKey = keyInput.value.trim();
      var stored = load(LS_SET, {}); stored.geminiApiKey = settings.geminiApiKey;
      if (ctx.state) { ctx.state.settings = ctx.state.settings || {};
        ctx.state.settings.geminiApiKey = settings.geminiApiKey;
        if (ctx.save) { try { ctx.save(); } catch (e) {} } }
      try { localStorage.setItem(LS_SET, JSON.stringify(stored)); } catch (e) {}
      q('[data-r=saved]').textContent = settings.geminiApiKey ? 'Gemini key saved' : 'Key cleared — offline estimate';
    };

    renderWriting(); renderSpeaking(); setTab(state.tab === 'speaking' ? 'speaking' : 'writing');
    return { getState: function () { return state; }, results: results };
  }

  window.BandMateWritingSpeaking = { mount: mount, TASKS: TASKS, SPEAKING: SPEAKING };
  window.BandMateWS = window.BandMateWritingSpeaking;
})();
