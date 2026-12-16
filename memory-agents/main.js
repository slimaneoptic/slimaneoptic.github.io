(function () {
  "use strict";
  var S = window.MemSim, W = S.W, H = S.H;
  var COL = ["#1d5bd8", "#c2410c"];
  var MONO = 'ui-monospace, "SF Mono", Menlo, Consolas, "DejaVu Sans Mono", monospace';
  var DEFAULT_SEED = 18;
  var LOG_ROWS_MAX = 250;

  var track = function (n) { try { if (window.scTrack) window.scTrack(n); } catch (e) { /* counting never breaks the page */ } };
  var $ = function (id) { return document.getElementById(id); };
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)");

  var params = new URLSearchParams(location.search);
  var seed = parseInt(params.get("seed"), 10); if (!(seed > 0)) seed = DEFAULT_SEED;
  var pair, paused = false, speed = 1, acc = 0, last = performance.now();
  var hl = null; // highlight from a clicked log row
  var onlyChanged = false, renderedUpTo = 0, selectedId = 0;

  function start(newSeed) {
    seed = newSeed; pair = S.createPair(seed, { logCap: 400 });
    acc = 0; hl = null; renderedUpTo = 0; selectedId = 0;
    $("rows").textContent = ""; $("seed").textContent = String(seed);
    try { var u = new URL(location.href); u.searchParams.set("seed", seed); history.replaceState(null, "", u); } catch (e) { /* fine */ }
    syncLog();
  }

  // ---------- canvases ----------
  function View(id, key) {
    this.cv = $(id); this.ctx = this.cv.getContext("2d"); this.key = key; this.ts = 20; this.dpr = 1; this.layer = null; this.cw = 0;
  }
  View.prototype.resize = function () {
    var cssW = Math.max(200, Math.floor(this.cv.parentNode.clientWidth));
    var dpr = window.devicePixelRatio || 1;
    if (cssW === this.cw && dpr === this.dpr) return;
    this.cw = cssW; this.dpr = dpr; this.ts = cssW / W;
    var ch = Math.round(this.ts * H);
    this.cv.width = Math.round(cssW * dpr); this.cv.height = Math.round(ch * dpr);
    this.cv.style.width = cssW + "px"; this.cv.style.height = ch + "px";
    this.layer = document.createElement("canvas"); this.layer.width = this.cv.width; this.layer.height = this.cv.height;
    this.drawStatic(this.layer.getContext("2d"));
  };
  View.prototype.drawStatic = function (g) {
    var ts = this.ts, dpr = this.dpr; g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = "#f6f8f7"; g.fillRect(0, 0, W * ts, H * ts);
    var x, y;
    for (y = 0; y < H; y++) for (x = 0; x < W; x++) {
      var i = y * W + x;
      if (S.CAMP[i]) { g.fillStyle = "#d3e8e1"; g.fillRect(x * ts, y * ts, ts, ts); }
    }
    g.strokeStyle = "#dbe3e5"; g.lineWidth = 1; g.beginPath();
    for (x = 0; x <= W; x++) { g.moveTo(Math.round(x * ts) + .5, 0); g.lineTo(Math.round(x * ts) + .5, H * ts); }
    for (y = 0; y <= H; y++) { g.moveTo(0, Math.round(y * ts) + .5); g.lineTo(W * ts, Math.round(y * ts) + .5); }
    g.stroke();
    // walls: solid slate with a fine diagonal hatch, like cut stone on a survey sheet
    g.fillStyle = "#26363f";
    for (y = 0; y < H; y++) for (x = 0; x < W; x++) if (S.WALL[y * W + x]) g.fillRect(Math.floor(x * ts), Math.floor(y * ts), Math.ceil(ts) + 0, Math.ceil(ts));
    g.save(); g.beginPath();
    for (y = 0; y < H; y++) for (x = 0; x < W; x++) if (S.WALL[y * W + x]) g.rect(x * ts, y * ts, ts, ts);
    g.clip(); g.strokeStyle = "#3f525d"; g.lineWidth = 1; g.beginPath();
    for (var k = -H * ts; k < W * ts; k += ts * 0.42) { g.moveTo(k, H * ts); g.lineTo(k + H * ts, 0); }
    g.stroke(); g.restore();
    // camp: a tent and a label
    var cx = S.CAMP_TILES, minx = 99, maxx = 0, miny = 99;
    cx.forEach(function (t) { var tx = t % W, ty = (t / W) | 0; if (tx < minx) minx = tx; if (tx > maxx) maxx = tx; if (ty < miny) miny = ty; });
    g.strokeStyle = "#1d6b5a"; g.lineWidth = 1.5; g.setLineDash([ts * .22, ts * .16]);
    g.strokeRect(minx * ts + 1, miny * ts + 1, (maxx - minx + 1) * ts - 2, 2 * ts - 2); g.setLineDash([]);
    g.fillStyle = "#1d6b5a"; g.font = "700 " + Math.max(8, ts * .36) + "px " + MONO; g.textBaseline = "alphabetic";
    g.fillText("CAMP", (maxx + 1) * ts + ts * .3, (miny + 1) * ts - ts * .1);
    g.beginPath(); g.moveTo((maxx + 1) * ts + ts * .3, (miny + 1.7) * ts); g.lineTo((maxx + 1) * ts + ts * .65, (miny + 1.05) * ts + ts * .1); g.lineTo((maxx + 1) * ts + ts * 1.0, (miny + 1.7) * ts); g.closePath(); g.stroke();
  };

  function chestShape(g, ts, c, full, coins) {
    var x = c.x * ts, y = c.y * ts;
    g.lineJoin = "round";
    if (full) {
      g.fillStyle = "#d99a1a"; g.strokeStyle = "#4a3308"; g.lineWidth = Math.max(1.2, ts * .06);
      g.beginPath(); g.rect(x + ts * .15, y + ts * .42, ts * .7, ts * .4); g.fill(); g.stroke();
      g.fillStyle = "#f1bd45"; g.beginPath(); g.moveTo(x + ts * .15, y + ts * .42); g.quadraticCurveTo(x + ts * .5, y + ts * .02, x + ts * .85, y + ts * .42); g.closePath(); g.fill(); g.stroke();
      g.fillStyle = "#4a3308"; g.fillRect(x + ts * .45, y + ts * .4, ts * .1, ts * .14);
    } else {
      g.fillStyle = "#cdd7da"; g.strokeStyle = "#5a6b74"; g.lineWidth = Math.max(1.2, ts * .06);
      g.beginPath(); g.rect(x + ts * .15, y + ts * .42, ts * .7, ts * .4); g.fill(); g.stroke();
      g.beginPath(); g.moveTo(x + ts * .15, y + ts * .42); g.lineTo(x + ts * .06, y + ts * .08); g.lineTo(x + ts * .5, y + ts * .08); g.lineTo(x + ts * .85, y + ts * .42); g.stroke();
    }
    g.font = "700 " + Math.max(10, ts * .42) + "px " + MONO; g.textBaseline = "middle"; g.textAlign = "center"; // number sits under the chest, outside the rings
    g.lineWidth = Math.max(3, ts * .16); g.lineJoin = "round"; g.strokeStyle = "#f5f8f7"; g.strokeText(String(c.id + 1), x + ts * .5, y + ts * 1.5); g.fillStyle = "#14232c"; g.fillText(String(c.id + 1), x + ts * .5, y + ts * 1.5);
    if (full) { g.fillStyle = "#14232c"; g.textAlign = "right"; g.textBaseline = "alphabetic"; g.font = "600 " + Math.max(8, ts * .28) + "px " + MONO; g.fillText(String(coins), x + ts * .97, y + ts * .97); g.textAlign = "left"; }
  }

  function agentPos(a, frac, still) {
    var t = still ? 1 : Math.min(1, ((S.MOVE_TICKS - a.cd) + frac) / S.MOVE_TICKS);
    if (a.cd === 0) t = 1;
    return { x: a.px + (a.x - a.px) * t, y: a.py + (a.y - a.py) * t };
  }

  View.prototype.draw = function (w, frac, now) {
    var g = this.ctx, ts = this.ts, dpr = this.dpr, still = reduce.matches;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.drawImage(this.layer, 0, 0, this.layer.width, this.layer.height, 0, 0, this.layer.width / dpr, this.layer.height / dpr);
    g.textAlign = "left";
    // what each agent sees right now
    w.agents.forEach(function (a) {
      g.fillStyle = COL[a.id]; g.globalAlpha = .1;
      S.visibleTiles(a).forEach(function (t) { g.fillRect((t % W) * ts, ((t / W) | 0) * ts, ts, ts); });
      g.globalAlpha = 1;
    });
    // chests
    w.chests.forEach(function (c) { chestShape(g, ts, c, c.coins > 0, c.coins); });
    // marks of memory
    if (w.memoryOn) w.agents.forEach(function (a) {
      var bl = S.beliefs(w, a);
      w.chests.forEach(function (c) {
        var b = bl[c.id]; if (!b.ev || b.P >= 0.5) return;
        var al = 0.2 + 0.75 * Math.min(1, (0.5 - b.P) / 0.5), cx = (c.x + .5) * ts, cy = (c.y + .55) * ts;
        g.globalAlpha = al; g.strokeStyle = COL[a.id]; g.fillStyle = COL[a.id]; g.lineWidth = Math.max(1.5, ts * .08);
        if (b.ev.type === "saw_other_heading") {
          var bx = c.x * ts + (a.id ? ts * .62 : ts * .02), by = (c.y + 1) * ts - ts * .32;
          g.beginPath(); g.moveTo(bx, by); g.lineTo(bx + ts * .3, by + ts * .15); g.lineTo(bx, by + ts * .3); g.closePath(); g.fill();
        } else {
          var r = ts * (a.id ? .82 : .64);
          g.setLineDash(a.id ? [ts * .16, ts * .1] : []);
          g.beginPath(); g.arc(cx, cy, r, 0, 6.2832); g.stroke(); g.setLineDash([]);
          var d = r * .62; g.beginPath(); g.moveTo(cx - d, cy + d); g.lineTo(cx + d, cy - d); g.stroke();
        }
        g.globalAlpha = 1;
      });
    });
    // planned paths
    w.agents.forEach(function (a) {
      if (!a.path.length) return;
      var p = agentPos(a, frac, still);
      g.strokeStyle = COL[a.id]; g.globalAlpha = .75; g.lineWidth = 1.2; g.setLineDash([ts * .2, ts * .14]);
      g.beginPath(); g.moveTo((p.x + .5) * ts, (p.y + .5) * ts);
      a.path.forEach(function (t) { g.lineTo(((t % W) + .5) * ts, (((t / W) | 0) + .5) * ts); });
      g.stroke(); g.setLineDash([]); g.globalAlpha = 1;
    });
    // highlight from the log
    if (hl && hl.key === this.key && now < hl.until) {
      var pulse = still ? 0 : (Math.sin(now / 160) + 1) / 2, c = w.chests[hl.chest], a = w.agents[hl.agent];
      g.strokeStyle = "#14232c"; g.lineWidth = 2.5; g.beginPath(); g.arc((c.x + .5) * ts, (c.y + .55) * ts, ts * (.95 + pulse * .12), 0, 6.2832); g.stroke();
      var ap = agentPos(a, frac, still); g.setLineDash([ts * .18, ts * .12]); g.beginPath(); g.arc((ap.x + .5) * ts, (ap.y + .5) * ts, ts * (.78 + pulse * .1), 0, 6.2832); g.stroke(); g.setLineDash([]);
    }
    // agents
    w.agents.forEach(function (a) {
      var p = agentPos(a, frac, still), x = (p.x + .5) * ts, y = (p.y + .5) * ts, r = ts * .36;
      g.fillStyle = COL[a.id]; g.strokeStyle = "#fff"; g.lineWidth = Math.max(1.5, ts * .08);
      g.beginPath(); g.arc(x, y, r, 0, 6.2832); g.fill(); g.stroke();
      g.fillStyle = "#fff"; g.font = "700 " + Math.max(9, ts * .38) + "px " + MONO; g.textAlign = "center"; g.textBaseline = "middle";
      g.fillText(a.letter, x, y + ts * .02);
      if (a.carry > 0) { g.fillStyle = "#f1bd45"; g.strokeStyle = "#4a3308"; g.lineWidth = 1; g.beginPath(); g.arc(x + r * .95, y - r * .95, ts * .2, 0, 6.2832); g.fill(); g.stroke();
        g.fillStyle = "#14232c"; g.font = "700 " + Math.max(8, ts * .26) + "px " + MONO; g.fillText(String(a.carry), x + r * .95, y - r * .93); }
      if (a.mode === "open") { g.strokeStyle = "#14232c"; g.lineWidth = 2; g.beginPath(); g.arc(x, y, r + 3, -1.5708, -1.5708 + 6.2832 * (1 - a.openLeft / S.OPEN_TICKS)); g.stroke(); }
      if (a.mode === "wait") { g.fillStyle = "#14232c"; g.font = "700 " + Math.max(8, ts * .3) + "px " + MONO; g.fillText("zz", x, y - r - ts * .2); }
      g.textAlign = "left";
    });
  };

  var views = { mem: new View("cv-mem", "mem"), base: new View("cv-base", "base") };
  function resizeAll() { views.mem.resize(); views.base.resize(); }
  window.addEventListener("resize", resizeAll);
  if (window.ResizeObserver) new ResizeObserver(resizeAll).observe(document.querySelector(".stage"));

  // ---------- log ----------
  var rowsEl = $("rows"), scroller = $("lscroll");
  function rowNode(e) {
    var li = document.createElement("li"), b = document.createElement("button");
    b.type = "button"; b.className = "row" + (e.changed ? " changed" : ""); b.style.setProperty("--c", COL[e.agent]);
    b.dataset.id = e.id; b.setAttribute("aria-pressed", "false");
    var r1 = document.createElement("div"); r1.className = "r1";
    r1.appendChild(txt("span", "t", e.time)); r1.appendChild(txt("span", "who", e.name)); r1.appendChild(txt("span", "act", e.title));
    if (e.changed) r1.appendChild(txt("span", "tag", "Memory changed this"));
    b.appendChild(r1);
    var why = document.createElement("div"); why.className = "why";
    e.why.forEach(function (t) { why.appendChild(txt("span", "", t)); }); b.appendChild(why);
    if (e.changed) {
      var m = document.createElement("div"); m.className = "mem";
      m.appendChild(txt("b", "", "Remembers")); var d = document.createElement("div");
      e.remembers.forEach(function (t) { d.appendChild(txt("span", "", t)); d.lastChild.style.display = "block"; });
      if (!e.remembers.length) d.appendChild(txt("span", "", "A saved sighting of the other agent."));
      m.appendChild(d);
      m.appendChild(txt("b", "", "Would have")); m.appendChild(txt("div", "", e.would + " (memory ignored)"));
      m.appendChild(txt("b", "", "Did instead")); m.appendChild(txt("div", "", e.did));
      b.appendChild(m);
    }
    li.appendChild(b); return li;
  }
  function txt(tag, cls, s) { var n = document.createElement(tag); if (cls) n.className = cls; n.textContent = s; return n; }
  function syncLog() {
    var log = pair.mem.log, atEnd = scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 24, added = false;
    for (var i = 0; i < log.length; i++) {
      var e = log[i]; if (e.id <= renderedUpTo) continue;
      renderedUpTo = e.id;
      if (onlyChanged && !e.changed) continue;
      rowsEl.appendChild(rowNode(e)); added = true;
    }
    while (rowsEl.children.length > LOG_ROWS_MAX) rowsEl.removeChild(rowsEl.firstChild);
    $("lempty").hidden = rowsEl.children.length > 0 || !onlyChanged;
    if (added && atEnd) scroller.scrollTop = scroller.scrollHeight;
  }
  function rebuildLog() { rowsEl.textContent = ""; renderedUpTo = 0; syncLog(); scroller.scrollTop = scroller.scrollHeight; }
  rowsEl.addEventListener("click", function (ev) {
    var b = ev.target.closest(".row"); if (!b) return;
    var id = +b.dataset.id, e = pair.mem.log.filter(function (x) { return x.id === id; })[0]; if (!e) return;
    var prev = rowsEl.querySelector('[aria-pressed="true"]'); if (prev) prev.setAttribute("aria-pressed", "false");
    b.setAttribute("aria-pressed", "true"); selectedId = id;
    // chest to show: the one it chose, or the one it would have chosen, or the one it remembers
    var chest = e.target !== null ? e.target : (e.cf.target !== null ? e.cf.target : 0);
    hl = { key: "mem", chest: chest, agent: e.agent, until: performance.now() + 5000 };
    views.mem.cv.scrollIntoView({ block: "nearest", behavior: reduce.matches ? "auto" : "smooth" });
    track("log-row");
  });

  // ---------- controls ----------
  var pauseBtn = $("b-pause");
  pauseBtn.addEventListener("click", function () { paused = !paused; pauseBtn.textContent = paused ? "Resume" : "Pause"; track(paused ? "pause" : "resume"); });
  document.querySelectorAll("[data-speed]").forEach(function (b) {
    b.addEventListener("click", function () {
      speed = +b.dataset.speed; track("speed-" + speed + "x");
      document.querySelectorAll("[data-speed]").forEach(function (o) { o.setAttribute("aria-pressed", o === b ? "true" : "false"); });
    });
  });
  $("b-seed").addEventListener("click", function () { track("new-seed"); start(1 + Math.floor(Math.random() * 99999)); });
  $("b-restart").addEventListener("click", function () { track("restart"); start(seed); });
  $("only").addEventListener("change", function (e) { onlyChanged = e.target.checked; track("filter-memory-changed"); rebuildLog(); });
  document.addEventListener("keydown", function (e) {
    if (e.target.closest && e.target.closest("input,button,textarea")) return;
    if (e.key === " " ) { e.preventDefault(); pauseBtn.click(); }
  });

  // ---------- loop ----------
  var shown = {};
  function setText(id, v) { if (shown[id] !== v) { shown[id] = v; $(id).textContent = v; } }
  function frame(now) {
    var dt = Math.min(now - last, 250); last = now;
    if (!paused) {
      acc += dt * speed; var n = 0;
      while (acc >= 100 && n < 400) { S.stepPair(pair); acc -= 100; n++; }
      if (n >= 400) acc = 0;
    }
    var frac = reduce.matches || paused ? 0 : acc / 100;
    views.mem.draw(pair.mem, frac, now); views.base.draw(pair.base, frac, now);
    setText("c-mem-coins", pair.mem.coins); setText("c-mem-waste", pair.mem.wasted); setText("c-mem-changed", pair.mem.changed);
    setText("c-base-coins", pair.base.coins); setText("c-base-waste", pair.base.wasted); setText("clock", S.clock(pair.mem.tick));
    syncLog();
    requestAnimationFrame(frame);
  }

  resizeAll(); start(seed);
  window.__memAgents = { get pair() { return pair; }, start: start };
  requestAnimationFrame(function (t) { last = t; frame(t); });
})();
