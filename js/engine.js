/* Retention engine + state store. Pure logic, no DOM. Runs fully offline. */
(function (global) {
  'use strict';
  var C = global.COURSE, SC = global.CSC_SCORM;
  var KEY = 'csc-stsc-v1';
  var INTERVALS = [0, 1, 3, 7, 14, 30]; // days for Leitner boxes 0..5 (box 0 = due again today)
  var DAY = 86400000;
  function today() { return Math.floor((Date.now() + (global.CSC_DAY_OFFSET || 0) * DAY) / DAY); }

  function fresh() {
    return { v: 1, ts: 0, seenTitle: 0, loc: '', les: {}, it: {}, fc: {}, dm: {}, cal: [0, 0, 0, 0, 0, 0], jr: [], grow: null, sc: {}, db: {}, rv: { d: 0, n: 0 }, ai: { lv: {}, st: {}, h: [] } };
  }
  var state = fresh();

  /* ---------- compact codec (keeps SCORM 1.2 suspend_data under 4096 chars) ---------- */
  var b36 = function (n, w) { var s = Math.max(0, n).toString(36); while (s.length < w) s = '0' + s; return s; };
  var idx = {}; (C.itemOrder || []).forEach(function (id, i) { idx[id] = i; });
  var fidx = {}; (C.fcOrder || []).forEach(function (id, i) { fidx[id] = i; });
  // item record: [box, due, flags, right, wrong]; flags bit1 = high-confidence miss pending
  function encMap(map, order, index) {
    var base = today() - 400, out = '';
    Object.keys(map).forEach(function (id) {
      if (!(id in index)) return; var r = map[id];
      out += b36(index[id], 2) + r[0] + b36(r[1] - base, 3) + (r[2] || 0) + b36(Math.min(r[3] || 0, 35), 1) + b36(Math.min(r[4] || 0, 35), 1);
    });
    return b36(base, 4) + out;
  }
  function decMap(str, order) {
    var map = {}; if (!str) return map;
    var base = parseInt(str.slice(0, 4), 36);
    for (var i = 4; i + 9 <= str.length; i += 9) {
      var id = order[parseInt(str.slice(i, i + 2), 36)]; if (!id) continue;
      map[id] = [+str[i + 2], base + parseInt(str.slice(i + 3, i + 6), 36), +str[i + 6], parseInt(str[i + 7], 36), parseInt(str[i + 8], 36)];
    }
    return map;
  }
  function serialize(limit) {
    var o = JSON.parse(JSON.stringify(state));
    o.it = encMap(state.it, C.itemOrder, idx); o.fc = encMap(state.fc, C.fcOrder, fidx);
    var s = JSON.stringify(o);
    if (s.length > limit) { o.jr = []; o.trim = 1; s = JSON.stringify(o); }            // journal stays on this device only
    if (s.length > limit && o.ai && o.ai.h) { o.ai.h = o.ai.h.slice(-15); s = JSON.stringify(o); }   // smart-practice history
    if (s.length > limit && o.xlast) { delete o.xlast; s = JSON.stringify(o); }                     // last exam review stays local
    if (s.length > limit && o.xh) { o.xh = o.xh.slice(-2); s = JSON.stringify(o); }                    // exam history
    if (s.length > limit) { o.db = {}; o.sc = {}; s = JSON.stringify(o); }
    if (s.length > limit) { Object.keys(o.dm).forEach(function (k) { o.dm[k] = o.dm[k].slice(-10); }); s = JSON.stringify(o); }
    return s;
  }
  function deserialize(s) {
    var o = JSON.parse(s); var st = fresh();
    Object.keys(o).forEach(function (k) { st[k] = o[k]; });
    st.it = typeof o.it === 'string' ? decMap(o.it, C.itemOrder) : (o.it || {});
    st.fc = typeof o.fc === 'string' ? decMap(o.fc, C.fcOrder) : (o.fc || {});
    return st;
  }

  var E = {
    get state() { return state; },
    today: today,
    load: function () {
      var local = null, lms = null;
      try { var l = global.localStorage.getItem(KEY); if (l) local = deserialize(l); } catch (e) { }
      if (SC.connected) { var sd = SC.getSuspend(); if (sd) { try { lms = deserialize(sd); } catch (e) { } } }
      if (lms) {
        state = lms;
        if (local && (!lms.jr || !lms.jr.length) && local.jr && local.jr.length) state.jr = local.jr; // journal kept locally when LMS is small
      } else if (local) state = local;
      if (SC.connected) { var loc = SC.getLocation(); if (loc) state.loc = loc; }
      return state;
    },
    save: function () {
      state.ts = Date.now();
      try { global.localStorage.setItem(KEY, serialize(Infinity)); } catch (e) { }
      if (SC.connected) {
        SC.setSuspend(serialize(SC.suspendLimit - 96));
        if (state.loc) SC.setLocation(state.loc);
        var r = E.courseResult(); SC.report(r.score, r.complete, r.complete ? r.score >= C.meta.threshold : null, r.progress);
        SC.commit();
      }
    },
    reset: function () { state = fresh(); E.save(); },
    serializedSize: function (limit) { return serialize(limit || Infinity).length; },

    /* ---------- answers + Leitner scheduling ---------- */
    /** conf: 0 Sure, 1 Think so, 2 Guessing */
    record: function (itemId, correct, conf) {
      var t = today(), r = state.it[itemId] || [0, t, 0, 0, 0];
      if (correct) {
        r[0] = conf === 2 ? Math.max(1, r[0]) : Math.min(5, r[0] + 1);
        r[1] = t + INTERVALS[r[0]]; r[2] = 0; r[3]++;
      } else {
        r[0] = 0; r[1] = t; r[2] = conf === 0 ? 1 : 0; r[4]++;
      }
      state.it[itemId] = r;
      var it = C.items[itemId], d = it && it.domain;
      if (d) { var h = (state.dm[d] || '') + (correct ? '1' : '0'); state.dm[d] = h.slice(-20); }
      state.cal[(conf || 0) * 2 + (correct ? 0 : 1)]++;
    },
    isDue: function (id) { var r = state.it[id]; return r && r[1] <= today(); },
    /** Daily review: due items first (high-confidence misses first), interleaved by domain, capped. */
    reviewQueue: function (max, excludeLesson) {
      max = max || 12;
      var due = Object.keys(state.it).filter(function (id) {
        var it = C.items[id]; return it && it.use !== 'check' && E.isDue(id) && (!excludeLesson || it.lesson !== excludeLesson);
      });
      due.sort(function (a, b) { var ra = state.it[a], rb = state.it[b]; return (rb[2] - ra[2]) || (ra[1] - rb[1]) || (ra[0] - rb[0]); });
      return E.interleave(due).slice(0, max);
    },
    interleave: function (ids) {
      var out = [], pool = ids.slice(), last = null;
      while (pool.length) {
        var i = pool.findIndex(function (id) { return C.items[id].domain !== last; });
        if (i < 0) i = 0;
        var id = pool.splice(i, 1)[0]; out.push(id); last = C.items[id].domain;
      }
      return out;
    },
    /** Activate step: up to n due items from OTHER lessons; if none are due, items seen in earlier lessons. */
    warmup: function (lessonId, n) {
      var q = E.reviewQueue(n, lessonId);
      if (q.length < n) {
        var seen = Object.keys(state.it).filter(function (id) { return C.items[id] && C.items[id].use !== 'check' && C.items[id].lesson !== lessonId && q.indexOf(id) < 0; });
        seen.sort(function (a, b) { return state.it[a][1] - state.it[b][1]; });
        q = q.concat(seen.slice(0, n - q.length));
      }
      return q;
    },

    /* ---------- exit tickets ---------- */
    drawExit: function (lesson) {
      var pool = lesson.exit_pool.slice(), L = state.les[lesson.id] || {}, last = L.last || [];
      // priority: not in last attempt, then not yet answered correctly, then random
      function pri(id) { var r = state.it[id]; return (last.indexOf(id) >= 0 ? 4 : 0) + (r && r[3] > 0 ? 2 : 0) + Math.random(); }
      pool.sort(function (a, b) { return pri(a) - pri(b); });
      function ok(set) {
        var apply = set.filter(function (id) { return /Apply|Analyze/.test(C.items[id].bloom); }).length;
        var scen = set.filter(function (id) { return C.items[id].format === 'scenario'; }).length;
        return apply >= 1 && scen >= 2;
      }
      for (var i = 0; i < pool.length; i++) for (var j = i + 1; j < pool.length; j++) for (var k = j + 1; k < pool.length; k++) {
        var s = [pool[i], pool[j], pool[k]]; if (ok(s)) return s;
      }
      return pool.slice(0, 3);
    },
    finishExit: function (lessonId, ids, nCorrect) {
      var L = state.les[lessonId] || (state.les[lessonId] = { best: 0, att: 0, done: 0 });
      var pct = Math.round(100 * nCorrect / ids.length);
      L.att++; L.last = ids; L.best = Math.max(L.best || 0, pct);
      if (pct >= C.meta.threshold) L.done = 1;
      return pct;
    },
    lessonDone: function (id) { var L = state.les[id]; return !!(L && L.done); },
    markInfoDone: function (id) { var L = state.les[id] || (state.les[id] = { best: 100, att: 1 }); L.done = 1; L.best = 100; },
    isUnlocked: function (mod, i) {
      if (i === 0) return true;
      var prev = mod.lessons[i - 1]; if (prev.kind === 'lesson' && !E.lessonDone(prev.id)) return false; // previous lesson only, so testing out works
      return true;
    },

    /* ---------- mastery + recommendations ---------- */
    mastery: function (domainId) {
      var h = state.dm[domainId] || '';
      if (h.length < 3) return { pct: null, n: h.length, level: 'none', label: 'Not started' };
      var w = 0, s = 0; for (var i = 0; i < h.length; i++) { var wt = 1 + i / h.length; w += wt; s += h[i] === '1' ? wt : 0; }
      var pct = Math.round(100 * s / w);
      var level = pct >= 80 ? 'high' : pct >= 60 ? 'mid' : 'low';
      return { pct: pct, n: h.length, level: level, label: level === 'high' ? 'Strong' : level === 'mid' ? 'Getting close' : 'Needs work' };
    },
    calibration: function () { var c = state.cal; return { sureRight: c[0], sureWrong: c[1], thinkRight: c[2], thinkWrong: c[3], guessRight: c[4], guessWrong: c[5] }; },
    nextBest: function () {
      var recs = [], due = E.reviewQueue(12);
      if (due.length) recs.push({ kind: 'review', text: 'Daily Review: ' + due.length + ' question' + (due.length > 1 ? 's are' : ' is') + ' due.', href: '#/review' });
      // weakest started built domain
      var weakest = null;
      C.domains.forEach(function (d) { var m = E.mastery(d.id); if (m.pct !== null && (!weakest || m.pct < weakest.m.pct)) weakest = { d: d, m: m }; });
      var nextLesson = null;
      C.modules.forEach(function (mod) {
        if (mod.status !== 'built' || nextLesson) return;
        if (weakest && mod.domain !== weakest.d.id && weakest.m.pct < 80) return;
        mod.lessons.forEach(function (l, i) { if (!nextLesson && l.kind !== 'diagnostic' && !E.lessonDone(l.id) && E.isUnlocked(mod, i)) nextLesson = { mod: mod, l: l }; });
      });
      if (!nextLesson) C.modules.forEach(function (mod) {
        if (mod.status !== 'built') return;
        mod.lessons.forEach(function (l, i) { if (!nextLesson && l.kind !== 'diagnostic' && !E.lessonDone(l.id) && E.isUnlocked(mod, i)) nextLesson = { mod: mod, l: l }; });
      });
      if (weakest && weakest.m.pct < 80) recs.push({ kind: 'weak', text: 'Your weakest area so far is ' + weakest.d.name + ' (' + weakest.m.pct + '%).' + (nextLesson && nextLesson.mod.domain === weakest.d.id ? '' : ' Review its flashcards.'), href: nextLesson && nextLesson.mod.domain === weakest.d.id ? '#/lesson/' + nextLesson.l.id : '#/flashcards' });
      if (nextLesson) recs.push({ kind: 'lesson', text: 'Next lesson: ' + nextLesson.l.title, href: '#/lesson/' + nextLesson.l.id });
      var cal = E.calibration(); if (cal.sureWrong >= 3) recs.push({ kind: 'cal', text: 'You were "Sure" and wrong ' + cal.sureWrong + ' times. Those questions come back first in review.', href: '#/review' });
      return recs.slice(0, 3);
    },

    /* ---------- adaptive practice ---------- */
    /** Per-statement mastery from answer history (items carry their blueprint statement). */
    stmtMastery: function () {
      var out = {};
      Object.keys(state.it).forEach(function (id) {
        var it = C.items[id]; if (!it || !it.stmt) return; var r = state.it[id];
        var m = out[it.stmt] || (out[it.stmt] = { right: 0, wrong: 0 }); m.right += r[3]; m.wrong += r[4];
      });
      (state.ai && state.ai.h || []).forEach(function (h) { var m = out[h.s] || (out[h.s] = { right: 0, wrong: 0 }); if (h.c) m.right++; else m.wrong++; });
      Object.keys(out).forEach(function (k) { var m = out[k]; m.pct = Math.round(100 * (m.right + 1) / (m.right + m.wrong + 2)); }); // smoothed
      return out;
    },
    /** Difficulty level per domain (1-3): two right in a row steps up, a miss steps down. */
    level: function (d) { var a = state.ai || {}; return (a.lv && a.lv[d]) || 2; },
    adapt: function (d, correct) {
      var a = state.ai || (state.ai = {}); a.lv = a.lv || {}; a.st = a.st || {};
      var lv = a.lv[d] || 2, streak = a.st[d] || 0;
      if (correct) { streak++; if (streak >= 2 && lv < 3) { lv++; streak = 0; } } else { streak = 0; if (lv > 1) lv--; }
      a.lv[d] = lv; a.st[d] = streak;
    },
    recordAI: function (stmt, domain, correct, conf) {
      var a = state.ai || (state.ai = {}); a.h = (a.h || []).concat([{ s: stmt, c: correct ? 1 : 0 }]).slice(-60);
      var h = (state.dm[domain] || '') + (correct ? '1' : '0'); state.dm[domain] = h.slice(-20);
      state.cal[(conf || 0) * 2 + (correct ? 0 : 1)]++;
      E.adapt(domain, correct);
    },
    /** Statements a learner has reached (any lesson started), weakest first. */
    weakStatements: function () {
      var sm = E.stmtMastery(), reached = {};
      C.modules.forEach(function (m) { if (m.status === 'built' && m.domain) m.lessons.forEach(function (l) { if (state.les[l.id] || Object.keys(state.it).some(function (id) { return C.items[id] && C.items[id].lesson === l.id; })) (l.statements || []).forEach(function (s) { reached[s] = 1; }); }); });
      // Practice-bank items (domains without lessons yet) are always reachable.
      Object.keys(C.items).forEach(function (id) { var it = C.items[id]; if (it.use === 'bank' && it.stmt) reached[it.stmt] = 1; });
      return Object.keys(reached).sort(function (a, b) { return ((sm[a] || { pct: 50 }).pct - (sm[b] || { pct: 50 }).pct) || (Math.random() - .5); });
    },
    /** Pick the next bank item for adaptive practice: weakest statement, near current difficulty, not seen recently.
     *  Unseen exit-ticket items from lessons not yet mastered are held back so exit tickets stay fresh. */
    nextAdaptive: function (recent, dom) {
      recent = recent || [];
      var weak = E.weakStatements().filter(function (s) { return !dom || s.split('-')[0] === dom; });
      for (var w = 0; w < weak.length; w++) {
        var s = weak[w], d = s.split('-')[0], lv = E.level(d);
        var pool = Object.keys(C.items).filter(function (id) {
          var it = C.items[id]; if (it.stmt !== s || recent.indexOf(id) >= 0 || it.use === 'check') return false;
          if (it.use === 'exit' && !state.it[id] && !E.lessonDone(it.lesson)) return false;
          return true;
        });
        if (!pool.length) continue;
        pool.sort(function (a, b) {
          var ia = C.items[a], ib = C.items[b], ra = state.it[a], rb = state.it[b];
          var sa = Math.abs(ia.diff - lv) * 3 + (ra ? (ra[2] ? -4 : 0) + (ra[4] > ra[3] ? -2 : 1) + (E.isDue(a) ? -1 : 1) : 0) + Math.random();
          var sb = Math.abs(ib.diff - lv) * 3 + (rb ? (rb[2] ? -4 : 0) + (rb[4] > rb[3] ? -2 : 1) + (E.isDue(b) ? -1 : 1) : 0) + Math.random();
          return sa - sb;
        });
        return { id: pool[0], stmt: s, level: lv };
      }
      return null;
    },

    /* ---------- final exam ----------
       state.ex = { t: start ms, sd: seed, a: answers ('-' or '0'-'3', one char per question), f: flagged positions, c: current position }
       state.xh = [{ d: finish ms, s: score %, n: correct, dm: { D1: % ... } }] (last 5) */
    examOrder: function (seed) {
      var ids = C.exam.ids.slice(), r = seed >>> 0;
      function rnd() { r = (r + 0x6D2B79F5) >>> 0; var t = r; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
      for (var i = ids.length - 1; i > 0; i--) { var j = Math.floor(rnd() * (i + 1)); var x = ids[i]; ids[i] = ids[j]; ids[j] = x; }
      return ids;
    },
    examStart: function () { state.ex = { t: Date.now(), sd: Math.floor(Math.random() * 1e9), a: new Array(C.exam.count + 1).join('-'), f: [], c: 0 }; E.save(); return state.ex; },
    examLeftMs: function () { var x = state.ex; return x ? Math.max(0, x.t + C.exam.minutes * 60000 - Date.now()) : 0; },
    examAnswer: function (pos, opt) { var x = state.ex; x.a = x.a.slice(0, pos) + String(opt) + x.a.slice(pos + 1); },
    examFlag: function (pos) { var x = state.ex, k = x.f.indexOf(pos); if (k >= 0) x.f.splice(k, 1); else x.f.push(pos); return k < 0; },
    examSubmit: function () {
      var x = state.ex; if (!x) return null;
      var order = E.examOrder(x.sd), right = 0, per = {}, rows = [];
      order.forEach(function (id, i) {
        var it = C.exam.items[id], ch = x.a[i] === '-' ? null : +x.a[i], ok = ch === it.key;
        var d = per[it.domain] || (per[it.domain] = { r: 0, n: 0 }); d.n++; if (ok) { d.r++; right++; }
        state.dm[it.domain] = ((state.dm[it.domain] || '') + (ok ? '1' : '0')).slice(-20);
        rows.push({ id: id, chosen: ch, ok: ok });
      });
      var dm = {}; Object.keys(per).forEach(function (k) { dm[k] = Math.round(100 * per[k].r / per[k].n); });
      var res = { d: Date.now(), s: Math.round(100 * right / order.length), n: right, dm: dm, used: Math.min(C.exam.minutes, Math.round((Date.now() - x.t) / 60000)) };
      state.xh = (state.xh || []).concat([res]).slice(-5);
      state.xlast = { sd: x.sd, a: x.a };   // kept so the learner can review the last attempt
      delete state.ex; E.save();
      return { result: res, rows: rows, per: per };
    },
    examLastRows: function () {
      var l = state.xlast; if (!l) return null;
      return E.examOrder(l.sd).map(function (id, i) { var ch = l.a[i] === '-' ? null : +l.a[i]; return { id: id, chosen: ch, ok: ch === C.exam.items[id].key }; });
    },

    /* ---------- flashcards ---------- */
    fcDue: function () { var t = today(); return C.fcOrder.filter(function (id) { var r = state.fc[id]; return !r || r[1] <= t; }); },
    fcRecord: function (id, gotIt) {
      var t = today(), r = state.fc[id] || [0, t, 0, 0, 0];
      if (gotIt) { r[0] = Math.min(5, r[0] + 1); r[1] = t + INTERVALS[r[0]]; r[3]++; } else { r[0] = 0; r[1] = t; r[4]++; }
      state.fc[id] = r;
    },

    /* ---------- journal / goals ---------- */
    journal: function (kind, ref, text) { if (!text || !text.trim()) return; state.jr.push({ d: Date.now(), k: kind, r: ref, t: text.trim().slice(0, 2000) }); },

    /* ---------- LMS result ---------- */
    courseResult: function () {
      var gated = [];
      C.modules.forEach(function (m) { if (m.status === 'built') m.lessons.forEach(function (l) { if (l.kind === 'lesson') gated.push(l.id); }); });
      var done = gated.filter(E.lessonDone).length;
      var score = gated.length ? gated.reduce(function (s, id) { return s + ((state.les[id] && state.les[id].best) || 0); }, 0) / gated.length : 0;
      return { score: score, complete: gated.length > 0 && done === gated.length, progress: gated.length ? done / gated.length : 0, done: done, total: gated.length };
    }
  };
  global.CSC_ENGINE = E;
})(window);
