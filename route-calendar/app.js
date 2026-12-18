(function () {
  'use strict';
  var DAY = 86400000, CYCLE = 28, KEY = 'route-calendar-sample-v1', MAXR = 8;
  var MON = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  var WD = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
  var WDL = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
  var DEFAULT_START = '2025-12-08'; // a Monday

  // ---- date arithmetic: whole days counted in UTC, never local milliseconds ----
  function dayOf(y, m, d) { return Math.round(Date.UTC(y, m - 1, d) / DAY); }
  function parts(n) { var t = new Date(n * DAY); return { y: t.getUTCFullYear(), m: t.getUTCMonth(), d: t.getUTCDate(), w: t.getUTCDay() }; }
  function parseISO(s) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || ''));
    if (!m) return null;
    var y = +m[1], mo = +m[2], d = +m[3];
    if (y < 1900 || y > 2200) return null;
    var n = dayOf(y, mo, d), p = parts(n);
    return (p.y === y && p.m === mo - 1 && p.d === d) ? n : null;
  }
  function toISO(n) { var p = parts(n); return p.y + '-' + (p.m < 9 ? '0' : '') + (p.m + 1) + '-' + (p.d < 10 ? '0' : '') + p.d; }
  function todayDay() { var t = new Date(); return dayOf(t.getFullYear(), t.getMonth() + 1, t.getDate()); }
  function fmt(n, withWd) { var p = parts(n); return (withWd ? WD[p.w] + ' ' : '') + MON[p.m] + ' ' + p.d + ', ' + p.y; }
  function fmtShort(n) { var p = parts(n); return MON[p.m] + ' ' + p.d; }

  // ---- state ----
  var state, startDay, viewN, lastToday, storageOk = true;

  function seed() {
    // Invented towns. Index 0..27 = box in the cycle (week*7 + day offset); start date is a Monday,
    // so 0-4 are Mon-Fri of week 1, 5 is Saturday, 6 is Sunday.
    var plan = {
      0: ['Alderbrook'], 1: ['Harlow Creek'], 2: ['Pinegate'], 3: ['Stonebridge', 'Wexley'], 4: ['Marrow Hill'],
      7: ['Copperton'], 8: ['Larkfield'], 9: ['Ashgrove'], 10: ['Dunmere'], 11: ['Oakhaven Falls'], 12: ['Sablemont'],
      14: ['Ravenswick'], 15: ['Brindle Park'], 16: ['Mosswell'], 17: ['Eastvale', 'Quillan'], 18: ['Yarrow Bend'],
      21: ['Cinder Lake'], 22: ['Glenmore Ford'], 23: ['Halden Reach'], 24: ['Ironwood'], 25: ['Juniper Cross']
    };
    var defaults = {};
    Object.keys(plan).forEach(function (k) { defaults[k] = [{ from: -1000000, routes: plan[k] }]; });
    return { start: DEFAULT_START, defaults: defaults, once: {} };
  }
  function validState(o) {
    return o && typeof o === 'object' && parseISO(o.start) !== null &&
      o.defaults && typeof o.defaults === 'object' && o.once && typeof o.once === 'object';
  }
  function load() {
    try { var raw = window.localStorage.getItem(KEY); if (raw) { var o = JSON.parse(raw); if (validState(o)) return o; } } catch (e) { }
    return null;
  }
  function save() {
    try { window.localStorage.setItem(KEY, JSON.stringify(state)); storageOk = true; }
    catch (e) { storageOk = false; }
    document.getElementById('store-note').hidden = storageOk;
  }

  // ---- cycle maths ----
  function cycleStart(n) { return startDay + (n - 1) * CYCLE; }
  function cycleOf(day) { return Math.floor((day - startDay) / CYCLE) + 1; }

  function routesFor(n, idx) {
    var k = n + ':' + idx;
    if (Object.prototype.hasOwnProperty.call(state.once, k)) return { routes: state.once[k], once: true };
    var list = state.defaults[idx] || [], best = null;
    for (var i = 0; i < list.length; i++) if (list[i].from <= n && (!best || list[i].from >= best.from)) best = list[i];
    return { routes: best ? best.routes : [], once: false };
  }

  // ---- drawing ----
  var $ = function (id) { return document.getElementById(id); };
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function say(msg) { $('status').textContent = msg || ''; }

  function render(focusIdx) {
    var cs = cycleStart(viewN), today = todayDay(), tc = cycleOf(today), grid = $('grid');
    $('cycle-title').textContent = 'Cycle ' + viewN + ': ' + fmt(cs, true) + ' to ' + fmt(cs + CYCLE - 1, true);
    $('where').textContent = viewN === tc ? 'This is the cycle we are in now.' : 'Not the current cycle. Today is in Cycle ' + tc + '.';
    $('b-today').disabled = false;
    $('start').value = toISO(startDay);
    grid.textContent = '';
    for (var i = 0; i < CYCLE; i++) {
      var day = cs + i, p = parts(day), r = routesFor(viewN, i);
      var b = el('button', 'box' + (p.w === 0 || p.w === 6 ? ' weekend' : '') + (day === today ? ' today' : ''));
      b.type = 'button';
      b.setAttribute('data-idx', i);
      b.setAttribute('data-day', day);
      b.setAttribute('data-wd', WD[p.w]);
      var head = el('span', 'head'), top = el('span', 'top');
      top.appendChild(el('span', 'wd', WD[p.w]));
      if (day === today) top.appendChild(el('span', 'badge today', 'Today'));
      head.appendChild(top);
      head.appendChild(el('span', 'dt', fmtShort(day)));
      if (r.once) { var mk = el('span', 'mark'); mk.appendChild(el('span', 'badge once', 'This cycle only')); head.appendChild(mk); }
      var body = el('span', 'body'), rt = el('span', 'routes');
      if (r.routes.length) r.routes.forEach(function (t) { rt.appendChild(el('span', 'town', t)); });
      else rt.appendChild(el('span', 'none', 'No routes. Click to add.'));
      body.appendChild(rt);
      b.appendChild(head); b.appendChild(body);
      b.setAttribute('aria-label', WDL[p.w] + ', ' + fmt(day) + (day === today ? ', today' : '') + '. ' +
        (r.routes.length ? 'Routes: ' + r.routes.join(', ') : 'No routes') + (r.once ? '. Changed for this cycle only' : '') + '. Press Enter to edit.');
      grid.appendChild(b);
    }
    if (focusIdx != null) { var f = grid.querySelector('[data-idx="' + focusIdx + '"]'); if (f) f.focus(); }
    renderTowns();
    renderNext();
  }

  // ---- next pickup ----
  function allTowns() {
    var seen = {}, out = [];
    function add(t) { var k = t.toLowerCase(); if (!seen[k]) { seen[k] = 1; out.push(t); } }
    Object.keys(state.defaults).forEach(function (k) { state.defaults[k].forEach(function (e) { e.routes.forEach(add); }); });
    Object.keys(state.once).forEach(function (k) { state.once[k].forEach(add); });
    out.sort(function (a, b) { return a.toLowerCase() < b.toLowerCase() ? -1 : 1; });
    return out;
  }
  function renderTowns() {
    var sel = $('town'), cur = sel.value;
    sel.textContent = '';
    var o = el('option', '', 'Choose a town'); o.value = ''; sel.appendChild(o);
    var towns = allTowns();
    towns.forEach(function (t) { var x = el('option', '', t); x.value = t; sel.appendChild(x); });
    var keep = towns.some(function (t) { return t === cur; });
    sel.value = keep ? cur : '';
  }
  function renderNext() {
    var out = $('next-out'), town = $('town').value;
    out.textContent = '';
    if (!town) return;
    var today = todayDay(), tc = cycleOf(today), found = [], key = town.toLowerCase();
    for (var n = tc; n < tc + 14 && found.length < 6; n++) {
      for (var i = 0; i < CYCLE && found.length < 6; i++) {
        var day = cycleStart(n) + i;
        if (day < today) continue;
        var r = routesFor(n, i);
        if (r.routes.some(function (t) { return t.toLowerCase() === key; })) found.push({ day: day, n: n, once: r.once });
      }
    }
    if (!found.length) { out.appendChild(el('p', 'small', 'No pickups for ' + town + ' in the next 14 cycles.')); return; }
    var ol = el('ol');
    found.forEach(function (f) {
      var li = el('li'), p = parts(f.day);
      li.setAttribute('data-day', f.day);
      li.appendChild(document.createTextNode(WDL[p.w] + ', ' + fmt(f.day)));
      li.appendChild(el('span', '', 'Cycle ' + f.n));
      if (f.once) li.appendChild(el('span', 'once', 'one-time change'));
      ol.appendChild(li);
    });
    out.appendChild(ol);
  }

  // ---- editor ----
  var editIdx = null, opener = null;
  function parseRoutes(text) {
    return String(text).split(/\r?\n/).map(function (s) { return s.replace(/\s+/g, ' ').trim().slice(0, 40); }).filter(Boolean);
  }
  function openEditor(idx) {
    var dlg = $('editor'), day = cycleStart(viewN) + idx, p = parts(day), r = routesFor(viewN, idx);
    editIdx = idx;
    $('ed-title').textContent = WDL[p.w] + ', ' + fmt(day);
    $('ed-routes').value = r.routes.join('\n');
    $('ed-err').textContent = '';
    dlg.querySelector('input[value="all"]').checked = true;
    $('ed-undo').hidden = !r.once;
    if (typeof dlg.showModal === 'function') dlg.showModal(); else dlg.setAttribute('open', '');
    $('ed-routes').focus();
  }
  function closeEditor() { var dlg = $('editor'); if (dlg.close) dlg.close(); else dlg.removeAttribute('open'); }
  function saveEditor() {
    var routes = parseRoutes($('ed-routes').value);
    if (routes.length > MAXR) { $('ed-err').textContent = 'Please keep it to ' + MAXR + ' routes or fewer. You have ' + routes.length + '.'; return; }
    var mode = $('editor').querySelector('input[name="mode"]:checked').value, idx = editIdx, k = viewN + ':' + idx;
    if (mode === 'once') {
      state.once[k] = routes;
      say('Saved for this cycle only: ' + fmt(cycleStart(viewN) + idx, true) + '.');
    } else {
      delete state.once[k];
      var list = (state.defaults[idx] || []).filter(function (e) { return e.from < viewN; });
      list.push({ from: viewN, routes: routes });
      state.defaults[idx] = list;
      say('Saved. It now repeats in this box in every cycle from Cycle ' + viewN + ' on.');
    }
    save(); closeEditor(); render(idx);
  }

  // ---- wiring ----
  function reset() { state = seed(); startDay = parseISO(state.start); save(); lastToday = todayDay(); viewN = cycleOf(lastToday); render(); say('The sample is back to how it first looked.'); }

  function init() {
    state = load() || seed();
    startDay = parseISO(state.start);
    lastToday = todayDay();
    viewN = cycleOf(lastToday);
    save();
    $('grid').addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('.box') : null;
      if (b) openEditor(+b.getAttribute('data-idx'));
    });
    $('b-prev').addEventListener('click', function () { viewN--; render(); say(''); });
    $('b-next').addEventListener('click', function () { viewN++; render(); say(''); });
    $('b-today').addEventListener('click', function () { viewN = cycleOf(todayDay()); render(); say(''); });
    $('b-print').addEventListener('click', function () { window.print(); });
    $('b-reset').addEventListener('click', reset);
    $('town').addEventListener('change', renderNext);
    $('b-apply').addEventListener('click', function () {
      var n = parseISO($('start').value);
      if (n === null) { say('That date is not valid. Please pick a date between 1900 and 2200.'); return; }
      state.start = toISO(n); startDay = n; save(); viewN = cycleOf(todayDay()); render();
      say('Saved. Cycle 1 now starts on ' + fmt(n, true) + '. Routes stay in their boxes.');
    });
    $('ed-form').addEventListener('submit', function (e) { e.preventDefault(); saveEditor(); });
    $('ed-cancel').addEventListener('click', function () { var i = editIdx; closeEditor(); render(i); });
    $('editor').addEventListener('cancel', function () { var i = editIdx; setTimeout(function () { render(i); }, 0); });
    $('ed-undo').addEventListener('click', function () {
      var i = editIdx; delete state.once[viewN + ':' + i]; save(); closeEditor(); render(i);
      say('The one-time change was removed. This box follows its usual routes again.');
    });
    // a page left open past midnight moves on by itself when the current cycle changes
    setInterval(function () {
      var t = todayDay();
      if (t !== lastToday) {
        var wasCurrent = viewN === cycleOf(lastToday);
        lastToday = t;
        if (wasCurrent) viewN = cycleOf(t);
        if (!$('editor').open) render();
      }
    }, 60000);
    render();
  }
  init();
})();
