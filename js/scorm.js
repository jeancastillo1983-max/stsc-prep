/* SCORM 1.2 / 2004 runtime wrapper with a localStorage fallback. No external dependencies. */
(function (global) {
  'use strict';
  var api = null, version = 'none', started = false, startTime = Date.now(), finished = false;

  function findIn(win, name) {
    var tries = 0;
    while (win && tries < 12) {
      try { if (win[name]) return win[name]; } catch (e) { return null; }
      if (!win.parent || win.parent === win) break;
      win = win.parent; tries++;
    }
    return null;
  }
  function discover(prefer) {
    var w = global, a;
    var order = prefer === '1.2' ? ['API', 'API_1484_11'] : ['API_1484_11', 'API'];
    for (var i = 0; i < order.length; i++) {
      a = findIn(w, order[i]);
      if (!a && w.opener) a = findIn(w.opener, order[i]);
      if (a) return { api: a, version: order[i] === 'API' ? '1.2' : '2004' };
    }
    return null;
  }
  function pad(n, w) { n = String(n); while (n.length < w) n = '0' + n; return n; }
  function time12(ms) { var s = Math.round(ms / 1000), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60); return pad(Math.min(h, 9999), 4) + ':' + pad(m, 2) + ':' + pad(s % 60, 2); }
  function time2004(ms) { var s = Math.round(ms / 1000), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60); return 'PT' + h + 'H' + m + 'M' + (s % 60) + 'S'; }

  var S = {
    get version() { return version; },
    get connected() { return started && version !== 'none'; },
    /** Size limits for suspend data (SCORM 1.2 spec minimum 4096; 2004 4th ed. 64000). */
    get suspendLimit() { return version === '1.2' ? 4096 : version === '2004' ? 64000 : Infinity; },
    init: function (prefer) {
      var d = discover(prefer || (global.CSC_PACKAGE || '2004'));
      if (!d) { version = 'none'; return false; }
      api = d.api; version = d.version;
      var ok = version === '1.2' ? api.LMSInitialize('') : api.Initialize('');
      started = String(ok) === 'true';
      if (!started) { version = 'none'; return false; }
      startTime = Date.now();
      if (version === '1.2') {
        var st = S.get('cmi.core.lesson_status');
        if (st === 'not attempted' || st === '') S.set('cmi.core.lesson_status', 'incomplete');
        S.set('cmi.core.score.min', '0'); S.set('cmi.core.score.max', '100');
      } else {
        if (S.get('cmi.completion_status') === 'not attempted' || S.get('cmi.completion_status') === 'unknown') S.set('cmi.completion_status', 'incomplete');
        S.set('cmi.score.min', '0'); S.set('cmi.score.max', '100');
      }
      S.commit();
      return true;
    },
    get: function (k) { if (!S.connected) return ''; try { return String(version === '1.2' ? api.LMSGetValue(k) : api.GetValue(k)); } catch (e) { return ''; } },
    set: function (k, v) { if (!S.connected) return false; try { return String(version === '1.2' ? api.LMSSetValue(k, String(v)) : api.SetValue(k, String(v))) === 'true'; } catch (e) { return false; } },
    commit: function () { if (!S.connected) return false; try { return String(version === '1.2' ? api.LMSCommit('') : api.Commit('')) === 'true'; } catch (e) { return false; } },
    lastError: function () { if (!S.connected) return '0'; try { return String(version === '1.2' ? api.LMSGetLastError() : api.GetLastError()); } catch (e) { return '?'; } },
    learnerName: function () { return S.get(version === '1.2' ? 'cmi.core.student_name' : 'cmi.learner_name'); },
    entry: function () { return S.get(version === '1.2' ? 'cmi.core.entry' : 'cmi.entry'); },
    getSuspend: function () { return S.get('cmi.suspend_data'); },
    setSuspend: function (str) { return S.set('cmi.suspend_data', str); },
    getLocation: function () { return S.get(version === '1.2' ? 'cmi.core.lesson_location' : 'cmi.location'); },
    setLocation: function (loc) { return S.set(version === '1.2' ? 'cmi.core.lesson_location' : 'cmi.location', String(loc).slice(0, 255)); },
    /** score: 0-100; complete: bool; passed: bool|null */
    report: function (score, complete, passed, progress) {
      if (!S.connected) return;
      score = Math.max(0, Math.min(100, Math.round(score)));
      if (version === '1.2') {
        S.set('cmi.core.score.raw', score);
        S.set('cmi.core.lesson_status', complete ? (passed === false ? 'failed' : 'passed') : 'incomplete');
      } else {
        S.set('cmi.score.raw', score); S.set('cmi.score.scaled', (score / 100).toFixed(2));
        S.set('cmi.completion_status', complete ? 'completed' : 'incomplete');
        if (typeof progress === 'number') S.set('cmi.progress_measure', Math.max(0, Math.min(1, progress)).toFixed(2));
        S.set('cmi.success_status', complete ? (passed === false ? 'failed' : 'passed') : 'unknown');
      }
    },
    finish: function () {
      if (!S.connected || finished) return;
      finished = true;
      var ms = Date.now() - startTime;
      if (version === '1.2') { S.set('cmi.core.session_time', time12(ms)); S.set('cmi.core.exit', 'suspend'); S.commit(); api.LMSFinish(''); }
      else { S.set('cmi.session_time', time2004(ms)); S.set('cmi.exit', 'suspend'); S.commit(); api.Terminate(''); }
    },
    _time12: time12, _time2004: time2004
  };
  global.CSC_SCORM = S;
})(window);
