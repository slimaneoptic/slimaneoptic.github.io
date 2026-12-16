/* Memory agents: simulation engine. Pure, deterministic, no DOM. Runs in the browser and in node. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.MemSim = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const TPS = 10;            // ticks per simulated second
  const MOVE_TICKS = 4;      // ticks per tile walked
  const OPEN_TICKS = 8;      // ticks to open a chest
  const SIGHT2 = 5.5 * 5.5;  // sight radius, squared, in tiles
  const HALF = 300;          // memory confidence halves every 300 ticks (30 s)
  const PRIOR = 0.7;         // what an agent guesses about a chest it has no information on
  const COINS_GUESS = 5;
  const K_DIST = 6;          // score = P * coins / (steps + K_DIST)
  const REST_BELOW = 0.06;   // below this score no chest is worth the walk
  const REST_MAX = 150;      // longest single rest, ticks
  const REST_FORCE = 400;    // after this many ticks of resting the agent goes anyway
  const BASE = { saw_full: 0.9, saw_empty: 0.97, opened: 0.99, saw_other_open: 0.97, saw_other_heading: 0.8 };

  // # wall, digit = chest, C = camp. Every row is 26 wide.
  const MAP = [
    "##########################",
    "#....1...#.....#.........#",
    "#........#.....#.....2...#",
    "#........#..3..#.........#",
    "#........#.....#.........#",
    "####..#####..#######..####",
    "#........................#",
    "#..#####....#######......#",
    "#..#...#....#.....#......#",
    "#..#.4.#....#..6..#......#",
    "#..#...#....#.....#..5...#",
    "#..##.##....###.###......#",
    "#........................#",
    "#.CCC....................#",
    "#.CCC....................#",
    "##########################"
  ];
  const W = MAP[0].length, H = MAP.length;

  const WALL = new Uint8Array(W * H), CAMP = new Uint8Array(W * H), WALK = new Uint8Array(W * H);
  const CHEST_POS = [];
  for (let y = 0; y < H; y++) {
    if (MAP[y].length !== W) throw new Error("map row " + y + " has width " + MAP[y].length);
    for (let x = 0; x < W; x++) {
      const ch = MAP[y][x], i = y * W + x;
      if (ch === "#") WALL[i] = 1;
      else if (ch >= "1" && ch <= "9") CHEST_POS[+ch - 1] = { x, y };
      else { WALK[i] = 1; if (ch === "C") CAMP[i] = 1; }
    }
  }
  const CAMP_TILES = []; for (let i = 0; i < W * H; i++) if (CAMP[i]) CAMP_TILES.push(i);
  const NB = [[1, 0], [0, 1], [-1, 0], [0, -1]];
  const APPROACH = CHEST_POS.map(p => NB.map(d => (p.y + d[1]) * W + p.x + d[0]).filter(i => WALK[i]));

  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hash(a, b) { let h = Math.imul((a | 0) ^ 0x9E3779B9, 0x85EBCA6B) ^ Math.imul((b | 0) + 0x7F4A7C15, 0xC2B2AE35); h ^= h >>> 15; h = Math.imul(h, 0x2C1B3C6D); h ^= h >>> 13; return h >>> 0; }

  // breadth-first search over walkable tiles. goals: Set of tile ids. blocked: tile id or -1.
  function bfsPath(start, goals, blocked) {
    if (goals.has(start)) return [];
    const prev = new Int32Array(W * H).fill(-2); prev[start] = -1;
    const q = [start];
    for (let h = 0; h < q.length; h++) {
      const c = q[h], cx = c % W, cy = (c / W) | 0;
      for (let k = 0; k < 4; k++) {
        const nx = cx + NB[k][0], ny = cy + NB[k][1]; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
        const n = ny * W + nx; if (!WALK[n] || n === blocked || prev[n] !== -2) continue;
        prev[n] = c;
        if (goals.has(n)) { const p = []; for (let t = n; t !== start; t = prev[t]) p.push(t); return p.reverse(); }
        q.push(n);
      }
    }
    return null;
  }
  function bfsDist(start) {
    const d = new Int16Array(W * H).fill(-1); d[start] = 0; const q = [start];
    for (let h = 0; h < q.length; h++) {
      const c = q[h], cx = c % W, cy = (c / W) | 0;
      for (let k = 0; k < 4; k++) {
        const nx = cx + NB[k][0], ny = cy + NB[k][1]; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
        const n = ny * W + nx; if (!WALK[n] || d[n] !== -1) continue;
        d[n] = d[c] + 1; q.push(n);
      }
    }
    return d;
  }
  // line of sight: walls between the two tile centres block it. Chests and agents do not.
  function los(x0, y0, x1, y1) {
    const dx = x1 - x0, dy = y1 - y0;
    if (dx * dx + dy * dy > SIGHT2) return false;
    const n = Math.max(Math.abs(dx), Math.abs(dy)) * 2;
    for (let s = 1; s < n; s++) {
      const t = s / n, x = Math.floor(x0 + 0.5 + dx * t), y = Math.floor(y0 + 0.5 + dy * t);
      if (WALL[y * W + x]) return false;
    }
    return true;
  }

  // ---------- belief and decision: pure functions of a saved state S ----------
  function conf(ev, tick) { return BASE[ev.type] * Math.pow(0.5, (tick - ev.tick) / HALF); }
  function belief(id, S, useMemory) {
    const ev = useMemory ? S.latest[id] : null;
    let P, src;
    if (S.vis[id]) { P = S.coinsSeen[id] > 0 ? 1 : 0; src = "sight"; }
    else if (!ev) { P = PRIOR; src = "guess"; }
    else {
      const c = conf(ev, S.tick);
      P = ev.type === "saw_full" ? PRIOR + (1 - PRIOR) * c : PRIOR * (1 - c);
      src = "memory";
    }
    if (ev && ev.type === "saw_other_heading") { if (S.vis[id]) P *= 1 - conf(ev, S.tick); }
    else if (S.liveHeading === id) { P *= 1 - BASE.saw_other_heading; src += "+sees other"; }
    return { P, src, ev };
  }
  function evaluate(S, useMemory) {
    if (S.carry > 0) return { action: "camp", target: null, scores: [], best: null };
    const scores = [];
    for (let id = 0; id < S.dist.length; id++) {
      const b = belief(id, S, useMemory);
      const V = S.vis[id] ? S.coinsSeen[id] : COINS_GUESS;
      const d = S.dist[id];
      const hold = S.hold && S.hold[id] && !S.vis[id] ? 0.6 : 1; // just walked away from this chest: do not turn straight back
      const sc = d < 0 ? 0 : b.P * V / (d + K_DIST) * S.jitter[id] * hold;
      scores.push({ id, score: sc, P: b.P, src: b.src, dist: d, ev: b.ev });
    }
    const order = scores.slice().sort((p, q) => q.score - p.score || p.id - q.id);
    const best = order[0];
    if (S.restForced ? best.score <= 0 : best.score < REST_BELOW) return { action: "rest", target: null, scores: order, best };
    return { action: "chest", target: best.id, scores: order, best };
  }
  const sameChoice = (a, b) => a.action === b.action && a.target === b.target;

  // ---------- text ----------
  const secs = t => Math.round(t / TPS);
  const clock = t => { const s = Math.floor(t / TPS); return String(Math.floor(s / 60)).padStart(2, "0") + ":" + String(s % 60).padStart(2, "0"); };
  function eventText(ev, tick) {
    const ago = secs(tick - ev.tick) + " s ago", c = "it"; // always printed right after "Chest N"
    switch (ev.type) {
      case "saw_full": return "saw " + c + " full (" + ev.coins + " coins), " + ago;
      case "saw_empty": return "saw " + c + " empty, " + ago;
      case "opened": return "emptied it, " + ago;
      case "saw_other_open": return "saw " + ev.who + " empty " + c + ", " + ago;
      case "saw_other_heading": return "saw " + ev.who + " walking to " + c + ", " + ago;
    }
    return "";
  }
  const actionText = (act) => act.action === "camp" ? "carry the coins to camp" : act.action === "rest" ? "rest at camp" : "go to chest " + (act.target + 1);
  const cap1 = s => s[0].toUpperCase() + s.slice(1);
  function whyText(S, act) {
    if (act.action === "camp") return ["It carries " + S.carry + " coins. Coins only count once they are in camp."];
    const b = act.best, why = [];
    if (act.action === "rest") {
      why.push("Best chest is " + (b.id + 1) + ", score " + Math.round(b.score * 100) + ", below the " + Math.round(REST_BELOW * 100) + " needed to make the walk worth it.");
      why.push("It waits at camp until its memory of the chests fades enough.");
      return why;
    }
    const srcText = (b.src.indexOf("sight") === 0 ? (S.coinsSeen[b.id] > 0 ? "it can see coins in it" : "it can see it is empty")
      : b.src.indexOf("memory") === 0 ? "from memory, " + eventText(b.ev, S.tick) : "it has not looked there yet, so it guesses") + (b.src.indexOf("+sees") > 0 ? ", and it sees " + S.otherName + " walking there" : "");
    why.push("Chest " + (b.id + 1) + ": " + b.dist + " steps, " + Math.round(b.P * 100) + "% sure it has coins (" + srcText + "). Score " + Math.round(b.score * 100) + ".");
    const nx = act.scores[1];
    if (nx && nx.score > 0) why.push("Next best was chest " + (nx.id + 1) + " with score " + Math.round(nx.score * 100) + ".");
    return why;
  }

  // ---------- world ----------
  function createWorld(seed, memoryOn, opts) {
    opts = opts || {};
    const w = { seed, memoryOn: !!memoryOn, tick: 0, coins: 0, wasted: 0, wastedSteps: 0, changed: 0, decisions: 0, log: [], logCap: opts.logCap || Infinity, logSeq: 0,
      chests: [], agents: [], swaps: 0, overlaps: 0 };
    for (let id = 0; id < CHEST_POS.length; id++) {
      const rng = mulberry32(hash(seed, 1000 + id));
      const c = { id, x: CHEST_POS[id].x, y: CHEST_POS[id].y, coins: 3 + Math.floor(rng() * 5), rng, nextAt: 0, nextCoins: 0, fills: 0 };
      c.nextAt = 400 + Math.floor(rng() * 600); c.nextCoins = 3 + Math.floor(rng() * 5);
      w.chests.push(c);
    }
    const defs = [{ name: "Ada", letter: "A", start: CAMP_TILES[0] }, { name: "Ben", letter: "B", start: CAMP_TILES[CAMP_TILES.length - 1] }];
    defs.forEach((d, i) => {
      w.agents.push({ id: i, name: d.name, letter: d.letter, x: d.start % W, y: (d.start / W) | 0, px: d.start % W, py: (d.start / W) | 0,
        carry: 0, mode: "idle", goal: null, path: [], cd: 0, openLeft: 0, waitUntil: 0, blocked: 0, mem: [], inView: [], seenState: [],
        lastOther: null, noticed: null, rng: mulberry32(hash(seed, 100 + i)), still: 0, maxStill: 0, maxRest: 0, restRun: 0, restTotal: 0,
        justOpened: null, moved: false, delivered: 0, wasted: 0, lastLogAction: "" });
    });
    return w;
  }

  const tileOf = a => a.y * W + a.x;
  const other = (w, a) => w.agents[1 - a.id];
  
  function record(w, a, ev) {
    if (!w.memoryOn) return;
    ev.tick = w.tick; a.mem.push(ev);
    if (a.mem.length > 40) a.mem.shift();
  }
  function latestPerChest(a) {
    const L = new Array(CHEST_POS.length).fill(null);
    for (const ev of a.mem) L[ev.chest] = ev;
    return L;
  }
  function visibleNow(w, a) {
    const vis = [], seen = [];
    for (const c of w.chests) { const v = los(a.x, a.y, c.x, c.y); vis.push(v); seen.push(v ? c.coins : null); }
    return { vis, seen };
  }
  function liveHeading(w, a) {
    const o = other(w, a);
    if (o.goal && o.goal.type === "chest" && (o.mode === "move" || o.mode === "open") && los(a.x, a.y, o.x, o.y)) return o.goal.id;
    return null;
  }
  // light state used for drawing and for decisions
  function makeState(w, a, withDist) {
    const v = visibleNow(w, a);
    const S = { tick: w.tick, pos: [a.x, a.y], carry: a.carry, atCamp: !!CAMP[tileOf(a)], vis: v.vis, coinsSeen: v.seen, latest: latestPerChest(a),
      liveHeading: liveHeading(w, a), otherName: other(w, a).name, hold: w.chests.map(c => !!(a.dropped && a.dropped.id === c.id && w.tick - a.dropped.tick < 150)), dist: [], jitter: [], restForced: a.restTotal >= REST_FORCE };
    if (withDist) {
      const d = bfsDist(tileOf(a));
      for (const c of w.chests) {
        let m = -1; for (const t of APPROACH[c.id]) if (d[t] >= 0 && (m < 0 || d[t] < m)) m = d[t];
        S.dist.push(m); S.jitter.push(0.97 + a.rng() * 0.06);
      }
    }
    return S;
  }
  function beliefs(w, a) { // for drawing
    const S = makeState(w, a, false); S.dist = null;
    return w.chests.map(c => belief(c.id, S, w.memoryOn));
  }
  function visibleTiles(a) {
    const out = [], r = 6;
    for (let y = Math.max(0, a.y - r); y <= Math.min(H - 1, a.y + r); y++)
      for (let x = Math.max(0, a.x - r); x <= Math.min(W - 1, a.x + r); x++)
        if (!WALL[y * W + x] && los(a.x, a.y, x, y)) out.push(y * W + x);
    return out;
  }

  // ---------- agent logic ----------
  function observe(w, a) {
    const o = other(w, a);
    for (const c of w.chests) {
      const v = los(a.x, a.y, c.x, c.y), st = c.coins > 0 ? c.coins : 0;
      if (v && (!a.inView[c.id] || a.seenState[c.id] !== st)) record(w, a, st > 0 ? { type: "saw_full", chest: c.id, coins: st } : { type: "saw_empty", chest: c.id });
      a.inView[c.id] = v; a.seenState[c.id] = v ? st : a.seenState[c.id];
    }
    const vo = los(a.x, a.y, o.x, o.y);
    a.noticed = null;
    if (vo) {
      const t = o.goal && o.goal.type === "chest" ? o.goal.id : null;
      if (t !== null && a.lastOther !== t) { record(w, a, { type: "saw_other_heading", chest: t, who: o.name }); a.noticed = t; }
      a.lastOther = t;
      if (o.justOpened && o.justOpened.tick === w.tick - 1 || o.justOpened && o.justOpened.tick === w.tick) {
        if (!o.justOpened.seenBy) o.justOpened.seenBy = {};
        if (!o.justOpened.seenBy[a.id]) { o.justOpened.seenBy[a.id] = 1; record(w, a, { type: "saw_other_open", chest: o.justOpened.chest, who: o.name }); }
      }
    } else a.lastOther = null;
  }

  function planTo(w, a, goals) {
    const o = other(w, a), blockTile = o.mode !== "move" ? tileOf(o) : -1;
    let p = bfsPath(tileOf(a), goals, blockTile);
    if (!p && blockTile >= 0) p = bfsPath(tileOf(a), goals, -1);
    return p;
  }
  function pushLog(w, e) {
    e.id = ++w.logSeq; w.log.push(e);
    if (w.log.length > w.logCap) w.log.shift();
  }
  function wakeTick(w, S) {
    for (let dt = 10; dt <= REST_MAX; dt += 10) {
      const T = Object.assign({}, S, { tick: S.tick + dt, vis: S.vis.map(() => false), liveHeading: null, jitter: S.jitter.map(() => 1) });
      if (evaluate(T, w.memoryOn).action === "chest") return S.tick + dt;
    }
    return S.tick + REST_MAX;
  }

  function decide(w, a) {
    const S = makeState(w, a, true);
    const act = evaluate(S, w.memoryOn);
    const cf = w.memoryOn ? evaluate(S, false) : act;
    const changed = w.memoryOn && !sameChoice(act, cf);
    w.decisions++;
    const key = act.action + ":" + act.target;
    const skipLog = act.action === "rest" && a.lastLogAction === "rest";
    if (!skipLog) {
      const e = { tick: w.tick, time: clock(w.tick), agent: a.id, name: a.name, action: act.action, target: act.target,
        title: cap1(actionText(act)), why: whyText(S, act), changed, remembers: [], would: null, did: null, cf: { action: cf.action, target: cf.target }, state: S };
      if (changed) {
        e.would = cap1(actionText(cf)); e.did = cap1(actionText(act));
        const ids = []; [cf.target, act.target].forEach(t => { if (t !== null && ids.indexOf(t) < 0) ids.push(t); });
        if (act.action === "rest") cf.scores.forEach(s => { if (s.ev && ids.indexOf(s.id) < 0 && ids.length < 3) ids.push(s.id); });
        for (const id of ids) {
          const ev = S.latest[id]; if (!ev) continue;
          const pm = belief(id, S, true).P, pn = belief(id, S, false).P;
          if (Math.abs(pm - pn) < 0.05) continue;
          e.remembers.push("Chest " + (id + 1) + ": " + eventText(ev, S.tick) + ". It is now " + Math.round(pm * 100) + "% sure there are coins. Without memory it would guess " + Math.round(pn * 100) + "%.");
        }
      }
      pushLog(w, e); if (changed) { w.changed++; }
    }
    a.lastLogAction = act.action;
    a.goal = null; a.path = []; a.blocked = 0;
    if (act.action === "camp") { a.goal = { type: "camp" }; a.path = planTo(w, a, new Set(CAMP_TILES.filter(t => t !== tileOf(other(w, a))))) || []; a.mode = "move"; a.restTotal = 0; }
    else if (act.action === "chest") {
      a.goal = { type: "chest", id: act.target, counted: false, steps: 0 }; a.restTotal = 0;
      a.path = planTo(w, a, new Set(APPROACH[act.target])) || []; a.mode = "move";
    } else {
      a.goal = { type: "rest" };
      if (S.atCamp) beginWait(w, a, S); else { a.path = planTo(w, a, new Set(CAMP_TILES.filter(t => t !== tileOf(other(w, a))))) || []; a.mode = "move"; }
    }
    if (a.mode === "move" && a.path.length === 0) arrive(w, a);
  }
  function beginWait(w, a, S) {
    S = S || makeState(w, a, true);
    a.mode = "wait"; a.waitUntil = wakeTick(w, S); a.restRun = 0;
  }
  function waste(w, a) { if (a.goal && a.goal.type === "chest" && !a.goal.counted) { a.goal.counted = true; w.wasted++; a.wasted++; w.wastedSteps += a.goal.steps || 0; } }

  function arrive(w, a) {
    const g = a.goal;
    if (!g) { a.mode = "idle"; return; }
    if (g.type === "chest") {
      if (w.chests[g.id].coins <= 0) { waste(w, a); a.mode = "idle"; return; }
      a.mode = "open"; a.openLeft = OPEN_TICKS;
    } else if (g.type === "camp") a.mode = "idle";
    else beginWait(w, a);
  }
  function deposit(w, a) { w.coins += a.carry; a.delivered += a.carry; a.carry = 0; }

  function act(w, a) {
    a.moved = false;
    if (a.cd > 0) a.cd--;
    // reactions to what the agent just saw
    if ((a.mode === "move" || a.mode === "open") && a.goal && a.goal.type === "chest") {
      const c = w.chests[a.goal.id];
      if (c.coins <= 0 && los(a.x, a.y, c.x, c.y)) { waste(w, a); a.mode = "idle"; }
      else if (a.noticed === a.goal.id && a.mode === "move") { a.dropped = { id: a.goal.id, tick: w.tick }; a.mode = "idle"; }
    }
    if (a.mode === "idle") decide(w, a);
    if (a.mode === "wait") {
      a.restRun++; a.restTotal++; if (a.restRun > a.maxRest) a.maxRest = a.restRun;
      if (w.tick >= a.waitUntil) a.mode = "idle";
    } else if (a.mode === "open") {
      if (--a.openLeft <= 0) {
        const c = w.chests[a.goal.id];
        if (c.coins > 0) { a.carry += c.coins; record(w, a, { type: "opened", chest: c.id, coins: c.coins }); c.coins = 0; a.justOpened = { tick: w.tick, chest: c.id }; a.seenState[c.id] = 0; }
        else waste(w, a);
        a.mode = "idle";
      }
    } else if (a.mode === "move") {
      if (a.path.length === 0) arrive(w, a);
      else if (a.cd === 0) {
        const n = a.path[0], o = other(w, a), ot = tileOf(o);
        let ok = true;
        if (n === ot) {
          // a tile held by the other agent: wait, then walk round it; only if there is no way round
          // and the other agent wants our tile too (one-tile doorway) do the two squeeze past each other
          const headOn = o.mode === "move" && o.path.length > 0 && o.path[0] === tileOf(a);
          if (a.blocked >= 3 && headOn && a.noDetour) { w.swaps++; } else ok = false;
        }
        if (!ok) {
          a.blocked++;
          const mustYield = o.mode !== "move" || a.id === 1 || a.blocked >= 12; // when two walk head-on, Ben steps round and Ada waits
          if (a.blocked === 3 && mustYield || a.blocked === 12) {
            const p = bfsPath(tileOf(a), goalSet(w, a), ot);
            if (p && p.length) { a.path = p; a.noDetour = false; } else a.noDetour = true;
          }
          if (a.blocked >= 30) { a.mode = "idle"; a.blocked = 0; a.noDetour = false; }
        } else {
          a.noDetour = false;
          a.blocked = 0; a.px = a.x; a.py = a.y; a.x = n % W; a.y = (n / W) | 0; a.path.shift(); a.cd = MOVE_TICKS; a.moved = true; if (a.goal) a.goal.steps = (a.goal.steps || 0) + 1;
          if (a.carry > 0 && CAMP[n]) { deposit(w, a); if (a.goal && a.goal.type === "camp") { a.mode = "idle"; a.path = []; } }
          if (a.mode === "move" && a.path.length === 0) arrive(w, a);
        }
      }
    }
    if (a.moved || a.mode === "wait" || a.mode === "open") a.still = 0;
    else { a.still++; if (a.still > a.maxStill) a.maxStill = a.still; }
    if (a.mode !== "wait" && a.mode !== "idle") a.restRun = 0;
  }
  function goalSet(w, a) {
    if (a.goal && a.goal.type === "chest") return new Set(APPROACH[a.goal.id]);
    return new Set(CAMP_TILES);
  }

  function step(w) {
    w.tick++;
    for (const c of w.chests) {
      if (w.tick === c.nextAt) {
        if (c.coins === 0) { c.coins = c.nextCoins; c.fills++; }
        c.nextAt += 500 + Math.floor(c.rng() * 500); c.nextCoins = 3 + Math.floor(c.rng() * 5);
      }
    }
    const order = w.tick % 2 ? [0, 1] : [1, 0];
    for (const i of order) { observe(w, w.agents[i]); act(w, w.agents[i]); }
    if (w.agents[0].x === w.agents[1].x && w.agents[0].y === w.agents[1].y) w.overlaps++;
  }
  function createPair(seed, opts) { return { seed, mem: createWorld(seed, true, opts), base: createWorld(seed, false, opts) }; }
  function stepPair(p) { step(p.mem); step(p.base); }

  return { TPS, MOVE_TICKS, OPEN_TICKS, W, H, MAP, WALL, CAMP, CHEST_POS, CAMP_TILES, REST_BELOW, PRIOR,
    createWorld, createPair, step, stepPair, evaluate, belief, beliefs, makeState, visibleTiles, los, eventText, clock, sameChoice, mulberry32, hash };
});
