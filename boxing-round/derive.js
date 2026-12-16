/* Everything here is a pure function of the event record only: replay frames, clock, stats, score,
   recap, plain-text summary, commentary cues and exports. It never looks inside the engine.
   Runs in the browser (window.BoxDerive) and in node (require). */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.BoxDerive = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  const PUNCHES = ["jab", "cross", "hook", "uppercut"];
  const isPunch = e => PUNCHES.indexOf(e.type) >= 0;
  const POWER = { cross: 1, hook: 1, uppercut: 1 };
  const corner = c => c === "red" ? "Red" : c === "blue" ? "Blue" : "Referee";

  function clock(t) {
    t = Math.max(0, t);
    const m = Math.floor(t / 60), s = t - m * 60;
    return m + ":" + (s < 10 ? "0" : "") + s.toFixed(1);
  }
  function clockShort(t) {
    t = Math.max(0, Math.floor(t + 1e-9));
    return Math.floor(t / 60) + ":" + String(t % 60).padStart(2, "0");
  }
  const name = (rec, c) => c === "red" || c === "blue" ? rec.fighters[c].name : "Referee";
  const other = c => c === "red" ? "blue" : "red";

  /* ---------- stats and score ---------- */
  function stats(rec, upto) {
    const lim = upto === undefined ? Infinity : upto;
    const s = {};
    for (const c of ["red", "blue"]) s[c] = { thrown: 0, landed: 0, jabs: 0, jabsLanded: 0, power: 0, powerLanded: 0, head: 0, body: 0, blocked: 0, slipped: 0, missed: 0, counters: 0, kdFor: 0, kdAgainst: 0, staggered: 0, clinches: 0 };
    for (const e of rec.events) {
      if (e.t > lim) break;
      if (isPunch(e)) {
        const a = s[e.actor];
        a.thrown++;
        if (e.type === "jab") a.jabs++; else a.power++;
        if (e.result === "landed") {
          a.landed++;
          if (e.type === "jab") a.jabsLanded++; else a.powerLanded++;
          if (e.target === "head") a.head++; else a.body++;
          if (e.counter) a.counters++;
        } else a[e.result]++;
      } else if (e.type === "knockdown") { s[e.actor].kdAgainst++; s[other(e.actor)].kdFor++; }
      else if (e.type === "stagger") s[e.actor].staggered++;
      else if (e.type === "clinch") s[e.actor].clinches++;
    }
    return s;
  }
  // Judge's points: landed jab 1, landed power punch 2, counter +0.5, a stagger caused +2.
  function points(st) {
    const p = c => st[c].jabsLanded + 2 * st[c].powerLanded + 0.5 * st[c].counters + 2 * st[other(c)].staggered;
    return { red: p("red"), blue: p("blue") };
  }
  function score(rec) {
    const st = stats(rec), pt = points(st), end = rec.end || { how: "bell" };
    const fmt = n => (Math.round(n * 10) / 10).toString();
    const kd = { red: st.red.kdAgainst, blue: st.blue.kdAgainst };
    let red = 10, blue = 10, reason = [];
    const diff = pt.red - pt.blue;
    const lead = diff > 0 ? "red" : "blue";
    const ln = c => `${name(rec, c)} landed ${st[c].landed} (${st[c].powerLanded} power)`;
    if (Math.abs(diff) < 1.5) reason.push(`Clean punching was even: ${ln("red")}, ${ln("blue")}.`);
    else reason.push(`${name(rec, lead)} did the cleaner work: ${ln(lead)} to ${st[other(lead)].landed} (${st[other(lead)].powerLanded} power). Weighted points ${fmt(Math.max(pt.red, pt.blue))} to ${fmt(Math.min(pt.red, pt.blue))}.`);
    if (kd.red || kd.blue) {
      red -= kd.red; blue -= kd.blue;
      for (const c of ["red", "blue"]) if (kd[c]) reason.push(`${name(rec, c)} was knocked down ${kd[c] === 1 ? "once" : kd[c] + " times"}: minus ${kd[c]}.`);
      if (red === blue && Math.abs(diff) >= 1.5) { if (diff > 0) blue--; else red--; reason.push(`With knockdowns level, the round goes to the cleaner punching.`); }
      // normalise so the winner has 10
      const top = Math.max(red, blue); red += 10 - top; blue += 10 - top;
    } else if (Math.abs(diff) >= 1.5) {
      if (diff > 0) blue = 9; else red = 9;
      if (Math.abs(diff) >= 22 && Math.min(pt.red, pt.blue) * 3 < Math.max(pt.red, pt.blue)) {
        if (diff > 0) blue = 8; else red = 8; reason.push("One-sided round with no knockdown: 10-8.");
      }
    } else reason.push("No clear winner: 10-10.");
    const stopped = end.how === "KO" || end.how === "TKO";
    const winner = stopped ? other(end.loser) : red > blue ? "red" : blue > red ? "blue" : null;
    let line = `${Math.max(red, blue)}-${Math.min(red, blue)}`;   // the winner's points first, as a card is read out
    if (stopped) reason.unshift(`${name(rec, end.loser)} was stopped at ${clockShort(end.t)} (${end.how}). The card below is the score up to the stoppage.`);
    return { red, blue, line, winner, stopped, how: end.how, reason, points: pt, stats: st };
  }

  /* ---------- text ---------- */
  function hand(e) { return e.type === "jab" || e.type === "hook" ? "lead" : "rear"; }
  function describe(rec, e) {
    const n = name(rec, e.actor);
    if (isPunch(e)) {
      const what = `${e.counter ? "counter " : ""}${e.type} to the ${e.target}`;
      const res = { landed: "lands", blocked: "is blocked", slipped: "is slipped", missed: "misses" }[e.result];
      const extra = e.effect && e.effect.knockdown ? ", knockdown" : e.effect && e.effect.stagger ? ", hurts him" : "";
      return `${n}: ${what} ${res}${extra}.`;
    }
    switch (e.type) {
      case "bell": return e.effect.note === "start" ? "Bell. Round 1 starts." : "Bell. End of the round.";
      case "move": return `${n} ${e.effect.note === "neutral corner" ? "waits in a neutral corner" : e.effect.note === "in clinch" ? "holds in the clinch" : "moves, " + e.effect.note + (e.effect.distance !== undefined ? " (" + e.effect.distance + " m apart)" : "")}.`;
      case "clinch": return `${n} ties up ${name(rec, e.target)}.`;
      case "break": return "Referee breaks the clinch.";
      case "stagger": return `${n} is hurt and unsteady.`;
      case "knockdown": return `${n} is down.`;
      case "count": return `Count ${e.effect.n} over ${name(rec, e.target)}.`;
      case "getup": return `${n} gets up at ${e.effect.at}.`;
      case "resume": return "Referee waves the fight on.";
      case "stoppage": return `Stopped: ${name(rec, e.target)}, ${e.result}. ${e.effect.reason}`;
    }
    return e.type;
  }
  function effectText(e) {
    const f = e.effect || {};
    const out = [];
    if (f.damage !== undefined) out.push("damage " + f.damage);
    if (f.knockdown) out.push("knockdown");
    if (f.stagger) out.push("stagger");
    if (e.counter) out.push("counter");
    if (f.seconds !== undefined) out.push(f.seconds + " s");
    if (f.n !== undefined) out.push("count " + f.n);
    if (f.at !== undefined) out.push("up at " + f.at);
    if (f.by !== undefined) out.push("after event " + f.by);
    if (f.note) out.push(f.note);
    if (f.distance !== undefined) out.push(f.distance + " m apart");
    if (f.reason) out.push(f.reason);
    return out.join(", ");
  }

  function keyMoments(rec) {
    const out = [];
    for (const e of rec.events) {
      if (e.type === "knockdown") out.push({ t: e.t, id: e.id, text: `${name(rec, e.actor)} knocked down` + (e.effect.by ? ` by a ${rec.events[e.effect.by - 1].type}` : "") });
      else if (e.type === "stagger") out.push({ t: e.t, id: e.id, text: `${name(rec, e.actor)} hurt` + (e.effect.by ? ` by a ${rec.events[e.effect.by - 1].type}` : "") });
      else if (e.type === "getup") out.push({ t: e.t, id: e.id, text: `${name(rec, e.actor)} up at ${e.effect.at}` });
      else if (e.type === "stoppage") out.push({ t: e.t, id: e.id, text: `Stopped, ${e.result}` });
    }
    return out;
  }
  function recap(rec) {
    const sc = score(rec), st = sc.stats, R = rec.fighters.red.name, B = rec.fighters.blue.name;
    const half = stats(rec, Math.min(90, rec.end.t));
    const pct = (a, b) => b ? Math.round(100 * a / b) + "%" : "0%";
    const p = [];
    p.push(`${R} (red) and ${B} (blue) boxed ${sc.stopped ? "until " + clockShort(rec.end.t) : "the full three minutes"}. ${R} threw ${st.red.thrown} and landed ${st.red.landed} (${pct(st.red.landed, st.red.thrown)}). ${B} threw ${st.blue.thrown} and landed ${st.blue.landed} (${pct(st.blue.landed, st.blue.thrown)}).`);
    const late = { red: st.red.landed - half.red.landed, blue: st.blue.landed - half.blue.landed };
    const lead = h => h.red === h.blue ? `level at ${h.red} landed each` : `${h.red > h.blue ? R : B} ahead, ${Math.max(h.red, h.blue)} to ${Math.min(h.red, h.blue)} landed`;
    p.push(`First half: ${lead({ red: half.red.landed, blue: half.blue.landed })}. ${sc.stopped && rec.end.t <= 90 ? "" : `Second half: ${lead(late)}.`} Power punches landed: ${R} ${st.red.powerLanded}, ${B} ${st.blue.powerLanded}. Body punches landed: ${R} ${st.red.body}, ${B} ${st.blue.body}. Clinches: ${st.red.clinches + st.blue.clinches}.`.replace(/\s+/g, " ").trim());
    const km = keyMoments(rec);
    if (km.length) p.push("Key moments: " + km.map(k => `${clockShort(k.t)} ${k.text}`).join("; ") + ".");
    else p.push("No knockdowns and nobody was badly hurt.");
    p.push(`Score: ${sc.line} ${sc.winner ? "for " + name(rec, sc.winner) : "(even)"}. ${sc.reason.join(" ")}`);
    return p;
  }
  function summaryText(rec) {
    const sc = score(rec), st = sc.stats, cs = cues(rec);
    const L = [];
    L.push("Boxing round: plain-text summary");
    L.push(`Seed ${rec.seed}. Round 1, ${rec.length} seconds scheduled, ended at ${clock(rec.end.t)} by ${rec.end.how === "bell" ? "the bell" : rec.end.how}.`);
    L.push("");
    for (const c of ["red", "blue"]) {
      const f = rec.fighters[c];
      L.push(`${corner(c)} corner: ${f.name}. Hand speed ${f.hand_speed}, power ${f.power}, accuracy ${f.accuracy}, defense ${f.defense}, footwork ${f.footwork}, stamina ${f.stamina}, chin ${f.chin}, aggression ${f.aggression}, reach ${f.reach_cm} cm.`);
    }
    L.push("");
    L.push(`Result: ${sc.line}${sc.winner ? " for " + name(rec, sc.winner) : ", even"}${sc.stopped ? ", stopped (" + sc.how + ")" : ""}.`);
    for (const r of sc.reason) L.push("  " + r);
    L.push("");
    L.push("Punch stats (red / blue):");
    const row = (lab, k) => L.push(`  ${lab}: ${st.red[k]} / ${st.blue[k]}`);
    row("Thrown", "thrown"); row("Landed", "landed"); row("Jabs landed", "jabsLanded"); row("Power punches landed", "powerLanded");
    row("Head", "head"); row("Body", "body"); row("Blocked", "blocked"); row("Slipped", "slipped"); row("Missed", "missed"); row("Counters landed", "counters");
    row("Knockdowns scored", "kdFor");
    L.push("");
    L.push("Recap:");
    for (const p of recap(rec)) L.push("  " + p);
    L.push("");
    L.push(`Commentary cues: ${cs.length}. The announcer track is left open; cues are timed notes, not audio.`);
    for (const c of cs) L.push(`  ${clock(c.start)} (+${c.avail.toFixed(1)} s, priority ${c.priority}) ${c.text} [events ${c.ids.join(", ")}]`);
    L.push("");
    L.push(`Event record: ${rec.events.length} events. Same seed and ratings give the same record.`);
    return L.join("\n") + "\n";
  }

  /* ---------- commentary cues ---------- */
  const MIN_GAP = 2.0;
  function cues(rec) {
    const ev = rec.events, cand = [];
    let lastCand = 0;
    const add = (ids, priority, text) => { ids = ids.slice().sort((a, b) => a - b); cand.push({ ids, start: ev[ids[0] - 1].t, priority, text }); lastCand = Math.max(lastCand, ev[ids[ids.length - 1] - 1].t); };
    const lastLanded = { red: [], blue: [] };
    let lastCueAt = -99, lastPressure = -99, lastStats = 0;
    for (const e of ev) {
      const n = name(rec, e.actor);
      if (e.type === "bell") add([e.id], 1, e.effect.note === "start" ? `Round 1 starts. ${rec.fighters.red.name} in red, ${rec.fighters.blue.name} in blue.` : "Bell, end of the round.");
      else if (e.type === "knockdown") add([e.effect.by || e.id, e.id].filter((v, i, a) => a.indexOf(v) === i), 1, `${n} is down from a ${ev[(e.effect.by || e.id) - 1].type}. Count starts.`);
      else if (e.type === "getup") add([e.id], 2, `${n} is up at ${e.effect.at}. Mandatory eight count.`);
      else if (e.type === "resume") add([e.id], 2, "Fight resumes.");
      else if (e.type === "stoppage") add([e.id], 1, `Stopped. ${name(rec, e.target)} loses by ${e.result}.`);
      else if (e.type === "stagger") add([e.effect.by || e.id, e.id], 2, `${n} is hurt by a ${ev[(e.effect.by || e.id) - 1].type}.`);
      else if (e.type === "clinch") add([e.id], 3, `${n} ties up ${name(rec, e.target)}.`);
      else if (isPunch(e) && e.result === "landed" && !e.effect.knockdown && !e.effect.stagger) {
        const ll = lastLanded[e.actor].filter(x => e.t - x.t <= 1.4);
        ll.push(e); lastLanded[e.actor] = ll;
        if (e.counter && e.type !== "jab") add([e.id], 2, `${n} counters with a ${e.type} to the ${e.target}.`);
        else if (ll.length >= 3) add(ll.map(x => x.id), 3, `${n} lands a combination: ${ll.map(x => x.type).join(", ")}.`);
        else if (e.type !== "jab" && e.effect.damage >= 6.5) add([e.id], 3, `${n} lands a hard ${e.type} to the ${e.target}.`);
      } else if (e.type === "move" && e.effect.note && e.t - lastPressure > 25) {
        const opp = e.pos[other(e.actor)];
        if (e.actor !== "ref" && Math.max(Math.abs(opp[0]), Math.abs(opp[1])) > 2.55 && e.effect.note !== "neutral corner" && e.effect.note !== "in clinch") {
          lastPressure = e.t; add([e.id], 4, `${name(rec, other(e.actor))} is on the ropes.`);
        }
      }
      // quiet stretch: give the announcer the next landed punch after 5 s, or any punch after 8 s
      if (isPunch(e) && (e.result === "landed" && e.t - lastCand >= 5 || e.t - lastCand >= 8)) {
        const how = { landed: `lands a ${e.type} to the ${e.target}`, blocked: `throws a ${e.type}, blocked`, slipped: `throws a ${e.type}, ${name(rec, other(e.actor))} slips it`, missed: `misses with a ${e.type}` }[e.result];
        add([e.id], 4, `${n} ${how}.`);
      }
      // stats note every 45 s if nothing else is being said
      if (e.type === "move" && e.t - lastStats >= 45 && e.t < rec.end.t - 10) {
        lastStats = e.t;
        const s = stats(rec, e.t);
        add([e.id], 4, `Punches landed so far: ${rec.fighters.red.name} ${s.red.landed} of ${s.red.thrown}, ${rec.fighters.blue.name} ${s.blue.landed} of ${s.blue.thrown}.`);
      }
      lastCueAt = e.t;
    }
    cand.sort((a, b) => a.start - b.start || a.priority - b.priority || a.ids[0] - b.ids[0]);
    const out = [];
    for (const c of cand) {
      const prev = out[out.length - 1];
      if (prev && c.start - prev.start < MIN_GAP) {
        if (c.priority <= 2 && prev.priority <= 2 || c.start - prev.start < 0.6 && c.priority < 4) {
          // merge: keeps the earlier start, which is still the time of the first event
          prev.ids = prev.ids.concat(c.ids).filter((v, i, a) => a.indexOf(v) === i).sort((a, b) => a - b);
          if (prev.text.indexOf(c.text) < 0) prev.text += " " + c.text; else if (!/ Again\.$/.test(prev.text)) prev.text += " Again.";
          prev.priority = Math.min(prev.priority, c.priority);
        } else if (c.priority < prev.priority) { out.pop(); const pp = out[out.length - 1]; if (!pp || c.start - pp.start >= MIN_GAP) out.push(Object.assign({}, c)); }
        continue;
      }
      out.push(Object.assign({}, c));
    }
    const replayEnd = rec.end.t + 4;
    out.forEach((c, i) => { c.start = ev[c.ids[0] - 1].t; c.avail = Math.round(((i + 1 < out.length ? out[i + 1].start : replayEnd) - c.start) * 100) / 100; c.index = i + 1; });
    return out;
  }
  function cueAt(cs, T) {
    let lo = 0, hi = cs.length - 1, ans = -1;
    while (lo <= hi) { const m = (lo + hi) >> 1; if (cs[m].start <= T + 1e-9) { ans = m; lo = m + 1; } else hi = m - 1; }
    return ans;
  }
  function cuesCSV(cs) {
    const q = s => '"' + String(s).replace(/"/g, '""') + '"';
    return "cue,start_s,available_s,priority,event_ids,description\n" + cs.map(c => [c.index, c.start.toFixed(2), c.avail.toFixed(2), c.priority, q(c.ids.join(" ")), q(c.text)].join(",")).join("\n") + "\n";
  }
  function vttTime(t) {
    const ms = Math.round(t * 1000), h = Math.floor(ms / 3600000), m = Math.floor(ms / 60000) % 60, s = Math.floor(ms / 1000) % 60;
    return String(h).padStart(2, "0") + ":" + String(m).padStart(2, "0") + ":" + String(s).padStart(2, "0") + "." + String(ms % 1000).padStart(3, "0");
  }
  function cuesVTT(cs) {
    let s = "WEBVTT\n\nNOTE Commentary cues for a human announcer. The announcer track is left open; these are timed notes, not a script.\n\n";
    for (const c of cs) s += `cue-${c.index}\n${vttTime(c.start)} --> ${vttTime(c.start + c.avail)}\n[P${c.priority}] ${c.text} (events ${c.ids.join(", ")})\n\n`;
    return s;
  }

  /* ---------- replay frames ---------- */
  // Stage is 1000 x 560 units. Ring floor centre at (500, 372). Depth y > 0 is far side (up the screen).
  const STAGE = { w: 1000, h: 560, cx: 500, cy: 372, kx: 104, ky: 40 };
  function project(x, y) {
    const s = 1 - y * 0.045;
    return [STAGE.cx + x * STAGE.kx * s, STAGE.cy - y * STAGE.ky, s];
  }
  function posIndex(rec) {
    if (rec.__pos) return rec.__pos;
    const P = rec.events.filter(e => e.pos);
    Object.defineProperty(rec, "__pos", { value: P, enumerable: false });
    return P;
  }
  function posAt(rec, T) {
    const P = posIndex(rec);
    if (T <= P[0].t) return P[0].pos;
    if (T >= P[P.length - 1].t) return P[P.length - 1].pos;
    let lo = 0, hi = P.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (P[m].t <= T) lo = m; else hi = m; }
    // several events can share a time: take the last one at lo's time
    const a = P[lo], b = P[hi], span = b.t - a.t;
    const u = span > 0 ? (T - a.t) / span : 1;
    const out = {};
    for (const c of ["red", "blue"]) out[c] = [a.pos[c][0] + (b.pos[c][0] - a.pos[c][0]) * u, a.pos[c][1] + (b.pos[c][1] - a.pos[c][1]) * u];
    return out;
  }
  function eventsIndex(rec) {
    if (rec.__idx) return rec.__idx;
    const idx = { punches: { red: [], blue: [] }, downs: [], clinches: [], staggers: [], counts: [] };
    const ev = rec.events;
    for (const e of ev) {
      if (isPunch(e)) idx.punches[e.actor].push(e);
      else if (e.type === "knockdown") {
        const up = ev.find(x => x.t >= e.t && x.type === "getup" && x.actor === e.actor);
        idx.downs.push({ who: e.actor, t: e.t, up: up ? up.t : Infinity });
      } else if (e.type === "clinch") {
        const br = ev.find(x => x.t >= e.t && x.type === "break");
        idx.clinches.push({ t: e.t, until: br ? br.t : rec.end.t });
      } else if (e.type === "stagger") idx.staggers.push({ who: e.actor, t: e.t, until: e.t + (e.effect.seconds || 1.5) });
      else if (e.type === "count") idx.counts.push(e);
    }
    Object.defineProperty(rec, "__idx", { value: idx, enumerable: false });
    return idx;
  }
  const RETRACT = 0.24;
  const easeIn = u => u * u * (3 - 2 * u) * 0.35 + u * u * 0.65;
  const easeOut = u => 1 - (1 - u) * (1 - u);

  // Base pose of one fighter (no punch), in stage units, before arms.
  function body(rec, c, T, P, idx) {
    const [sx, sy, s] = project(P[c][0], P[c][1]);
    const op = project(P[other(c)][0], P[other(c)][1]);
    let f = op[0] > sx + 4 ? 1 : op[0] < sx - 4 ? -1 : (c === "red" ? 1 : -1);
    const k = 1.02 * s;   // figure scale
    const phase = c === "red" ? 0 : 1.7;
    const bob = Math.sin(T * 6.6 + phase) * 2.2 * k;
    let down = 0, stag = 0, clinch = 0;
    for (const d of idx.downs) if (d.who === c && T >= d.t) {
      if (T < d.up) down = Math.min(1, (T - d.t) / 0.45);
      else if (T < d.up + 0.8) down = 1 - (T - d.up) / 0.8;
    }
    for (const st of idx.staggers) if (st.who === c && T >= st.t && T < st.until) stag = Math.sin(Math.PI * (T - st.t) / (st.until - st.t));
    for (const cl of idx.clinches) if (T >= cl.t && T < cl.until) clinch = Math.min(1, (T - cl.t) / 0.3, (cl.until - T) / 0.3);
    const stride = Math.sin((P[c][0] * 0.9 + P[c][1] * 0.7) * 9) * 10 * k;
    const sway = stag * Math.sin(T * 9) * 7 * k;
    const crouch = (6 + stag * 16) * k;
    const hipY = sy - (96 * k - crouch) + bob * 0.5;
    const hipX = sx + sway;
    const lean = (8 + clinch * 14) * k;
    const shY = hipY - 58 * k + bob * 0.3, shX = hipX + f * lean;
    const head = [shX + f * 5 * k, shY - 22 * k];
    return { c, sx, sy, s: k, f, down, stag, clinch, hip: [hipX, hipY], sh: [shX, shY], head, headR: 12 * k,
      footF: [sx + f * (20 * k) + stride * 0.4, sy], footB: [sx - f * (22 * k) - stride * 0.4, sy - 2 * k],
      kneeF: [sx + f * 20 * k + stride * 0.2, hipY + 50 * k - crouch * 0.3], kneeB: [sx - f * 10 * k - stride * 0.2, hipY + 50 * k - crouch * 0.2] };
  }
  function guardPoint(b, which) {
    // lead hand forward at eye height, rear hand at the chin
    const k = b.s;
    return which === "lead" ? [b.head[0] + b.f * 20 * k, b.head[1] + 6 * k] : [b.head[0] + b.f * 6 * k, b.head[1] + 13 * k];
  }
  function targetPoint(b, target) {
    return target === "body" ? [b.sh[0] + (b.hip[0] - b.sh[0]) * 0.45, b.sh[1] + (b.hip[1] - b.sh[1]) * 0.45] : [b.head[0], b.head[1]];
  }
  function ik(sh, gl, L) {
    const dx = gl[0] - sh[0], dy = gl[1] - sh[1], d = Math.hypot(dx, dy) || 0.001;
    if (d >= 2 * L) return [sh[0] + dx / 2, sh[1] + dy / 2];
    const h = Math.sqrt(L * L - d * d / 4);
    // elbow bends downward (positive y on screen)
    let nx = -dy / d, ny = dx / d; if (ny < 0) { nx = -nx; ny = -ny; }
    return [sh[0] + dx / 2 + nx * h, sh[1] + dy / 2 + ny * h];
  }

  function frameAt(rec, T) {
    const idx = eventsIndex(rec), P = posAt(rec, T);
    const B = { red: body(rec, "red", T, P, idx), blue: body(rec, "blue", T, P, idx) };
    const punch = { red: null, blue: null }, react = { red: [0, 0], blue: [0, 0] }, guardUp = { red: 0, blue: 0 };
    // find the active punch of each fighter, and reactions on the other
    for (const c of ["red", "blue"]) {
      const L = idx.punches[c];
      let lo = 0, hi = L.length - 1, ans = -1;
      while (lo <= hi) { const m = (lo + hi) >> 1; if (L[m].start <= T) { ans = m; lo = m + 1; } else hi = m - 1; }
      for (let i = Math.max(0, ans - 1); i <= ans; i++) {
        const e = L[i];
        if (e && T >= e.start && T <= e.t + RETRACT) punch[c] = e;
      }
      const e = punch[c];
      if (e) {
        const o = other(c), near = Math.abs(T - e.t);
        if (e.result === "landed" && T >= e.t) { const u = (T - e.t) / RETRACT; react[o] = [B[c].f * 9 * B[o].s * Math.sin(Math.PI * Math.min(1, u)), (e.target === "body" ? 4 : -2) * B[o].s * Math.sin(Math.PI * Math.min(1, u))]; }
        if (e.result === "slipped" && near < 0.3) { const u = 1 - near / 0.3; react[o] = [B[c].f * 10 * B[o].s * u, 12 * B[o].s * u]; }
        if (e.result === "blocked" && near < 0.35) guardUp[o] = 1 - near / 0.35;
      }
    }
    const fig = {};
    for (const c of ["red", "blue"]) {
      const b = B[c], o = other(c), k = b.s;
      b.head = [b.head[0] + react[c][0], b.head[1] + react[c][1]];
      b.sh = [b.sh[0] + react[c][0] * 0.6, b.sh[1] + react[c][1] * 0.5];
      const sL = [b.sh[0] + b.f * 4 * k, b.sh[1]], sR = [b.sh[0] - b.f * 7 * k, b.sh[1] + 2 * k];
      let gL = guardPoint(b, "lead"), gR = guardPoint(b, "rear");
      if (guardUp[c]) { const g = guardUp[c]; gL = [gL[0] - b.f * 6 * k * g, gL[1] - 6 * k * g]; gR = [gR[0] + b.f * 6 * k * g, gR[1] - 8 * k * g]; }
      if (b.clinch > 0) {
        const ob = B[o];
        const wrap = [ob.sh[0] - ob.f * 6 * k, ob.sh[1] + 6 * k];
        gL = [gL[0] + (wrap[0] - gL[0]) * b.clinch, gL[1] + (wrap[1] + 8 * k - gL[1]) * b.clinch];
        gR = [gR[0] + (wrap[0] - b.f * 8 * k - gR[0]) * b.clinch, gR[1] + (wrap[1] + 22 * k - gR[1]) * b.clinch];
      }
      const e = punch[c];
      let aim = null, contact = null;
      if (e) {
        const ob = B[o];
        // where the glove meets: the face, the body, the defender's guard glove, or empty air
        let tgt = targetPoint(ob, e.target);
        if (e.result === "slipped") tgt = [tgt[0] - react[o][0], tgt[1] - react[o][1]];
        if (e.result === "blocked") tgt = [ob.head[0] + ob.f * 8 * ob.s, ob.head[1] + 4 * ob.s];
        if (e.result === "missed") tgt = [tgt[0] - b.f * 0, tgt[1] - 20 * ob.s];
        const lead = hand(e) === "lead";
        const from = lead ? gL : gR, sh = lead ? sL : sR;
        let u;
        if (T <= e.t) u = easeIn((T - e.start) / Math.max(0.01, e.t - e.start)); else u = 1 - easeOut((T - e.t) / RETRACT);
        u = Math.max(0, Math.min(1, u));
        let g = [from[0] + (tgt[0] - from[0]) * u, from[1] + (tgt[1] - from[1]) * u];
        // hooks swing out and around, uppercuts dip and rise
        const arc = Math.sin(Math.PI * u);
        if (e.type === "hook") g = [g[0], g[1] - 16 * k * arc];
        if (e.type === "uppercut") g = [g[0] - b.f * 6 * k * arc, g[1] + 22 * k * arc];
        if (e.type === "missed") g = g;
        if (lead) gL = g; else gR = g;
        aim = tgt; contact = { id: e.id, t: e.t, result: e.result, glove: lead ? "lead" : "rear", u };
        // body turns into the punch
        b.sh = [b.sh[0] + b.f * 6 * k * u, b.sh[1]];
      }
      const L = 31 * k;
      const eL = ik(lead(sL, b), gL, L), eR = ik(sR, gR, L);
      fig[c] = { c, f: b.f, s: k, sx: b.sx, sy: b.sy, down: b.down, stag: b.stag, clinch: b.clinch,
        head: b.head, headR: b.headR, neck: [b.sh[0] + b.f * 2 * k, b.sh[1] - 8 * k], sh: b.sh, hip: b.hip,
        kneeF: b.kneeF, kneeB: b.kneeB, footF: b.footF, footB: b.footB,
        lead: { sh: sL, el: eL, gl: gL }, rear: { sh: sR, el: eR, gl: gR }, aim, contact };
    }
    function lead(s) { return s; }
    const st = stats(rec, T);
    let phase = "live";
    if (T < 0.05) phase = "bell";
    if (T >= rec.end.t) phase = rec.end.how === "bell" ? "ended" : "stopped";
    let count = null;
    for (const cE of idx.counts) if (cE.t <= T && T < cE.t + 1) count = { n: cE.effect.n, who: cE.target };
    for (const d of idx.downs) if (T >= d.t && T < d.up && !count) count = { n: 0, who: d.who };
    if (idx.clinches.some(cl => T >= cl.t && T < cl.until)) phase = phase === "live" ? "clinch" : phase;
    const order = P.red[1] > P.blue[1] ? ["red", "blue"] : ["blue", "red"];
    return { T, clock: clockShort(Math.min(T, rec.end.t)), clockFine: clock(Math.min(T, rec.end.t)), phase, count, order, fighters: fig,
      stats: { red: { thrown: st.red.thrown, landed: st.red.landed }, blue: { thrown: st.blue.thrown, landed: st.blue.landed } },
      kd: { red: st.red.kdAgainst, blue: st.blue.kdAgainst }, pos: P };
  }
  function replayLength(rec) { return rec.end.t + 3; }

  /* ---------- exports ---------- */
  function recordJSON(rec) { return JSON.stringify(rec, null, 1); }
  function loadRecord(text) {
    let r;
    try { r = JSON.parse(text); } catch (e) { return { ok: false, error: "The file is not valid JSON." }; }
    if (!r || r.format !== "boxing-round-record" || !Array.isArray(r.events) || !r.fighters || !r.end) return { ok: false, error: "This JSON is not a round record from this page (format field is missing or different)." };
    const num = v => typeof v === "number" && isFinite(v), okWord = v => v === undefined || v === null || (typeof v === "string" && /^[A-Za-z -]{0,40}$/.test(v));
    if (r.events.length > 5000 || !num(r.seed) || !num(r.end.t)) return { ok: false, error: "The record is too long, or its seed or end time is not a number." };
    for (const c of ["red", "blue"]) {
      const f = r.fighters[c];
      if (!f || typeof f.name !== "string" || f.name.length > 40 || Object.keys(f).some(k => k !== "name" && k !== "corner" && !num(f[k]))) return { ok: false, error: `The ${c} fighter's name or ratings are not valid.` };
    }
    for (let i = 0; i < r.events.length; i++) {
      const e = r.events[i];
      if (!e || ["red", "blue", "ref"].indexOf(e.actor) < 0 || !okWord(e.type) || !okWord(e.target) || !okWord(e.result)) return { ok: false, error: `Event ${i + 1}: who, what, target or result is not valid.` };
      if (e.id !== i + 1 || typeof e.t !== "number" || (i && e.t < r.events[i - 1].t)) return { ok: false, error: `Event ${i + 1}: id or time is out of order.` };
      if (!e.pos || !e.pos.red || !e.pos.blue) return { ok: false, error: `Event ${i + 1}: positions are missing.` };
    }
    return { ok: true, record: r };
  }
  function eventsCSV(rec) {
    const q = s => '"' + String(s).replace(/"/g, '""') + '"';
    return "id,t,actor,type,target,result,effect,red_x,red_y,blue_x,blue_y\n" + rec.events.map(e => [e.id, e.t.toFixed(2), e.actor, e.type, e.target || "", e.result || "", q(effectText(e)), e.pos.red[0], e.pos.red[1], e.pos.blue[0], e.pos.blue[1]].join(",")).join("\n") + "\n";
  }

  return { stats, score, points, recap, summaryText, describe, effectText, keyMoments, cues, cueAt, cuesCSV, cuesVTT, frameAt, posAt, project,
    replayLength, recordJSON, loadRecord, eventsCSV, clock, clockShort, isPunch, STAGE, RETRACT, name };
});
