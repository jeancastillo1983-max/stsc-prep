/* Castle Safety Coaching: STS-C Prep course shell. Vanilla JS, offline, no external services. */
(function (global) {
  'use strict';
  var C = global.COURSE, E = global.CSC_ENGINE, SC = global.CSC_SCORM, doc = global.document;
  var main, live, dlg;
  var LET = ['A', 'B', 'C', 'D'];
  var CONF = ['Sure', 'Think so', 'Guessing'];

  /* ---------- helpers ---------- */
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function inline(s) {
    return esc(s).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/\[\[(.+?)\]\]/g, function (m, t) {
      var key = Object.keys(C.glossary).find(function (k) { return k.toLowerCase() === t.toLowerCase(); });
      return key ? '<button type="button" class="term" data-term="' + esc(key) + '" aria-haspopup="dialog">' + t + '</button>' : t;
    });
  }
  function fmt(s) {
    if (!s) return '';
    return String(s).trim().split(/\n\s*\n/).map(function (block) {
      var lines = block.split('\n');
      if (lines.every(function (l) { return /^\s*- /.test(l); })) return '<ul>' + lines.map(function (l) { return '<li>' + inline(l.replace(/^\s*- /, '')) + '</li>'; }).join('') + '</ul>';
      return '<p>' + inline(lines.join(' ')) + '</p>';
    }).join('');
  }
  function h(html) { var d = doc.createElement('div'); d.innerHTML = html; return d; }
  function el(sel, root) { return (root || doc).querySelector(sel); }
  function els(sel, root) { return Array.prototype.slice.call((root || doc).querySelectorAll(sel)); }
  function announce(msg) { live.textContent = ''; setTimeout(function () { live.textContent = msg; }, 30); }
  function resource(id) { return (C.resources || []).find(function (r) { return r.id === id; }); }
  function resLink(r) { return '<a href="' + esc(r.url) + '" target="_blank" rel="noopener">' + esc(r.title) + '<span class="sr-only"> (opens in a new tab)</span></a> <span class="small muted">' + esc(r.source) + '</span>'; }
  function domain(id) { return C.domains.find(function (d) { return d.id === id; }); }
  function lessonById(id) { var r = null; C.modules.forEach(function (m) { m.lessons.forEach(function (l, i) { if (l.id === id) r = { mod: m, lesson: l, index: i }; }); }); return r; }
  function shuffle(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }

  var ICON = {
    D0: '<path d="M12 2a10 10 0 100 20 10 10 0 000-20zm3.5 6.5l-2 5-5 2 2-5z" fill="currentColor"/>',
    D1: '<path d="M9 2h6v2h3a1 1 0 011 1v16a1 1 0 01-1 1H6a1 1 0 01-1-1V5a1 1 0 011-1h3zm0 8l2 2 4-4-1.4-1.4L11 9.2l-.6-.6zM8 15h8v2H8z" fill="currentColor"/>',
    D2: '<path d="M12 2l10 18H2zm-1 7v5h2V9zm0 7v2h2v-2z" fill="currentColor"/>',
    D3: '<path d="M11 3h2v7c2-2 5-3 7-2v9c0 2-2 3-4 2l-3-2v-3h-2v3l-3 2c-2 1-4 0-4-2V8c2-1 5 0 7 2z" fill="currentColor"/>',
    D4: '<path d="M12 2s6 5 6 11a6 6 0 01-12 0c0-3 2-5 2-5s0 3 2 4c0-5 2-10 2-10z" fill="currentColor"/>',
    D5: '<path d="M2 12l5-5 4 2 4-2 5 5-4 4-2-1-3 3-3-3-2 1zm7-1l3 3 2-2-2-1z" fill="currentColor"/>'
  };
  function icon(d, size) { return '<svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" width="' + (size || 16) + '" height="' + (size || 16) + '">' + (ICON[d] || ICON.D0) + '</svg>'; }
  function chip(dId) { var d = domain(dId) || { n: 0, short: 'Orientation' }; return '<span class="chip dom-' + d.n + '">' + icon(dId || 'D0') + esc(d.short) + '</span>'; }

  /* ---------- glossary dialog ---------- */
  function openTerm(term) {
    dlg.innerHTML = '<h2 id="dlg-t" style="margin-top:0">' + esc(term) + '</h2><p>' + esc(C.glossary[term]) + '</p><div class="row end"><button class="btn" type="button" data-close>Close</button></div>';
    dlg.setAttribute('aria-labelledby', 'dlg-t');
    var opener = doc.activeElement;
    dlg.showModal(); el('[data-close]', dlg).focus();
    dlg.onclose = function () { if (opener) opener.focus(); };
  }

  /* ---------- question widget ---------- */
  /** Renders one item with confidence rating, optional Socratic coach prompt, and full feedback. */
  function renderItem(host, id, opts) {
    opts = opts || {};
    var it = opts.item || C.items[id], chosen = null, conf = null, coachShown = !it.coach, name = 'q-' + id.replace(/\W/g, '') + '-' + Math.random().toString(36).slice(2, 6);
    var box = h(
      (opts.label ? '<div class="qhead"><p class="eyebrow">' + esc(opts.label) + '</p>' + (/(\d+) of (\d+)/.test(opts.label) ? '<span class="qbar" aria-hidden="true"><span style="width:' + (100 * (+opts.label.match(/(\d+) of (\d+)/)[1]) / (+opts.label.match(/(\d+) of (\d+)/)[2])) + '%"></span></span>' : '') + '</div>' : '') +
      (opts.badge ? '<p class="ai-badge" role="note">' + esc(opts.badge) + '</p>' : '') +
      (it.worked_steps ? '<div class="card worked"><h3>Partly worked for you</h3><ol>' + it.worked_steps.map(function (s) { return '<li>' + inline(s) + '</li>'; }).join('') + '</ol></div>' : '') +
      '<fieldset class="q" data-item="' + esc(id) + '"><legend>' + inline(it.stem) + '</legend>' +
      it.options.map(function (o, i) { return '<label class="opt" data-i="' + i + '"><input type="radio" name="' + name + '" value="' + i + '"><span class="letter">' + LET[i] + '</span><span>' + esc(o.t) + '</span></label>'; }).join('') +
      '</fieldset>' +
      '<div class="conf-wrap" hidden><p class="hint" id="' + name + '-c">How sure are you?</p><div class="conf" role="group" aria-labelledby="' + name + '-c">' +
      CONF.map(function (c, i) { return '<button type="button" class="btn secondary" aria-pressed="false" data-conf="' + i + '">' + c + '</button>'; }).join('') + '</div></div>' +
      '<div class="coach-wrap"></div><div class="fb" tabindex="-1"></div>' +
      '<div class="row end actions"><button type="button" class="btn check" disabled>Check answer</button></div>');
    host.appendChild(box);
    var check = el('.check', box);
    function ready() { check.disabled = !(chosen !== null && conf !== null); }
    els('input', box).forEach(function (inp) { inp.addEventListener('change', function () { chosen = +inp.value; el('.conf-wrap', box).hidden = false; ready(); }); });
    els('[data-conf]', box).forEach(function (b) { b.addEventListener('click', function () { conf = +b.dataset.conf; els('[data-conf]', box).forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); }); ready(); }); });
    check.addEventListener('click', function () {
      if (!coachShown) {
        coachShown = true;
        el('.coach-wrap', box).innerHTML = '<div class="coach" role="note"><div class="avatar" aria-hidden="true">DM</div><div><p><strong>Coach Dee asks:</strong> ' + esc(it.coach) + '</p><p class="small muted">Coach Dee asks this on every hard question. It doesn\'t mean your answer is wrong. Keep it or change it, then check.</p></div></div>';
        check.textContent = 'Check my answer';
        announce('Coach Dee asks: ' + it.coach);
        return;
      }
      var correct = chosen === it.key;
      if (opts.onRecord) opts.onRecord(correct, conf); else E.record(id, correct, conf); E.save();
      els('input', box).forEach(function (i) { i.disabled = true; });
      els('[data-conf]', box).forEach(function (b) { b.disabled = true; });
      els('.opt', box).forEach(function (o) { var i = +o.dataset.i; if (i === it.key) o.classList.add('correct'); else if (i === chosen) o.classList.add('wrong'); });
      var flag = !correct && conf === 0;
      var fb = el('.fb', box);
      var mine = it.options[chosen], best = it.options[it.key];
      fb.innerHTML = '<div class="feedback ' + (correct ? 'ok' : 'no') + '"><h3><span class="fb-ico" aria-hidden="true">' + (correct ? '&#10003;' : '&#10007;') + '</span>' + (correct ? 'Correct' : 'Not quite. The best answer is ' + LET[it.key] + '.') + '</h3>' +
        (flag ? '<p class="fb-note"><strong>You were sure, and it was a miss.</strong> That\'s the most useful kind of mistake to find now. It will come back first in your review.</p>' : '') +
        (correct && conf === 2 ? '<p class="fb-note">Right, but you were guessing. It will come back soon so it sticks.</p>' : '') +
        (!correct ? '<div class="fb-block"><p class="fb-label">Why your answer (' + LET[chosen] + ') doesn\'t work</p><p>' + esc(mine.r) + '</p></div>' : '') +
        '<div class="fb-block good"><p class="fb-label">Why ' + LET[it.key] + ' is the best answer</p><p>' + esc(best.r.replace(/^Correct\.\s*/, '')) + '</p></div>' +
        '<div class="tipbox"><p class="fb-label">Coach\'s tip</p><p>' + esc(it.tip) + '</p></div>' +
        '<details class="fb-all"><summary>See the explanation for every option</summary><ul class="why-list">' + it.options.map(function (o, i) { return '<li><span class="tag">' + LET[i] + (i === it.key ? ' (best answer)' : '') + ':</span> ' + esc(o.r) + '</li>'; }).join('') + '</ul></details>' +
        '<div class="fb-foot">' + (it.ref ? '<p class="small muted">Reference: ' + esc(it.ref) + '</p>' : '') + (it.more && resource(it.more) ? '<p class="go-deeper small"><strong>Go deeper (free):</strong> ' + resLink(resource(it.more)) + '</p>' : '') + '</div></div>';
      fb.focus();
      announce(correct ? 'Correct.' : 'Not quite. The best answer is ' + LET[it.key] + '.');
      var act = el('.actions', box); act.innerHTML = '';
      if (opts.onReport) { var rb = h('<button type="button" class="btn secondary">Report a problem</button>').firstChild; rb.addEventListener('click', function () { opts.onReport(rb); }); act.appendChild(rb); }
      if (opts.onDone) { var nb = h('<button type="button" class="btn">' + esc(opts.nextLabel || 'Continue') + '</button>').firstChild; nb.addEventListener('click', function () { opts.onDone(correct); }); act.appendChild(nb); }
    });
  }
  /** Run a list of items one after another inside host. */
  function runItems(host, ids, label, done) {
    var i = 0, right = 0;
    (function next() {
      host.innerHTML = '';
      if (i >= ids.length) return done(right);
      renderItem(host, ids[i], { label: label + ' ' + (i + 1) + ' of ' + ids.length, nextLabel: i + 1 < ids.length ? 'Next question' : 'Continue', onDone: function (c) { if (c) right++; i++; next(); focusTop(); } });
    })();
  }

  /* ---------- layout ---------- */
  function setNav(key) { els('.nav a').forEach(function (a) { if (a.dataset.nav === key) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); }); }
  function page(title, html, navKey) {
    main.classList.remove('wide');
    if (typeof XT !== 'undefined' && XT && !/^#\/exam/.test(location.hash)) { clearInterval(XT); XT = null; }
    main.innerHTML = '<h1 tabindex="-1">' + title + '</h1>' + (html || '');
    doc.title = h('<span>' + title + '</span>').textContent + ' | STS-C Prep';
    setNav(navKey || ''); focusTop();
  }
  function focusTop() { var h1 = el('h1', main); if (h1) h1.focus({ preventScroll: true }); global.scrollTo(0, 0); }

  /* ---------- views ---------- */
  function viewTitle() {
    setNav('');
    main.innerHTML = '<div class="title-screen card"><h1 tabindex="-1" class="sr-only">Castle Safety Coaching: STS-C Exam Prep</h1>' +
      '<img class="logo" src="assets/img/castle-logo.webp" alt="Castle Safety Coaching logo: a castle tower on a navy shield with a white hard hat bearing a green cross. Tagline: Prepare, Advance Your Safety Career." width="900" height="600">' +
      '<p class="eyebrow">Safety Trained Supervisor Construction</p><h2>STS-C Exam Prep</h2>' +
      '<p>Short lessons built for the jobsite. Questions that make you think. Review timed so it sticks.</p>' +
      '<div class="row" style="justify-content:center"><a class="btn gold" href="#/home" id="start">Start</a></div>' +
      '<p class="disclaimer">' + esc(C.meta.disclaimer) + '</p></div>';
    doc.title = 'Castle Safety Coaching | STS-C Exam Prep';
    focusTop();
    el('#start').addEventListener('click', function () { E.state.seenTitle = 1; E.save(); });
  }

  function viewHome() {
    var s = E.state, recs = E.nextBest(), due = E.reviewQueue(12).length, res = E.courseResult(), fc = E.fcDue().length;
    var first = recs[0], rest = recs.slice(1);
    var hero = '<section class="card hero" aria-labelledby="h-next"><p class="eyebrow">Start here</p><h2 id="h-next" class="hero-title">' + (first ? esc(first.text) : 'You\'re all caught up') + '</h2>' +
      (first ? '<a class="btn gold big" href="' + first.href + '">Start</a>' : '<p>Try Smart practice or flip through flashcards.</p>') +
      (rest.length ? '<p class="hero-more">Also good next: ' + rest.map(function (r) { return '<a href="' + r.href + '">' + esc(r.text) + '</a>'; }).join(' · ') + '</p>' : '') + '</section>';
    function tile(href, icon, title, text, badge) {
      return '<li><a class="tile" href="' + href + '"><span class="tile-ico" aria-hidden="true">' + icon + '</span><span class="tile-body"><span class="tile-title">' + title + (badge ? ' <span class="badge">' + badge + '</span>' : '') + '</span><span class="tile-text">' + text + '</span></span></a></li>';
    }
    var tiles = '<section aria-labelledby="h-study"><h2 id="h-study" class="section-title">Study tools</h2><ul class="tiles">' +
      tile('#/review', '&#8635;', 'Daily review', due ? due + ' question' + (due > 1 ? 's' : '') + ' due today' : 'Nothing due. Answers you give come back here on a schedule.', due ? due + ' due' : '') +
      tile('#/practice', '&#9678;', 'Smart practice', '10 questions on your weakest topics' + (C.meta.aiEndpoint ? ', plus new AI questions online' : ''), '') +
      tile('#/flashcards', '&#9638;', 'Flashcards', fc ? fc + ' cards ready' : 'Key facts to flip through', '') +
      tile('#/exam', '&#9998;', 'Practice exam', E.state.ex ? 'In progress. Tap to resume.' : C.exam.count + ' questions, ' + (C.exam.minutes / 60) + ' hours, like the real STS-C', E.state.ex ? 'in progress' : '') +
      tile('#/resources', '&#10148;', 'Go deeper', 'Free OSHA, NIOSH and BCSP sources, with QR codes', '') + '</ul></section>';
    var prog = '<section class="card" aria-labelledby="h-prog"><h2 id="h-prog" class="card-title">Your progress by domain</h2><p class="small muted">Bar = your recent score. % of exam = how much of the test it covers.</p><ul class="heat">' + C.domains.map(function (d) {
      var m = E.mastery(d.id), built = C.modules.some(function (mm) { return mm.domain === d.id && mm.status === 'built'; });
      var status = m.pct === null ? (built ? 'Not started' : 'Practice only') : m.label + ', ' + m.pct + '%';
      return '<li class="lvl-' + m.level + '"><span class="heat-name">' + chip(d.id) + '<span class="small">' + d.weight + '% of exam</span></span>' +
        '<span class="lvl">' + status + '</span><span class="bar" aria-hidden="true"><span style="width:' + (m.pct || 0) + '%"></span></span>' +
        '<a class="heat-link" href="#/practice/' + d.id + '">Practice<span class="sr-only"> ' + esc(d.name) + '</span></a></li>';
    }).join('') + '</ul>';
    var cal = E.calibration(); if (cal.sureWrong + cal.sureRight > 0) prog += '<p class="small"><strong>Confidence check:</strong> when you said "Sure" you were right ' + cal.sureRight + ' times and wrong ' + cal.sureWrong + ' times.</p>';
    prog += '</section>';
    var goal = '<section class="card accent" aria-labelledby="h-goal"><h2 id="h-goal" class="card-title">This week\'s goal</h2>' + (s.grow ? '<p><strong>Goal:</strong> ' + esc(s.grow.g) + '</p><p><strong>I will:</strong> ' + esc(s.grow.w) + '</p><a class="btn secondary" href="#/grow">Update goal</a>' : '<p>Set one goal for the week.</p><a class="btn secondary" href="#/grow">Set my goal</a>') + '</section>';
    var mods = '<section aria-labelledby="h-mods"><h2 id="h-mods" class="section-title">Lessons</h2><p class="small muted">' + res.done + ' of ' + res.total + ' available lessons mastered.</p>' + C.modules.filter(function (m) { return m.status === 'built'; }).map(moduleCard).join('') +
      '<details class="card"><summary>Coming next (' + C.modules.filter(function (m) { return m.status !== 'built'; }).length + ' modules)</summary>' + C.modules.filter(function (m) { return m.status !== 'built'; }).map(function (m) { var nq = m.domain ? bankCount(m.domain) : 0; return '<h3>' + esc(m.title) + '</h3><p class="small">' + esc(m.note || '') + '</p>' + (nq ? '<p><a class="btn secondary" href="#/practice/' + m.domain + '">Practice ' + nq + ' questions now</a></p>' : ''); }).join('') + '</details></section>';
    var html = '<div class="home-grid"><div class="col-main">' + hero + tiles + mods + '</div><aside class="col-side" aria-label="Progress and goal">' + prog + goal + '</aside></div>' +
      '<p class="disclaimer">' + esc(C.meta.disclaimer) + '</p>';
    page('STS-C Exam Prep', html, 'home');
    main.classList.add('wide');
  }
  function bankCount(d) { return Object.keys(C.items).filter(function (id) { return C.items[id].use === 'bank' && C.items[id].domain === d; }).length; }
  function moduleCard(mod) {
    var d = domain(mod.domain) || { n: 0 };
    var head = '<div class="card mod dom-' + d.n + '" id="mod-' + mod.id + '"><p class="eyebrow" style="color:inherit">' + chip(mod.domain) + '</p><h2>' + esc(mod.title) + '</h2>';
    if (mod.status !== 'built') return head + '<p class="small" style="color:var(--ink)">' + esc(mod.note || 'Coming in the next build.') + '</p></div>';
    var done = mod.lessons.filter(function (l) { return E.lessonDone(l.id); }).length;
    return head + '<div class="progress" role="img" aria-label="' + done + ' of ' + mod.lessons.length + ' lessons done"><span style="width:' + Math.round(100 * done / mod.lessons.length) + '%"></span></div>' +
      '<ul class="lesson-list">' + mod.lessons.map(function (l, i) {
        var ok = E.lessonDone(l.id), open = E.isUnlocked(mod, i);
        var status = ok ? '✓' : (i + 1);
        var label = esc(l.title) + (ok ? '<span class="meta"> · mastered</span>' : '');
        return '<li class="' + (ok ? 'done' : '') + '">' + (open ? '<a href="#/lesson/' + l.id + '"><span class="status" aria-hidden="true">' + status + '</span><span class="title">' + label + '</span></a>' :
          '<a href="#/lesson/' + l.id + '" class="locked"><span class="status" aria-hidden="true">' + status + '</span><span class="title">' + label + '<span class="meta"> · locked (or test out)</span></span></a>') + '</li>';
      }).join('') + '</ul>' + (mod.summary ? '<p><a href="' + mod.summary + '" target="_blank" rel="noopener">One-page summary (printable)</a></p>' : '') + '</div>';
  }

  /* ----- lesson player ----- */
  var exitDraw = {};
  function lessonSteps(l) {
    var s = ['hook', 'activate', 'see', 'read', 'worked', 'misconception'];
    if (l.decision_tree) s.push('tree');
    return s.concat(['partial', 'independent', 'reflect', 'apply', 'exit']);
  }
  var STEP_NAMES = { hook: 'Jobsite story', activate: 'Warm-up', see: 'See it', read: 'Read it', worked: 'Worked example', misconception: 'Watch out', tree: 'Decision tree', partial: 'Practice: partly worked', independent: 'Practice: on your own', reflect: 'Reflect', apply: 'Apply on the job', exit: 'Exit ticket' };

  function viewLesson(id, stepArg) {
    var f = lessonById(id); if (!f) return viewHome();
    var l = f.lesson, mod = f.mod;
    var locked = !E.isUnlocked(mod, f.index);
    if (locked && l.kind === 'lesson' && +stepArg !== lessonSteps(l).length - 1) { page(esc(l.title), '<div class="card"><p>This lesson unlocks when you master the one before it.</p><p>Already know this topic? <strong>Test out:</strong> take the exit ticket now. Get all 3 right and the lesson counts as mastered.</p><div class="row"><a class="btn" href="#/lesson/' + l.id + '/' + (lessonSteps(l).length - 1) + '">Take the exit ticket</a><a class="btn secondary" href="#/home">Back to modules</a></div></div>', 'home'); return; }
    if (locked && l.kind !== 'lesson') { page('Locked', '<p>Finish the lesson before this one first.</p><a class="btn" href="#/home">Back</a>', 'home'); return; }
    if (l.kind === 'info') return viewInfo(l, +stepArg || 0);
    if (l.kind === 'grow') return viewGrow(l.id);
    if (l.kind === 'diagnostic') { page(esc(l.title), '<div class="card verify"><p>' + esc(l.placeholder) + '</p></div><a class="btn" href="#/home">Back</a>', 'home'); return; }
    var steps = lessonSteps(l), si = Math.max(0, Math.min(steps.length - 1, +stepArg || 0)), step = steps[si];
    E.state.loc = '#/lesson/' + id + '/' + si; E.save();
    var top = '<p class="eyebrow">' + chip(mod.domain) + ' Lesson ' + esc(l.id.slice(1)) + ' · Step ' + (si + 1) + ' of ' + steps.length + ': ' + STEP_NAMES[step] + '</p>' +
      '<div class="stepper" aria-hidden="true">' + steps.map(function (x, i) { return '<span class="' + (i < si ? 'on' : i === si ? 'cur' : '') + '"></span>'; }).join('') + '</div>';
    page(esc(l.title), top + '<div id="step"></div>', 'home');
    var host = el('#step');
    function nav(nextLabel, extraBack) {
      var r = h('<div class="row end" style="margin-top:1rem">' + (si > 0 ? '<a class="btn secondary" href="#/lesson/' + id + '/' + (si - 1) + '">Back</a>' : '') + '<a class="btn" href="#/lesson/' + id + '/' + (si + 1) + '">' + (nextLabel || 'Continue') + '</a></div>').firstChild;
      return r;
    }
    function add(html) { host.appendChild(h(html)); }
    var next = function () { location.hash = '#/lesson/' + id + '/' + (si + 1); };
    switch (step) {
      case 'hook':
        add('<div class="card accent"><h2 style="margin-top:0">On the job</h2>' + fmt(l.hook) + '</div>');
        host.appendChild(nav('Start'));
        add('<details><summary>What you\'ll be able to do</summary><ul>' + l.objectives.map(function (o) { return '<li>' + esc(o.text) + '</li>'; }).join('') + '</ul></details>'); break;
      case 'activate':
        var warm = E.warmup(l.id, 3);
        add('<p>' + (warm.length ? 'First, a quick warm-up from earlier lessons. Pulling old answers out of memory is what makes them stick.' : 'No earlier questions are due yet, so we\'ll go straight to a prediction.') + '</p><div id="w"></div>');
        runItems(el('#w', host), warm, 'Warm-up', function () {
          var w = el('#w', host); w.innerHTML = '<div class="coach"><div class="avatar" aria-hidden="true">DM</div><div><p><strong>Predict before we teach.</strong> Take your best guess. Being wrong here is fine. It helps you remember the right answer.</p></div></div>';
          var q = doc.createElement('div'); w.appendChild(q);
          renderItem(q, l.predict, { label: 'Predict', onDone: next });
        }); break;
      case 'see':
        add('<div class="card"><p><strong>Why this matters to you:</strong> ' + inline(l.why) + '</p></div>' + figure(l.visual)); host.appendChild(nav()); break;
      case 'read':
        var lr = (C.resources || []).filter(function (r) { return (l.statements || []).some(function (st) { return r.statements.indexOf(st) >= 0; }); });
        add('<div class="card">' + fmt(l.explain) + '</div>' + (lr.length ? '<div class="card go-deeper"><h3>Go deeper (free, optional)</h3><ul class="plain">' + lr.map(function (r) { return '<li>' + resLink(r) + '</li>'; }).join('') + '</ul></div>' : '')); host.appendChild(nav()); break;
      case 'worked':
        var we = l.worked_example, shown = 1;
        add('<div class="card worked"><h2 style="margin-top:0">' + esc(we.title) + '</h2><ol id="wsteps"></ol><div class="row"><button class="btn secondary" type="button" id="more">Show next step</button></div></div>');
        var ol = el('#wsteps', host), more = el('#more', host);
        function draw() { ol.innerHTML = we.steps.slice(0, shown).map(function (s) { return '<li>' + inline(s) + '</li>'; }).join(''); if (shown >= we.steps.length) { more.remove(); host.appendChild(nav()); } }
        more.addEventListener('click', function () { shown++; draw(); announce(we.steps[shown - 1].replace(/\*\*/g, '')); var li = ol.lastElementChild; if (li) { li.tabIndex = -1; li.focus(); } });
        draw(); break;
      case 'misconception':
        add('<div class="callout" role="note"><h3>Common misconception</h3>' + fmt(l.misconception) + '</div>'); host.appendChild(nav()); break;
      case 'tree':
        add('<p>Tap through the decision tree. It\'s also available as a printable page.</p><div id="tree"></div>'); renderTree(el('#tree', host), l.decision_tree); host.appendChild(nav()); break;
      case 'partial':
        add('<p>Here\'s a problem with the first steps done. You finish it.</p><div id="q"></div>'); renderItem(el('#q', host), l.practice.partial, { label: 'Practice', onDone: next }); break;
      case 'independent':
        add('<p>Now one on your own.</p><div id="q"></div>'); renderItem(el('#q', host), l.practice.independent, { label: 'Practice', onDone: next }); break;
      case 'reflect':
        add('<div class="card"><label class="field" for="refl">' + esc(l.reflect) + '</label><p class="hint">Saved to your Field Journal on this device. A few words is fine.</p><textarea id="refl"></textarea>' +
          '<label class="field" for="teach">Optional teach-back: explain today\'s main idea in 60 seconds, as if to your crew.</label><textarea id="teach"></textarea></div>');
        var rn = nav('Save and continue'); host.appendChild(rn);
        el('a.btn:last-child', rn).addEventListener('click', function () { E.journal('reflect', l.id, el('#refl').value); E.journal('teach', l.id, el('#teach').value); E.save(); });
        break;
      case 'apply':
        add('<div class="card accent"><h2 style="margin-top:0">Your 5-minute action this week</h2>' + fmt(l.apply) + '</div>' +
          (l.toolbox ? '<details><summary>Toolbox talk card: ' + esc(l.toolbox.title) + '</summary><ul>' + l.toolbox.points.map(function (p) { return '<li>' + esc(p) + '</li>'; }).join('') + '</ul></details>' : ''));
        host.appendChild(nav('Go to exit ticket')); break;
      case 'exit':
        var ids = exitDraw[l.id] || (exitDraw[l.id] = E.drawExit(l));
        add('<p>Three questions. Get all 3 right to master this lesson and unlock the next one. Miss one? Try again as many times as you like. You\'ll get new questions, and there\'s no penalty.</p><div id="x"></div>');
        runItems(el('#x', host), ids, 'Exit ticket', function (right) {
          delete exitDraw[l.id];
          var pct = E.finishExit(l.id, ids, right); E.save();
          var pass = pct >= C.meta.threshold, nxt = mod.lessons[f.index + 1];
          var x = el('#x', host);
          x.innerHTML = '<div class="feedback ' + (pass ? 'ok' : 'no') + '" tabindex="-1"><h2 style="margin-top:0">' + (pass ? 'Lesson mastered: ' + right + ' of ' + ids.length : 'Found a gap: ' + right + ' of ' + ids.length) + '</h2>' +
            '<p>' + (pass ? 'Nice work. These questions will come back in your Daily Review so they stay fresh.' : 'Good. Better to find it now than on exam day. Look back at the feedback, then try a new set of questions.') + '</p>' +
            '<div class="row">' + (pass ? (nxt ? '<a class="btn" href="#/lesson/' + nxt.id + '">Next lesson</a>' : '') + '<a class="btn secondary" href="#/home">Home</a>' : '<a class="btn" href="#/lesson/' + l.id + '/' + si + '" id="retry">Try a new ticket</a><a class="btn secondary" href="#/lesson/' + l.id + '/2">Review the lesson</a>') + '</div></div>';
          el('.feedback', x).focus(); announce(pass ? 'Lesson mastered.' : 'Found a gap. Try a new ticket.');
          var rt = el('#retry', x); if (rt) rt.addEventListener('click', function (e) { e.preventDefault(); route(true); });
        }); break;
    }
  }
  function figure(v) {
    return '<figure class="diagram"><figcaption>' + esc(v.title) + '</figcaption><img src="assets/diagrams/' + esc(v.file) + '" alt="' + esc(v.alt) + '" loading="lazy">' +
      '<p class="small"><a href="assets/diagrams/' + esc(v.file) + '" target="_blank" rel="noopener">Open diagram full size</a></p>' +
      '<details><summary>Text version of this diagram</summary><p>' + esc(v.long) + '</p></details></figure>';
  }
  function renderTree(host, key) {
    var t = C.trees[key], path = [];
    function show(nid) {
      var n = t.nodes[nid];
      host.innerHTML = '<div class="card"><h3 style="margin-top:0">' + esc(t.title) + '</h3>' +
        (n.q ? '<p class="tree-q" tabindex="-1">' + esc(n.q) + '</p><div class="row"><button class="btn" type="button" data-go="' + n.yes + '">Yes</button><button class="btn secondary" type="button" data-go="' + n.no + '">No</button></div>'
          : '<p class="tree-a" tabindex="-1">' + esc(n.a) + '</p>') +
        '<div class="row" style="margin-top:.6rem">' + (path.length ? '<button class="btn secondary" type="button" data-back>Back a step</button>' : '') + '<a class="btn secondary" href="print/tree-' + key + '.html" target="_blank" rel="noopener">Printable version</a></div>' +
        '<p class="small muted">Reference: ' + esc(t.ref) + '</p></div>';
      els('[data-go]', host).forEach(function (b) { b.addEventListener('click', function () { path.push(nid); show(b.dataset.go); }); });
      var bk = el('[data-back]', host); if (bk) bk.addEventListener('click', function () { show(path.pop()); });
      var f = el('[tabindex="-1"]', host); if (f && path.length) f.focus();
    }
    show(t.start);
  }

  /* ----- info lessons (Module 0) ----- */
  function viewInfo(l, pi) {
    var total = l.pages.length + (l.checks ? 1 : 0); pi = Math.min(pi, total - 1);
    E.state.loc = '#/lesson/' + l.id + '/' + pi; E.save();
    var top = '<p class="eyebrow">' + chip(null) + ' Part ' + (pi + 1) + ' of ' + total + '</p>';
    if (pi < l.pages.length) {
      var p = l.pages[pi];
      page(esc(l.title), top + '<div class="card' + (p.verify ? ' verify' : '') + '"><h2 style="margin-top:0">' + esc(p.title) + '</h2>' + fmt(p.body) + '</div><div class="row end">' + (pi ? '<a class="btn secondary" href="#/lesson/' + l.id + '/' + (pi - 1) + '">Back</a>' : '') + '<a class="btn" href="#/lesson/' + l.id + '/' + (pi + 1) + '">Continue</a></div>', 'home');
    } else {
      page(esc(l.title), top + '<p>Quick check.</p><div id="q"></div>', 'home');
      var host = el('#q'), ids = l.checks;
      runItems(host, ids, 'Check', function () { E.markInfoDone(l.id); E.save(); host.innerHTML = '<div class="feedback ok" tabindex="-1"><h2 style="margin-top:0">Done</h2><p>On to the next part.</p><a class="btn" href="#/home">Back to modules</a></div>'; el('.feedback', host).focus(); });
    }
  }

  /* ----- review ----- */
  function viewReview() {
    var q = E.reviewQueue(12);
    E.state.loc = '#/review';
    page('Daily Review', q.length ? '<p>' + q.length + ' questions, mixed topics. Rate your confidence honestly. It decides when each one comes back.</p><div id="r"></div>' : '<div class="card"><p>Nothing is due. Come back tomorrow, or keep going with a lesson.</p><a class="btn" href="#/home">Home</a></div>', 'review');
    if (q.length) runItems(el('#r'), q, 'Review', function (right) {
      E.state.rv = { d: E.today(), n: (E.state.rv.d === E.today() ? E.state.rv.n : 0) + q.length }; E.save();
      el('#r').innerHTML = '<div class="feedback ok" tabindex="-1"><h2 style="margin-top:0">Review done: ' + right + ' of ' + q.length + '</h2><p>Misses will come back later today or tomorrow. Everything else is scheduled further out.</p><a class="btn" href="#/home">Home</a></div>'; el('#r .feedback').focus();
    });
  }


  /* ----- smart practice (adaptive; optional online AI questions with offline fallback) ----- */
  var AI = { status: C.meta.aiEndpoint ? 'unknown' : 'off', stmts: null, pending: null, ready: null };
  function aiUrl(p) { return String(C.meta.aiEndpoint).replace(/\/+$/, '') + p; }
  function aiFetch(path, body, ms) {
    var ctl = global.AbortController ? new AbortController() : null, t = ctl && setTimeout(function () { ctl.abort(); }, ms);
    return fetch(aiUrl(path), { method: body ? 'POST' : 'GET', headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined, signal: ctl ? ctl.signal : undefined })
      .then(function (r) { if (t) clearTimeout(t); return r.json(); });
  }
  function aiAvailable() { return AI.status !== 'off' && AI.status !== 'down' && (global.navigator.onLine !== false); }
  function aiConvert(q) {
    return { id: q.id, stem: q.stem, options: q.options.map(function (o) { return { t: o.text, r: o.rationale }; }), key: q.correct_index, tip: q.tip, ref: q.reference, stmt: q.statement, domain: q.domain, diff: q.difficulty, source: q.source };
  }
  /** Ask the service for one checked question in the background. It can take up to a minute, so we never wait on it. */
  function aiPrefetch(recentStems, D) {
    if (!aiAvailable() || AI.pending || AI.ready) return;
    var go = function () {
      var weak = E.weakStatements().filter(function (s) { return AI.stmts.indexOf(s) >= 0 && (!D || s.split('-')[0] === D.id); });
      if (!weak.length) return;
      var s = weak[0];
      AI.pending = aiFetch('/v1/question', { statement: s, difficulty: E.level(s.split('-')[0]), avoid: recentStems.slice(-8) }, 90000)
        .then(function (r) { if (r && r.ok && r.item) { AI.ready = aiConvert(r.item); AI.status = 'up'; } else if (r && /limit/.test(r.reason || '')) AI.status = 'down'; })
        .catch(function () { AI.status = 'down'; })
        .then(function () { AI.pending = null; });
    };
    if (AI.stmts) return go();
    AI.pending = aiFetch('/v1/health', null, 8000)
      .then(function (r) { AI.stmts = (r && r.statements) || []; AI.status = 'up'; AI.pending = null; go(); })
      .catch(function () { AI.status = 'down'; AI.pending = null; });
  }
  function viewPractice(dom) {
    var D = dom && domain(dom);
    var LEN = 10, n = 0, right = 0, aiCount = 0, recent = [], stems = [];
    E.state.loc = '#/practice' + (D ? '/' + D.id : '');
    var mode = C.meta.aiEndpoint ? 'Online, this mixes in brand-new questions written by AI from the course\'s verified facts. If you\'re offline or the service is busy, you\'ll get course questions instead.' : 'Questions come from the course bank, picked for your weakest topics.';
    page(D ? 'Practice: ' + D.name : 'Smart practice', '<details class="howto"><summary>How this works</summary><p>' + LEN + ' questions aimed at your weakest ' + (D ? 'topics in this domain' : 'blueprint topics') + '. They get harder when you get two right in a row, and easier after a miss.</p><p class="small muted">' + mode + '</p></details><div id="sp"></div>', 'home');
    var host = el('#sp');
    if (!E.weakStatements().filter(function (s) { return !D || s.split('-')[0] === D.id; }).length) { host.innerHTML = '<div class="card"><p>Start a lesson first. Smart practice works on the topics you\'ve reached.</p><a class="btn" href="#/home">Home</a></div>'; return; }
    aiPrefetch(stems, D);
    (function next() {
      host.innerHTML = '';
      if (n >= LEN) {
        host.innerHTML = '<div class="feedback ok" tabindex="-1"><h2 style="margin-top:0">Practice done: ' + right + ' of ' + LEN + '</h2>' + (aiCount ? '<p>' + aiCount + ' of these were new AI questions.</p>' : '') + '<p>Your topic scores and difficulty level are updated.</p><div class="row"><a class="btn" href="#/practice' + (D ? '/' + D.id : '') + '" id="again">Another 10</a><a class="btn secondary" href="#/home">Home</a></div></div>';
        el('#again', host).addEventListener('click', function (e) { e.preventDefault(); route(true); });
        el('.feedback', host).focus(); E.save(); return;
      }
      var label = 'Question ' + (n + 1) + ' of ' + LEN, done = function (c) { if (c) right++; n++; next(); focusTop(); };
      // Alternate: use a ready AI question on even turns, bank items otherwise (and whenever AI isn't ready).
      if (AI.ready && n % 2 === 1) {
        var q = AI.ready; AI.ready = null; aiCount++; stems.push(q.stem);
        renderItem(host, q.id, {
          item: q, label: label, badge: 'New AI question. Auto-checked against the course\'s cited facts by two independent AI reviews. Not yet reviewed by a safety professional.',
          nextLabel: n + 1 < LEN ? 'Next question' : 'Finish',
          onRecord: function (c, conf) { E.recordAI(q.stmt, q.domain, c, conf); },
          onReport: function (btn) {
            btn.disabled = true; btn.textContent = 'Sending...';
            aiFetch('/v1/report', { id: q.id, note: 'Learner report from course ' + C.meta.version }, 8000)
              .then(function () { btn.textContent = 'Reported. Thank you.'; announce('Report sent.'); }, function () { btn.textContent = 'Could not send. Try again later.'; btn.disabled = false; });
          },
          onDone: done
        });
        aiPrefetch(stems, D);
        return;
      }
      var pick = E.nextAdaptive(recent, D && D.id);
      if (!pick) { recent = []; pick = E.nextAdaptive(recent, D && D.id); }
      if (!pick) { host.innerHTML = '<div class="card"><p>No more practice questions for the topics you\'ve reached. Start the next lesson to unlock more.</p><a class="btn" href="#/home">Home</a></div>'; return; }
      recent.push(pick.id); stems.push(C.items[pick.id].stem);
      renderItem(host, pick.id, { label: label, nextLabel: n + 1 < LEN ? 'Next question' : 'Finish', onRecord: function (c, conf) { E.record(pick.id, c, conf); E.adapt(pick.stmt.split('-')[0], c); }, onDone: done });
      aiPrefetch(stems, D);
    })();
  }


  /* ----- final practice exam (timed, BCSP-style: no feedback until the end) ----- */
  var XT = null;
  function fmtMs(ms) { var t = Math.ceil(ms / 1000), h = Math.floor(t / 3600), m = Math.floor(t % 3600 / 60), sec = t % 60; return (h ? h + ':' + (m < 10 ? '0' : '') : '') + m + ':' + (sec < 10 ? '0' : '') + sec; }
  function examWeights() { return C.domains.map(function (d) { var n = C.exam.ids.filter(function (id) { return C.exam.items[id].domain === d.id; }).length; return { d: d, n: n }; }); }
  function viewExam(sub) {
    var X = C.exam; if (!X || !X.count) return page('Practice exam', '<p>The practice exam isn\'t available in this build.</p>', 'home');
    if (sub === 'results') return viewExamResults(null);
    if (E.state.ex) { if (E.examLeftMs() <= 0) { var out = E.examSubmit(); return viewExamResults(out); } return examQuestion(); }
    var last = (E.state.xh || []).slice(-1)[0];
    var html = '<div class="card hero"><p class="eyebrow">Final practice exam</p><h2 class="hero-title">' + X.count + ' questions · ' + (X.minutes / 60) + ' hours · all five domains</h2>' +
      '<button type="button" class="btn gold big" id="xstart">Start the exam</button></div>' +
      '<div class="card"><h2 class="card-title">How it works, like the real STS-C</h2><ul>' +
      '<li>Single best answer, four options. No feedback until you finish.</li>' +
      '<li>The clock runs for ' + (X.minutes / 60) + ' hours from the moment you start, even if you leave the page. Your answers are saved as you go.</li>' +
      '<li>Flag any question to come back to it. Use <strong>Review all</strong> to jump around and see what\'s unanswered.</li>' +
      '<li>Wrong answers don\'t cost extra, so answer every question.</li>' +
      '<li>These 100 questions are never used in lessons or practice, so the score is a fair check.</li></ul>' +
      '<p class="small muted">' + esc(X.readyNote) + ' ' + esc(X.countNote) + '</p></div>' +
      '<div class="card"><h2 class="card-title">Questions by domain (STSC7 blueprint)</h2><table class="xtable"><thead><tr><th scope="col">Domain</th><th scope="col">Questions</th></tr></thead><tbody>' +
      examWeights().map(function (w) { return '<tr><td>' + chip(w.d.id) + ' ' + esc(w.d.name) + '</td><td>' + w.n + '</td></tr>'; }).join('') + '</tbody></table></div>' +
      (last ? '<div class="card"><h2 class="card-title">Your last attempt</h2><p><strong>' + last.s + '%</strong> (' + last.n + ' of ' + X.count + ') on ' + new Date(last.d).toLocaleDateString() + '.</p><a class="btn secondary" href="#/exam/results">See results and review</a></div>' : '');
    page('Practice exam', html, 'home');
    el('#xstart').addEventListener('click', function () { E.examStart(); examQuestion(); });
  }
  function examTimer(host) {
    if (XT) clearInterval(XT);
    var warned = {};
    function tick() {
      var t = el('#xtime'); if (!t || !E.state.ex) { clearInterval(XT); XT = null; return; }
      var left = E.examLeftMs(); t.textContent = fmtMs(left);
      [30, 10, 5, 1].forEach(function (m) { if (left <= m * 60000 && !warned[m]) { warned[m] = 1; if (left > (m - 1) * 60000 + 1000 || m === 1) announce(m + ' minute' + (m > 1 ? 's' : '') + ' left.'); } });
      if (left <= 60000 * 5) t.parentNode.classList.add('low');
      if (left <= 0) { clearInterval(XT); XT = null; announce('Time is up. Your exam was submitted.'); viewExamResults(E.examSubmit()); }
    }
    tick(); XT = setInterval(tick, 1000);
  }
  function examQuestion(showGrid) {
    var x = E.state.ex, order = E.examOrder(x.sd), N = order.length, pos = Math.max(0, Math.min(N - 1, x.c || 0));
    var answered = x.a.split('').filter(function (c) { return c !== '-'; }).length;
    var bar = '<div class="xbar"><span class="xtime" role="timer" aria-label="Time left"><span aria-hidden="true">&#9201;</span> <span id="xtime"></span></span><span class="xcount">' + answered + ' of ' + N + ' answered</span><button type="button" class="btn secondary" id="xgrid" aria-expanded="' + (showGrid ? 'true' : 'false') + '">' + (showGrid ? 'Back to question' : 'Review all') + '</button></div>';
    if (showGrid) {
      var html = bar + '<h2 class="card-title">Review all questions</h2><p class="small">Tap a number to go to it. <span class="xkey"><span class="xs ans"></span> answered</span> <span class="xkey"><span class="xs flag"></span> flagged</span> <span class="xkey"><span class="xs"></span> not answered</span></p><ol class="xgrid">' +
        order.map(function (id, i) { var a = x.a[i] !== '-', f = x.f.indexOf(i) >= 0; return '<li><button type="button" data-go="' + i + '" class="xs' + (a ? ' ans' : '') + (f ? ' flag' : '') + (i === pos ? ' cur' : '') + '" aria-label="Question ' + (i + 1) + (a ? ', answered' : ', not answered') + (f ? ', flagged' : '') + '">' + (i + 1) + '</button></li>'; }).join('') + '</ol>' +
        '<div class="card"><p><strong>' + (N - answered) + '</strong> not answered · <strong>' + x.f.length + '</strong> flagged.</p><button type="button" class="btn gold" id="xsubmit">Submit exam</button></div>';
      page('Practice exam', html, 'home'); main.classList.add('wide');
      els('[data-go]').forEach(function (b) { b.addEventListener('click', function () { x.c = +b.dataset.go; E.save(); examQuestion(); }); });
    } else {
      var id = order[pos], it = C.exam.items[id], name = 'xq' + pos, ch = x.a[pos] === '-' ? null : +x.a[pos], fl = x.f.indexOf(pos) >= 0;
      var html2 = bar + '<div class="qhead"><p class="eyebrow">Question ' + (pos + 1) + ' of ' + N + '</p><span class="qbar" aria-hidden="true"><span style="width:' + (100 * (pos + 1) / N) + '%"></span></span></div>' +
        '<fieldset class="q" data-exam="' + esc(id) + '"><legend>' + inline(it.stem) + '</legend>' +
        it.options.map(function (o, i) { return '<label class="opt" data-i="' + i + '"><input type="radio" name="' + name + '" value="' + i + '"' + (ch === i ? ' checked' : '') + '><span class="letter">' + LET[i] + '</span><span>' + esc(o.t) + '</span></label>'; }).join('') + '</fieldset>' +
        '<div class="xnav actions"><button type="button" class="btn secondary" id="xprev"' + (pos === 0 ? ' disabled' : '') + '>Previous</button><button type="button" class="btn secondary flagbtn" id="xflag" aria-pressed="' + fl + '">' + (fl ? '&#9873; Flagged' : '&#9872; Flag') + '</button>' +
        (pos < N - 1 ? '<button type="button" class="btn" id="xnext">Next</button>' : '<button type="button" class="btn gold" id="xend">Review and submit</button>') + '</div>';
      page('Practice exam', html2, 'home');
      els('input', main).forEach(function (inp) { inp.addEventListener('change', function () { E.examAnswer(pos, +inp.value); E.save(); var c = el('.xcount'); if (c) c.textContent = x.a.split('').filter(function (q) { return q !== '-'; }).length + ' of ' + N + ' answered'; }); });
      el('#xflag').addEventListener('click', function () { var on = E.examFlag(pos); E.save(); this.setAttribute('aria-pressed', on); this.innerHTML = on ? '&#9873; Flagged' : '&#9872; Flag'; announce(on ? 'Flagged.' : 'Flag removed.'); });
      var pv = el('#xprev'); if (pv) pv.addEventListener('click', function () { x.c = pos - 1; E.save(); examQuestion(); });
      var nx = el('#xnext'); if (nx) nx.addEventListener('click', function () { x.c = pos + 1; E.save(); examQuestion(); });
      var en = el('#xend'); if (en) en.addEventListener('click', function () { examQuestion(true); });
    }
    el('#xgrid').addEventListener('click', function () { examQuestion(!showGrid); });
    var sb = el('#xsubmit');
    if (sb) sb.addEventListener('click', function () {
      var left = N - x.a.split('').filter(function (c) { return c !== '-'; }).length;
      if (left && !sb.dataset.armed) { sb.dataset.armed = '1'; sb.textContent = left + ' unanswered. Tap again to submit anyway'; announce(sb.textContent); return; }
      viewExamResults(E.examSubmit());
    });
    examTimer();
  }
  function viewExamResults(out) {
    if (XT) { clearInterval(XT); XT = null; }
    var X = C.exam, last = (E.state.xh || []).slice(-1)[0], rows = out ? out.rows : E.examLastRows();
    if (!last || !rows) return page('Exam results', '<div class="card"><p>No finished exam yet.</p><a class="btn" href="#/exam">Go to the practice exam</a></div>', 'home');
    var ready = last.s >= X.readyPct ? ['ok', 'Strong result. You look ready for exam day.'] : last.s >= X.readyPct - 10 ? ['mid', 'Close. Shore up your weakest domains, then retake.'] : ['no', 'Keep studying. Work on the weakest domains below, then retake.'];
    var doms = C.domains.map(function (d) { return { d: d, p: last.dm[d.id], n: rows.filter(function (r) { return C.exam.items[r.id].domain === d.id; }).length }; }).filter(function (x) { return x.n; });
    var weakest = doms.slice().sort(function (a, b) { return a.p - b.p; })[0];
    var html = '<div class="card result ' + ready[0] + '"><p class="eyebrow">Your score</p><p class="bigscore">' + last.s + '%</p><p><strong>' + last.n + ' of ' + rows.length + ' correct</strong> · ' + last.used + ' of ' + X.minutes + ' minutes used</p><p>' + ready[1] + '</p><p class="small muted">' + esc(X.readyNote) + '</p></div>' +
      '<div class="card"><h2 class="card-title">By domain</h2><ul class="heat">' + doms.map(function (x) {
        var lv = x.p >= 80 ? 'high' : x.p >= 60 ? 'mid' : 'low';
        return '<li class="lvl-' + lv + '"><span class="heat-name">' + chip(x.d.id) + '<span class="small">' + x.n + ' questions</span></span><span class="lvl">' + x.p + '%</span><span class="bar" aria-hidden="true"><span style="width:' + x.p + '%"></span></span><a class="heat-link" href="#/practice/' + x.d.id + '">Practice<span class="sr-only"> ' + esc(x.d.name) + '</span></a></li>';
      }).join('') + '</ul>' + (weakest ? '<p><a class="btn" href="#/practice/' + weakest.d.id + '">Practice my weakest domain: ' + esc(weakest.d.short) + '</a></p>' : '') + '</div>' +
      '<h2 class="section-title">Review every question</h2><div class="row"><button type="button" class="btn secondary" id="xmiss" aria-pressed="false">Show missed only</button><a class="btn secondary" href="#/exam">Retake the exam</a></div><ol class="xreview">' +
      rows.map(function (r, i) {
        var it = C.exam.items[r.id];
        return '<li class="' + (r.ok ? 'ok' : 'miss') + '"><details><summary><span class="fb-ico" aria-hidden="true">' + (r.ok ? '&#10003;' : '&#10007;') + '</span><span>Q' + (i + 1) + ' ' + (r.ok ? 'Correct' : r.chosen === null ? 'Not answered' : 'Missed') + ': ' + esc(it.stem.length > 90 ? it.stem.slice(0, 88) + '…' : it.stem) + '</span></summary>' +
          '<p><strong>' + inline(it.stem) + '</strong></p><ul class="why-list">' + it.options.map(function (o, k) { return '<li' + (k === it.key ? ' class="good"' : k === r.chosen ? ' class="bad"' : '') + '><span class="tag">' + LET[k] + (k === it.key ? ' (best answer)' : '') + (k === r.chosen ? ' (your answer)' : '') + ':</span> ' + esc(o.t) + '<br><span class="small">' + esc(o.r) + '</span></li>'; }).join('') + '</ul>' +
          '<div class="tipbox"><p class="fb-label">Coach\'s tip</p><p>' + esc(it.tip) + '</p></div><p class="small muted">Reference: ' + esc(it.ref) + '</p>' + (it.more && resource(it.more) ? '<p class="go-deeper small"><strong>Go deeper (free):</strong> ' + resLink(resource(it.more)) + '</p>' : '') + '</details></li>';
      }).join('') + '</ol>';
    page('Exam results', html, 'home');
    el('#xmiss').addEventListener('click', function () { var on = this.getAttribute('aria-pressed') !== 'true'; this.setAttribute('aria-pressed', on); this.textContent = on ? 'Show all questions' : 'Show missed only'; main.querySelector('.xreview').classList.toggle('missed-only', on); });
    if (location.hash !== '#/exam/results') history.replaceState(null, '', '#/exam/results');
  }

  /* ----- flashcards ----- */
  function viewFlash() {
    var due = shuffle(E.fcDue()), i = 0;
    page('Flashcards', '<p>Tap the card to flip it, then be honest with yourself.</p><div id="fc"></div>', 'flash');
    var host = el('#fc');
    function show() {
      if (i >= due.length) { host.innerHTML = '<div class="card"><p>No more cards due. They\'ll come back on a schedule.</p><a class="btn" href="#/home">Home</a></div>'; return; }
      var c = C.flashcards[due[i]];
      host.innerHTML = '<p class="small muted">' + (i + 1) + ' of ' + due.length + ' · ' + chip(c.domain) + '</p><button type="button" class="flash" aria-live="polite" aria-label="Flashcard. ' + esc(c.front) + '. Tap to flip.">' + esc(c.front) + '</button><div class="row end rate" hidden style="margin-top:.8rem"><button class="btn secondary" data-r="0" type="button">Not yet</button><button class="btn" data-r="1" type="button">Got it</button></div>';
      var card = el('.flash', host);
      card.addEventListener('click', function () {
        card.classList.add('back'); card.removeAttribute('aria-label');
        card.innerHTML = '<span>' + esc(c.back) + '</span>' + (c.diagram ? '<img src="assets/diagrams/' + esc(c.diagram) + '" alt="" style="max-height:180px">' : '') + (c.ref ? '<span class="small muted">' + esc(c.ref) + '</span>' : '');
        el('.rate', host).hidden = false;
      }, { once: true });
      els('[data-r]', host).forEach(function (b) { b.addEventListener('click', function () { E.fcRecord(c.id, b.dataset.r === '1'); E.save(); i++; show(); el('.flash', host) && el('.flash', host).focus(); }); });
    }
    show();
  }

  /* ----- journal ----- */
  function viewJournal() {
    var j = E.state.jr.slice().reverse();
    var label = { reflect: 'Reflection', teach: 'Teach-back', debate: 'Debate', grow: 'Weekly goal' };
    page('Field Journal', '<p>Your reflections, teach-backs and debate answers. Saved on this device' + (SC.version === '2004' ? ' and in your LMS record.' : '.') + '</p>' +
      (j.length ? '<div class="row no-print"><button class="btn secondary" type="button" id="pr">Print journal</button><button class="btn secondary" type="button" id="cp">Copy all</button></div>' + j.map(function (e) {
        return '<div class="card"><p class="eyebrow">' + esc(label[e.k] || e.k) + ' · ' + esc(e.r) + ' · ' + new Date(e.d).toLocaleDateString() + '</p><p style="white-space:pre-wrap">' + esc(e.t) + '</p></div>';
      }).join('') : '<div class="card"><p>Nothing yet. Each lesson ends with a reflection prompt that lands here.</p></div>'), 'journal');
    var pr = el('#pr'); if (pr) pr.addEventListener('click', function () { global.print(); });
    var cp = el('#cp'); if (cp) cp.addEventListener('click', function () {
      var txt = j.map(function (e) { return (label[e.k] || e.k) + ' (' + e.r + ', ' + new Date(e.d).toLocaleDateString() + ')\n' + e.t; }).join('\n\n');
      (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject()).then(function () { announce('Journal copied.'); cp.textContent = 'Copied'; }, function () { announce('Copy is not available here. Use Print instead.'); });
    });
  }

  /* ----- GROW ----- */
  function viewGrow(lessonId) {
    var g = E.state.grow || {}, weak = C.domains.map(function (d) { return { d: d, m: E.mastery(d.id) }; }).filter(function (x) { return x.m.pct !== null; }).sort(function (a, b) { return a.m.pct - b.m.pct; })[0];
    page('Set this week\'s goal', '<div class="coach"><div class="avatar" aria-hidden="true">DM</div><div><p>Four questions. Be specific and be realistic about your week.</p></div></div>' +
      '<form id="gf" class="card"><label class="field" for="g-g">G: Goal. What do you want to get done this week?</label><p class="hint">Example: finish Module 3 and do Daily Review 5 days.</p><input type="text" id="g-g" value="' + esc(g.g || '') + '">' +
      '<label class="field" for="g-r">R: Reality. Where are you now?</label><p class="hint">' + (weak ? 'Your heat map says your weakest area is ' + esc(weak.d.name) + ' (' + weak.m.pct + '%).' : 'Your heat map fills in as you answer questions.') + '</p><input type="text" id="g-r" value="' + esc(g.r || '') + '">' +
      '<label class="field" for="g-o">O: Options. What could you do? List a few.</label><input type="text" id="g-o" value="' + esc(g.o || '') + '">' +
      '<label class="field" for="g-w">W: Will. What will you actually do, and when?</label><p class="hint">Example: review on the train Mon–Fri, one lesson Saturday morning.</p><input type="text" id="g-w" value="' + esc(g.w || '') + '">' +
      '<div class="row end" style="margin-top:1rem"><button class="btn" type="submit">Save my goal</button></div></form>', 'home');
    el('#gf').addEventListener('submit', function (e) {
      e.preventDefault();
      E.state.grow = { g: el('#g-g').value, r: el('#g-r').value, o: el('#g-o').value, w: el('#g-w').value, d: Date.now() };
      E.journal('grow', 'Week of ' + new Date().toLocaleDateString(), 'Goal: ' + E.state.grow.g + '\nReality: ' + E.state.grow.r + '\nOptions: ' + E.state.grow.o + '\nWill: ' + E.state.grow.w);
      if (lessonId) E.markInfoDone(lessonId);
      E.save(); location.hash = '#/home';
    });
  }

  /* ----- scenarios and debates ----- */
  function viewMore() {
    page('More', '<div class="card"><h2 style="margin-top:0">"What would you do?" scenarios</h2><ul class="lesson-list">' + C.scenarios.map(function (s) {
      var o = E.state.sc[s.id]; return '<li><a href="#/scenario/' + s.id + '"><span class="status" aria-hidden="true">' + icon(s.domain) + '</span><span class="title">' + esc(s.title) + '<span class="meta"> · ' + esc(domain(s.domain).short) + (o ? ' · finished' : '') + '</span></span></a></li>';
    }).join('') + '</ul></div>' +
      '<div class="card"><h2 style="margin-top:0">Two foremen disagree</h2><ul class="lesson-list">' + C.debates.map(function (d) { return '<li><a href="#/debate/' + d.id + '"><span class="status" aria-hidden="true">' + icon(d.domain) + '</span><span class="title">' + esc(d.title) + '</span></a></li>'; }).join('') + '</ul></div>' +
      '<div class="card"><h2 style="margin-top:0">Go deeper</h2><p>About 20 free official sources (OSHA, NIOSH, BCSP) for the highest-impact topics, with a printable QR sheet.</p><a class="btn secondary" href="#/resources">Open the list</a></div>' +
      '<div class="card"><h2 style="margin-top:0">Printables</h2><ul>' + C.printables.map(function (p) { return '<li><a href="' + p.href + '" target="_blank" rel="noopener">' + esc(p.title) + '</a></li>'; }).join('') + '</ul></div>' +
      '<div class="card photo-slot"><h2 style="margin-top:0">Jobsite photo hazard hunts</h2><p>Coming soon. These will use real, redacted jobsite photos, each with a text version, once the photos are supplied and their answer keys are confirmed by a safety professional.</p></div>' +
      '<div class="card"><h2 style="margin-top:0">Your goal and glossary</h2><div class="row"><a class="btn secondary" href="#/grow">Weekly goal (GROW)</a><a class="btn secondary" href="#/glossary">Glossary</a></div></div>' +
      '<div class="card"><h2 style="margin-top:0">About</h2><p>' + esc(C.meta.disclaimer) + '</p><p class="small muted">Version ' + esc(C.meta.version) + ' · Blueprint ' + esc(C.meta.blueprint) + ' · ' + (SC.connected ? 'Connected to your LMS (SCORM ' + SC.version + ')' : 'Progress saved on this device') + '</p>' +
      '<button class="btn secondary" type="button" id="reset">Reset my progress</button></div>', 'more');
    el('#reset').addEventListener('click', function () {
      var b = el('#reset');
      if (b.dataset.armed) { E.reset(); announce('Progress reset.'); location.hash = '#/home'; }
      else { b.dataset.armed = '1'; b.textContent = 'Tap again to erase all progress on this device'; }
    });
  }
  function viewScenario(id) {
    var s = C.scenarios.find(function (x) { return x.id === id; }); if (!s) return viewMore();
    page(esc(s.title), '<p class="eyebrow">' + chip(s.domain) + ' What would you do?</p><div id="sc"></div>', 'more');
    var host = el('#sc');
    function show(nid) {
      if (nid === 'end') {
        host.innerHTML = '<div class="card accent"><h2 style="margin-top:0">Debrief</h2>' + fmt(s.debrief) + '</div><div class="row"><a class="btn" href="#/more">More scenarios</a><a class="btn secondary" href="#/scenario/' + s.id + '" id="again">Play again</a></div>';
        el('#again').addEventListener('click', function (e) { e.preventDefault(); show(s.start); });
        el('.card', host).tabIndex = -1; el('.card', host).focus(); return;
      }
      var n = s.nodes[nid];
      if (n.outcome) { E.state.sc[s.id] = n.outcome === 'best' ? 2 : Math.max(E.state.sc[s.id] || 0, 1); E.save(); }
      var badge = n.outcome ? '<p class="eyebrow">' + (n.outcome === 'best' ? 'Strong call' : n.outcome === 'ok' ? 'Recovered well' : 'This went badly') + '</p>' : '';
      host.innerHTML = '<div class="card" tabindex="-1">' + badge + fmt(n.text) + '</div>' +
        (n.coach ? '<div class="coach"><div class="avatar" aria-hidden="true">DM</div><div><p><strong>Coach Dee:</strong> ' + esc(n.coach) + '</p></div></div>' : '') +
        '<div class="stack" style="margin-top:1rem">' + n.choices.map(function (c) { return '<button type="button" class="btn ' + (n.outcome ? 'secondary' : '') + ' block" style="text-align:left;justify-content:flex-start" data-next="' + c.next + '">' + esc(c.label) + '</button>'; }).join('') + '</div>';
      els('[data-next]', host).forEach(function (b) { b.addEventListener('click', function () { show(b.dataset.next); }); });
      el('.card', host).focus();
    }
    show(s.start);
  }
  function viewDebate(id) {
    var d = C.debates.find(function (x) { return x.id === id; }); if (!d) return viewMore();
    var prev = E.state.db[d.id];
    page(esc(d.title), '<p class="eyebrow">' + chip(d.domain) + ' Two foremen disagree</p><div class="card">' + fmt(d.setup) + '</div>' +
      '<form id="df"><fieldset class="q"><legend>Who do you side with?</legend>' + d.sides.map(function (s, i) { return '<label class="opt"><input type="radio" name="side" value="' + i + '"' + (prev && prev.s === i ? ' checked' : '') + '><span><strong>' + esc(s.name) + ':</strong> ' + esc(s.position) + '</span></label>'; }).join('') + '</fieldset>' +
      '<label class="field" for="dwhy">' + esc(d.prompt) + '</label><textarea id="dwhy">' + esc(prev ? prev.w : '') + '</textarea>' +
      '<div class="row end" style="margin-top:.8rem"><button class="btn" type="submit">Lock in and see the expert view</button></div></form><div id="dx" tabindex="-1"></div>', 'more');
    el('#df').addEventListener('submit', function (e) {
      e.preventDefault(); var side = el('input[name=side]:checked');
      if (!side || !el('#dwhy').value.trim()) { announce('Pick a side and write at least one reason first.'); el('#dx').innerHTML = '<p class="callout">Pick a side and write at least one reason first. Committing to an answer is the point.</p>'; return; }
      E.state.db[d.id] = { s: +side.value, w: el('#dwhy').value }; E.journal('debate', d.id, d.sides[+side.value].name + ': ' + el('#dwhy').value); E.save();
      el('#dx').innerHTML = '<div class="card accent"><h2 style="margin-top:0">Expert view</h2>' + fmt(d.expert) + '</div>'; el('#dx').focus();
    });
  }
  function viewResources() {
    var html = '<p>Free, official sources for the highest-impact topics only. Each one was opened and read to confirm it supports what the course teaches. On paper, use the <a href="print/go-deeper.html" target="_blank" rel="noopener">printable QR sheet</a>.</p>';
    C.domains.forEach(function (d) {
      var rs = (C.resources || []).filter(function (r) { return r.domain === d.id; });
      if (!rs.length) return;
      html += '<div class="card"><h2 class="card-title">' + chip(d.id) + ' ' + esc(d.name) + '</h2><ul class="res-list">' + rs.map(function (r) {
        return '<li><p class="res-title">' + resLink(r) + '</p><p class="small"><span class="tag-kind">' + esc(r.kind) + '</span> ' + esc(r.supports) + '</p></li>';
      }).join('') + '</ul></div>';
    });
    page('Go deeper', html, 'more');
  }
  function viewGlossary() {
    page('Glossary', '<dl>' + Object.keys(C.glossary).sort(function (a, b) { return a.localeCompare(b); }).map(function (k) { return '<div class="card"><dt><strong>' + esc(k) + '</strong></dt><dd style="margin:0">' + esc(C.glossary[k]) + '</dd></div>'; }).join('') + '</dl>', 'more');
  }

  /* ---------- router ---------- */
  function route(force) {
    var hsh = location.hash || '', parts = hsh.replace(/^#\/?/, '').split('/');
    if (!E.state.seenTitle && parts[0] !== 'home') return viewTitle();
    switch (parts[0]) {
      case 'title': return viewTitle();
      case 'lesson': return viewLesson(parts[1], parts[2]);
      case 'review': return viewReview();
      case 'practice': return viewPractice(parts[1]);
      case 'exam': return viewExam(parts[1]);
      case 'flashcards': return viewFlash();
      case 'journal': return viewJournal();
      case 'grow': return viewGrow();
      case 'more': return viewMore();
      case 'scenario': return viewScenario(parts[1]);
      case 'debate': return viewDebate(parts[1]);
      case 'glossary': return viewGlossary();
      case 'resources': return viewResources();
      default: E.state.loc = ''; return viewHome();
    }
  }

  function boot() {
    main = el('#main'); live = el('#live'); dlg = el('#dlg');
    SC.init(global.CSC_PACKAGE);
    E.load();
    doc.addEventListener('click', function (e) { var t = e.target.closest && e.target.closest('button.term'); if (t) { e.preventDefault(); openTerm(t.dataset.term); } });
    dlg.addEventListener('click', function (e) { if (e.target.hasAttribute('data-close') || e.target === dlg) dlg.close(); });
    global.addEventListener('hashchange', function () { route(); });
    global.addEventListener('pagehide', function () { E.save(); SC.finish(); });
    global.addEventListener('beforeunload', function () { E.save(); SC.finish(); });
    // Resume: bookmark from LMS or local state
    if (!location.hash && E.state.seenTitle && E.state.loc) location.hash = E.state.loc;
    route();
    E.save();
  }
  global.CSC_APP = { route: route, renderItem: renderItem };
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', boot); else boot();
})(window);
