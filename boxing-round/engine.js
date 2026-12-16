/* Boxing round engine. Pure and deterministic: no DOM, no Math.random, no Date.
   engine(fighters, seed) returns ONE event record. Everything on the page is derived from that record.
   Runs in the browser (window.BoxEngine) and in node (require). */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.BoxEngine = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const RATINGS = ["hand_speed", "power", "accuracy", "defense", "footwork", "stamina", "chin", "aggression"];
  const LABELS = { hand_speed: "Hand speed", power: "Power", accuracy: "Accuracy", defense: "Defense", footwork: "Footwork",
    stamina: "Stamina", chin: "Chin", aggression: "Aggression", reach_cm: "Reach (cm)" };
  const COLUMNS = ["corner", "name"].concat(RATINGS, ["reach_cm"]);
  const REACH_MIN = 150, REACH_MAX = 215;
  const ROUND = 180, DT = 0.1, EDGE = 2.7, MIN_SEP = 0.5;
  const WIND = { jab: 0.2, cross: 0.3, hook: 0.34, uppercut: 0.34 };
  const BASE_LAND = { jab: 0.24, cross: 0.28, hook: 0.26, uppercut: 0.23 };
  const DMG = { jab: 2.2, cross: 5.0, hook: 5.4, uppercut: 5.2 };
  const KD_TYPE = { jab: 0.35, cross: 1, hook: 1.15, uppercut: 1.1 };

  function mulberry32(a) {
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      let t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const r2 = v => Math.round(v * 100) / 100;
  const r3 = v => Math.round(v * 1000) / 1000;

  /* ---------- CSV ---------- */
  function splitLine(line) {
    const out = []; let cur = "", q = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (q) { if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; } else if (ch === '"') q = false; else cur += ch; }
      else if (ch === '"') q = true; else if (ch === ",") { out.push(cur); cur = ""; } else cur += ch;
    }
    out.push(cur); return out.map(s => s.trim());
  }
  // Returns { ok: true, fighters: {red, blue} } or { ok: false, error: "plain message" }
  function parseCSV(text) {
    const lines = String(text || "").replace(/^﻿/, "").split(/\r?\n/).map((l, i) => ({ l, n: i + 1 })).filter(o => o.l.trim() !== "");
    if (!lines.length) return { ok: false, error: "The file is empty. It needs a header row and two fighter rows." };
    const head = splitLine(lines[0].l).map(h => h.toLowerCase());
    for (const c of COLUMNS) if (head.indexOf(c) < 0) return { ok: false, error: `Row ${lines[0].n} (header): column "${c}" is missing.` };
    for (const h of head) if (COLUMNS.indexOf(h) < 0) return { ok: false, error: `Row ${lines[0].n} (header): column "${h || "(blank)"}" is not a known column.` };
    if (lines.length !== 3) return { ok: false, error: `The file has ${lines.length - 1} fighter row${lines.length === 2 ? "" : "s"}. It needs exactly 2: one red, one blue.` };
    const out = {};
    for (const { l, n } of lines.slice(1)) {
      const cells = splitLine(l);
      if (cells.length !== head.length) return { ok: false, error: `Row ${n}: has ${cells.length} values, the header has ${head.length}.` };
      const f = {};
      head.forEach((h, i) => { f[h] = cells[i]; });
      const corner = f.corner.toLowerCase();
      if (corner !== "red" && corner !== "blue") return { ok: false, error: `Row ${n}, column "corner": "${f.corner}" must be red or blue.` };
      if (out[corner]) return { ok: false, error: `Row ${n}, column "corner": there are two ${corner} fighters.` };
      if (!f.name) return { ok: false, error: `Row ${n}, column "name": the name is empty.` };
      if (f.name.length > 40) return { ok: false, error: `Row ${n}, column "name": the name is longer than 40 characters.` };
      const fighter = { name: f.name };
      for (const k of RATINGS.concat(["reach_cm"])) {
        const raw = f[k];
        if (raw === "") return { ok: false, error: `Row ${n}, column "${k}": the value is empty.` };
        if (!/^-?\d+(\.\d+)?$/.test(raw)) return { ok: false, error: `Row ${n}, column "${k}": "${raw}" is not a number.` };
        const v = Number(raw);
        const lo = k === "reach_cm" ? REACH_MIN : 0, hi = k === "reach_cm" ? REACH_MAX : 100;
        if (v < lo || v > hi) return { ok: false, error: `Row ${n}, column "${k}": ${raw} is outside ${lo} to ${hi}.` };
        fighter[k] = v;
      }
      out[corner] = fighter;
    }
    return { ok: true, fighters: out };
  }
  function toCSV(fighters) {
    const q = s => /[",]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    return COLUMNS.join(",") + "\n" + ["red", "blue"].map(c => [c, q(fighters[c].name)].concat(RATINGS.concat(["reach_cm"]).map(k => fighters[c][k])).join(",")).join("\n") + "\n";
  }
  function validate(fighters) {
    for (const c of ["red", "blue"]) {
      const f = fighters && fighters[c];
      if (!f || !f.name) return `${c} fighter has no name.`;
      for (const k of RATINGS.concat(["reach_cm"])) {
        const v = f[k], lo = k === "reach_cm" ? REACH_MIN : 0, hi = k === "reach_cm" ? REACH_MAX : 100;
        if (typeof v !== "number" || !isFinite(v) || v < lo || v > hi) return `${f.name}, ${LABELS[k]}: must be a number from ${lo} to ${hi}.`;
      }
    }
    return null;
  }

  /* ---------- simulation ---------- */
  function jabRange(F) { return 0.45 + F.f.reach_cm / 100 * 0.37; }
  function powerRange(F) { return jabRange(F) * 0.8; }
  function R(F, k) { return F.f[k] / 100; }
  function eff(F, k, lo) { return R(F, k) * (lo + (1 - lo) * F.energy); }

  function engine(fighters, seed) {
    const bad = validate(fighters);
    if (bad) throw new Error(bad);
    const rnd = mulberry32((seed >>> 0) ^ 0x9e3779b9);
    const ev = [];
    let seq = 0;
    const mkF = (c, f, x, y) => ({ c, f, x, y, energy: 1, head: 0, down: false, kd: 0, busyUntil: 0, pend: null, stagUntil: -1,
      circle: c === "red" ? 1 : -1, circleUntil: 0, combo: 0, lastType: null, landedOn: 0 });
    const F = { red: mkF("red", fighters.red, -2.4, 2.4), blue: mkF("blue", fighters.blue, 2.4, -2.4) };
    const other = c => c === "red" ? F.blue : F.red;
    const pos = () => ({ red: [r3(F.red.x), r3(F.red.y)], blue: [r3(F.blue.x), r3(F.blue.y)] });
    const push = (e) => { e.seq = seq++; e.pos = pos(); ev.push(e); return e; };
    let clinch = null;     // { until, by }
    let sepUntil = -1;     // after a break, fighters step apart
    let count = null;      // { who, kdT, riseAt, resumeAt, n, ko }
    let ended = false, endT = ROUND, stoppage = null;

    push({ t: 0, actor: "ref", type: "bell", target: null, result: null, effect: { note: "start" } });

    function stop(t, who, how, why) {
      ended = true; endT = r2(t);
      stoppage = push({ t: r2(t), actor: "ref", type: "stoppage", target: who, result: how, effect: { reason: why } });
    }

    function startPunch(A, t, isCounter) {
      const B = other(A.c);
      const d = Math.hypot(B.x - A.x, B.y - A.y);
      const inPower = d <= powerRange(A) + 0.03;
      const w = { jab: inPower ? 0.30 : 0.80, cross: inPower ? 0.26 : 0.2, hook: inPower ? 0.18 + 0.14 * R(A, "power") : 0, uppercut: inPower ? (d < 0.75 ? 0.2 : 0.08) + 0.06 * R(A, "power") : 0 };
      if (A.lastType === "jab" && A.combo > 0) w.cross += 0.45;
      if (isCounter) { w.jab *= 0.3; w.cross += 0.3; }
      let tot = w.jab + w.cross + w.hook + w.uppercut, u = rnd() * tot, type = "jab";
      for (const k of ["jab", "cross", "hook", "uppercut"]) { if (u < w[k]) { type = k; break; } u -= w[k]; }
      const bodyP = inPower ? 0.16 + (B.energy < 0.7 ? 0.08 : 0) + 0.06 * R(A, "aggression") : 0.05;
      const target = rnd() < bodyP ? "body" : "head";
      const wind = clamp(WIND[type] * (1.3 - 0.55 * eff(A, "hand_speed", 0.75)) * (isCounter ? 0.85 : 1), 0.12, 0.5);
      A.pend = { start: r2(t), t: r2(t + wind), type, target, counter: !!isCounter };
      A.lastType = type;
      // energy cost: power punches cost more, good stamina costs less
      A.energy -= (type === "jab" ? 0.0035 : 0.0075) * (1.45 - R(A, "stamina"));
    }

    function resolve(A, now) {
      const p = A.pend; A.pend = null;
      const B = other(A.c);
      if (ended || A.down || B.down || clinch || p.t > ROUND) return;
      const d = Math.hypot(B.x - A.x, B.y - A.y);
      const rng = (p.type === "jab" || p.type === "cross") ? jabRange(A) : powerRange(A);
      const acc = eff(A, "accuracy", 0.7), def = eff(B, "defense", 0.65) * (now < B.stagUntil ? 0.45 : 1) * (B.pend ? 0.8 : 1);
      const fw = eff(B, "footwork", 0.65), spd = eff(A, "hand_speed", 0.75);
      let landP = BASE_LAND[p.type] + (p.target === "body" ? 0.07 : 0) + 0.5 * (acc - 0.6) - 0.34 * (def - 0.6) - 0.16 * (fw - 0.6) + 0.22 * (spd - 0.6)
        + (p.counter ? 0.07 : 0) + (now < B.stagUntil ? 0.12 : 0);
      if (p.type === "jab" || p.type === "cross") landP += (A.f.reach_cm - B.f.reach_cm) / 100 * 0.3;
      if (d < 0.85 && (p.type === "hook" || p.type === "uppercut")) landP += 0.08;   // inside work
      landP = clamp(landP, 0.04, 0.85);
      let result;
      if (d > rng + 0.03) result = "missed";
      else if (rnd() < landP) result = "landed";
      else {
        const bw = 0.35 + 0.6 * def, sw = p.target === "head" ? 0.2 + 0.6 * fw : 0, mw = 0.25 + 0.5 * (1 - acc) + (d > rng * 0.92 ? 0.3 : 0);
        const u = rnd() * (bw + sw + mw);
        result = u < bw ? "blocked" : u < bw + sw ? "slipped" : "missed";
      }
      const e = push({ t: p.t, start: p.start, actor: A.c, type: p.type, target: p.target, result, effect: {} });
      if (p.counter) e.counter = true;
      A.busyUntil = r2(p.t + 0.18);
      if (result === "landed") {
        const pw = eff(A, "power", 0.65);
        const dmg = DMG[p.type] * (0.45 + pw) * (p.counter ? 1.35 : 1) * (0.85 + 0.3 * rnd());
        e.effect.damage = r2(dmg);
        B.landedOn++;
        if (p.target === "body") {
          B.energy -= dmg * 0.006 * (1.25 - 0.5 * R(B, "stamina"));
        } else {
          B.head += dmg * 0.35 * (1.35 - 0.7 * R(B, "chin"));
        }
        const impact = dmg * (1.5 - R(B, "chin")) * (1 + B.head / 60) * (p.target === "body" ? 0.55 : 1) * (now < B.stagUntil ? 1.25 : 1);
        const kdP = 0.0016 * Math.pow(Math.max(0, impact - 5), 2) * KD_TYPE[p.type];
        const stP = 0.012 * Math.pow(Math.max(0, impact - 4), 1.4) * KD_TYPE[p.type];
        if (rnd() < kdP) knockdown(B, A, e);
        else if (now >= B.stagUntil && rnd() < stP) {
          const dur = r2(1.2 + 1.3 * rnd());
          B.stagUntil = p.t + dur;
          e.effect.stagger = true;
          push({ t: p.t, actor: B.c, type: "stagger", target: null, result: null, effect: { by: e.seq, seconds: dur } });
          if (B.head > 70 && rnd() < (B.head - 70) / 60) stop(p.t + 0.6, B.c, "TKO", "Referee stops it: " + B.f.name + " cannot defend.");
        }
      } else if (!B.pend && now >= B.busyUntil && !B.down) {
        // counter chance after a miss, slip or block
        const cP = (0.06 + 0.32 * eff(B, "hand_speed", 0.7) * eff(B, "accuracy", 0.7)) * (result === "slipped" ? 1.5 : result === "blocked" ? 0.7 : 1);
        if (rnd() < cP) startPunch(B, Math.max(now, p.t + 0.02), true);
      }
    }

    function knockdown(B, A, e) {
      B.down = true; B.kd++; B.pend = null; A.pend = null; A.combo = 0;
      e.effect.knockdown = true;
      push({ t: e.t, actor: B.c, type: "knockdown", target: null, result: null, effect: { by: e.seq, number: B.kd } });
      if (B.kd >= 3) { stop(e.t + 0.8, B.c, "TKO", "Three knockdowns in the round."); return; }
      const strength = 0.45 * R(B, "chin") + 0.3 * B.energy + 0.35 * (1 - Math.min(1, B.head / 100)) - 0.12 * (B.kd - 1) + 0.35 * rnd();
      const riseN = clamp(Math.round(11 - 10 * strength), 2, 11);
      count = { who: B.c, kdT: e.t, riseN, n: 0, ko: riseN >= 10 };
    }

    for (let i = 1; i <= ROUND / DT && !ended; i++) {
      const now = r2(i * DT);
      // resolve punches whose impact time has come, earliest first
      const pending = [F.red, F.blue].filter(A => A.pend && A.pend.t <= now).sort((a, b) => a.pend.t - b.pend.t);
      for (const A of pending) if (A.pend && !ended) resolve(A, now);
      if (ended) break;

      // count in progress
      if (count) {
        const B = F[count.who], A = other(B.c);
        while (!ended && count && count.kdT + 1 + count.n <= now + 1e-9) {
          count.n++;
          const ct = r2(count.kdT + count.n);
          if (count.n <= 10) push({ t: ct, actor: "ref", type: "count", target: B.c, result: null, effect: { n: count.n } });
          if (count.ko && count.n === 10) { stop(ct, B.c, "KO", B.f.name + " did not beat the count."); break; }
          if (!count.ko && count.n === count.riseN) { push({ t: r2(ct + 0.3), actor: B.c, type: "getup", target: null, result: null, effect: { at: count.n } }); B.down = false; B.y += 0; }
          if (!count.ko && count.n >= Math.max(8, count.riseN)) {
            if (B.head > 85 && rnd() < 0.5) { stop(ct + 0.6, B.c, "TKO", "Referee waves it off after the count."); break; }
            push({ t: r2(ct + 0.6), actor: "ref", type: "resume", target: null, result: null, effect: {} });
            B.down = false; count = null; B.busyUntil = now + 0.6; A.busyUntil = now + 0.6;
          }
        }
        if (ended) break;
        if (count) {
          // the standing fighter waits in the farthest neutral corner
          const nc = [[2.3, 2.3], [-2.3, -2.3]].sort((p, q) => Math.hypot(q[0] - B.x, q[1] - B.y) - Math.hypot(p[0] - B.x, p[1] - B.y))[0];
          const dx = nc[0] - A.x, dy = nc[1] - A.y, dd = Math.hypot(dx, dy);
          if (dd > 0.05) { const s = Math.min(dd, 1.0 * DT); A.x += dx / dd * s; A.y += dy / dd * s; }
          if (Math.abs(i * DT * 2 - Math.round(i * DT * 2)) < 1e-6) push({ t: now, actor: A.c, type: "move", target: null, result: null, effect: { note: "neutral corner" } });
          continue;
        }
      }

      // energy recovery and drain
      for (const A of [F.red, F.blue]) {
        A.energy += DT * (0.0011 * R(A, "stamina") - 0.0013 * (1.2 - R(A, "stamina")) + (clinch ? 0.006 : 0));
        A.energy = clamp(A.energy, 0.15, 1);
      }

      // clinch in progress
      if (clinch) {
        if (now >= clinch.until) {
          push({ t: now, actor: "ref", type: "break", target: null, result: null, effect: {} });
          clinch = null; sepUntil = now + 0.8;
          F.red.busyUntil = F.blue.busyUntil = now + 0.5;
        } else {
          if (Math.abs(now * 2 - Math.round(now * 2)) < 1e-6) push({ t: now, actor: clinch.by, type: "move", target: null, result: null, effect: { note: "in clinch" } });
          continue;
        }
      }

      // movement
      const moved = {};
      for (const A of [F.red, F.blue]) {
        const B = other(A.c);
        let dx = B.x - A.x, dy = B.y - A.y, d = Math.hypot(dx, dy) || 0.001;
        const ux = dx / d, uy = dy / d;
        const inside = clamp((R(A, "aggression") - 0.5) * 2.2 + (B.f.reach_cm - A.f.reach_cm) / 30, 0, 1);
        let pref = jabRange(A) - 0.05 + (0.78 - (jabRange(A) - 0.05)) * inside;
        if (now < sepUntil) pref = 1.5;
        if (now < A.stagUntil) pref = 1.6;
        if (now < B.stagUntil) pref = 0.8;
        const speed = (0.45 + 0.9 * eff(A, "footwork", 0.7)) * (now < A.stagUntil ? 0.4 : 1) * (A.pend ? 0.35 : 1);
        const err = d - pref;
        let vr = clamp(err * 2.5, -1, 1) * speed * (err > 0 ? 0.75 : 0.6);
        // circling: the fighter who wants distance circles more
        if (now >= A.circleUntil) { A.circle = rnd() < 0.5 ? -1 : 1; A.circleUntil = now + 2 + 4 * rnd(); }
        let vt = A.circle * speed * (0.1 + 0.35 * (1 - inside)) * (1 + (Math.hypot(A.x, A.y) > 2.2 ? 1.2 : 0));
        // backed onto the ropes: move toward the centre side
        let vx = ux * vr - uy * vt, vy = uy * vr + ux * vt;
        const rx = Math.abs(A.x) > EDGE - 0.35 ? -Math.sign(A.x) : 0, ry = Math.abs(A.y) > EDGE - 0.35 ? -Math.sign(A.y) : 0;
        vx += rx * speed * 0.35 * (1 - inside); vy += ry * speed * 0.35 * (1 - inside);
        const j = 0.06 * (rnd() - 0.5);
        moved[A.c] = [vx * DT + j, vy * DT - j];
      }
      for (const c of ["red", "blue"]) {
        const A = F[c]; A.x = clamp(A.x + moved[c][0], -EDGE, EDGE); A.y = clamp(A.y + moved[c][1], -EDGE, EDGE);
      }
      // keep a minimum gap between bodies
      {
        const dx = F.blue.x - F.red.x, dy = F.blue.y - F.red.y, d = Math.hypot(dx, dy) || 0.001;
        if (d < MIN_SEP) {
          const push2 = (MIN_SEP - d) / 2, ux = dx / d, uy = dy / d;
          F.red.x = clamp(F.red.x - ux * push2, -EDGE, EDGE); F.red.y = clamp(F.red.y - uy * push2, -EDGE, EDGE);
          F.blue.x = clamp(F.blue.x + ux * push2, -EDGE, EDGE); F.blue.y = clamp(F.blue.y + uy * push2, -EDGE, EDGE);
        }
      }
      if (Math.abs(now * 2 - Math.round(now * 2)) < 1e-6) {
        const mr = Math.hypot(moved.red[0], moved.red[1]), mb = Math.hypot(moved.blue[0], moved.blue[1]);
        const who = mr >= mb ? "red" : "blue";
        const A = F[who], B = other(who), d = Math.hypot(B.x - A.x, B.y - A.y);
        const note = d < 0.85 ? "inside" : d < jabRange(A) + 0.1 ? "in range" : "out of range";
        push({ t: now, actor: who, type: "move", target: null, result: null, effect: { note, distance: r2(d) } });
      }

      // clinch start
      const d = Math.hypot(F.blue.x - F.red.x, F.blue.y - F.red.y);
      if (now > sepUntil && d < 0.8 && !F.red.pend && !F.blue.pend) {
        for (const A of [F.red, F.blue]) {
          const pc = DT * 0.11 * (0.6 + 2.5 * (1 - A.energy) + (now < A.stagUntil ? 4 : 0) + (1 - R(A, "aggression")));
          if (rnd() < pc) {
            const dur = r2(1.4 + 2.2 * rnd());
            clinch = { by: A.c, until: r2(now + dur) };
            push({ t: now, actor: A.c, type: "clinch", target: other(A.c).c, result: null, effect: { seconds: dur } });
            break;
          }
        }
        if (clinch) continue;
      }

      // punch decisions
      for (const A of [F.red, F.blue]) {
        const B = other(A.c);
        if (A.pend || A.down || B.down || now < A.busyUntil || now < sepUntil) continue;
        if (d > jabRange(A) + 0.04) { A.combo = 0; continue; }
        let p;
        if (A.combo > 0 && A.combo < 4 && now - A.busyUntil < 0.15) p = (0.12 + 0.3 * eff(A, "hand_speed", 0.7)) * (0.5 + 0.5 * R(A, "aggression"));
        else p = DT * (0.05 + 0.3 * R(A, "aggression")) * (0.45 + 0.55 * A.energy) * (now < B.stagUntil ? 1.8 : 1) * (now < A.stagUntil ? 0.25 : 1)
          * (d > jabRange(A) ? 0.5 : 1);
        if (rnd() < p) { A.combo = A.combo > 0 && now - A.busyUntil < 0.15 ? A.combo + 1 : 1; startPunch(A, now, false); }
        else if (now - A.busyUntil >= 0.15) A.combo = 0;
      }
    }
    if (!ended) push({ t: ROUND, actor: "ref", type: "bell", target: null, result: null, effect: { note: "end" } });

    ev.sort((a, b) => a.t - b.t || a.seq - b.seq);
    // ids follow time order; references to other events are rewritten to ids
    const idOf = {};
    ev.forEach((e, i) => { idOf[e.seq] = i + 1; });
    const events = ev.map((e, i) => {
      const o = { id: i + 1, t: e.t, actor: e.actor, type: e.type, target: e.target, result: e.result, effect: Object.assign({}, e.effect), pos: e.pos };
      if (e.start !== undefined) o.start = e.start;
      if (e.counter) o.counter = true;
      if (o.effect.by !== undefined) o.effect.by = idOf[o.effect.by];
      return o;
    });
    return {
      format: "boxing-round-record", version: 1, seed: seed >>> 0, round: 1, length: ROUND,
      ring: { half_width_m: 3.05, fighters_stay_within_m: EDGE },
      fighters: { red: Object.assign({}, fighters.red), blue: Object.assign({}, fighters.blue) },
      end: { t: endT, how: stoppage ? stoppage.result : "bell", loser: stoppage ? stoppage.target : null },
      events
    };
  }

  return { engine, parseCSV, toCSV, validate, RATINGS, LABELS, COLUMNS, ROUND, EDGE, REACH_MIN, REACH_MAX, mulberry32 };
});
