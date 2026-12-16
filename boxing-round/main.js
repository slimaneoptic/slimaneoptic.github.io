/* Page logic. Reads the event record through BoxDerive only. */
(function () {
  "use strict";
  const E = window.BoxEngine, D = window.BoxDerive;
  const $ = id => document.getElementById(id);
  const track = n => { try { window.scTrack && window.scTrack(n); } catch (e) { /* ignore */ } };
  const KEYS = E.RATINGS.concat(["reach_cm"]);
  const reduce = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  const S = { fighters: null, record: null, cues: [], T: 0, playing: false, speed: 1, last: 0 };
  window.__box = S;

  /* ---------- fighters form ---------- */
  function buildForm(f) {
    const form = $("fighters"); form.innerHTML = "";
    for (const c of ["red", "blue"]) {
      const fs = document.createElement("fieldset"); fs.className = c;
      fs.innerHTML = `<legend>${c === "red" ? "Red" : "Blue"} corner<small>${esc(f[c].name)}</small></legend>`;
      const nm = document.createElement("div"); nm.className = "fr name";
      nm.innerHTML = `<label class="vh" for="in-${c}-name">${c === "red" ? "Red" : "Blue"} corner name</label><input id="in-${c}-name" type="text" maxlength="40" value="${esc(f[c].name)}" autocomplete="off">`;
      fs.appendChild(nm);
      for (const k of KEYS) {
        const lo = k === "reach_cm" ? E.REACH_MIN : 0, hi = k === "reach_cm" ? E.REACH_MAX : 100;
        const row = document.createElement("div"); row.className = "fr";
        row.innerHTML = `<label for="in-${c}-${k}">${E.LABELS[k]}</label><input id="in-${c}-${k}" aria-label="${E.LABELS[k]}, ${c === "red" ? "red" : "blue"} corner" type="number" inputmode="numeric" min="${lo}" max="${hi}" step="1" value="${f[c][k]}">`;
        fs.appendChild(row);
      }
      form.appendChild(fs);
    }
  }
  function readForm() {
    const out = { red: {}, blue: {} }; let err = null;
    for (const c of ["red", "blue"]) {
      const nm = $("in-" + c + "-name"); out[c].name = nm.value.trim();
      if (!out[c].name && !err) err = { el: nm, msg: `${c === "red" ? "Red" : "Blue"} corner: the name is empty.` };
      for (const k of KEYS) {
        const el = $("in-" + c + "-" + k), v = el.value.trim(), n = Number(v);
        const lo = k === "reach_cm" ? E.REACH_MIN : 0, hi = k === "reach_cm" ? E.REACH_MAX : 100;
        const bad = v === "" || !isFinite(n) || n < lo || n > hi;
        el.setAttribute("aria-invalid", bad ? "true" : "false");
        if (bad && !err) err = { el, msg: `${c === "red" ? "Red" : "Blue"} corner, ${E.LABELS[k]}: enter a number from ${lo} to ${hi}.` };
        out[c][k] = n;
      }
    }
    return { fighters: out, err };
  }

  /* ---------- run ---------- */
  function run() {
    track("run-round");
    const r = readForm();
    $("formerr").textContent = "";
    if (r.err) { $("formerr").textContent = r.err.msg + " The round was not run."; r.err.el.focus(); return; }
    let seed = Math.floor(Number($("seed").value));
    if (!isFinite(seed) || seed < 1 || seed > 999999) { $("formerr").textContent = "Seed: enter a whole number from 1 to 999999."; $("seed").focus(); return; }
    S.fighters = r.fighters;
    setRecord(E.engine(S.fighters, seed), true);
  }
  function setRecord(rec, announce) {
    S.record = rec; S.cues = D.cues(rec); S.T = 0;
    $("seek").max = D.replayLength(rec).toFixed(1);
    renderText();
    if (announce) {
      const sc = D.score(rec), st = sc.stats;
      $("announce").textContent = "";
      setTimeout(() => {
        $("announce").textContent = `Round done. ${sc.line}${sc.winner ? " for " + rec.fighters[sc.winner].name : ", even"}${sc.stopped ? ", stopped by " + sc.how + " at " + D.clockShort(rec.end.t) : ""}. Landed: ${rec.fighters.red.name} ${st.red.landed} of ${st.red.thrown}, ${rec.fighters.blue.name} ${st.blue.landed} of ${st.blue.thrown}. Knockdowns: ${st.red.kdFor + st.blue.kdFor}.`;
      }, 60);
    }
    setPlaying(!reduce && announce);
    draw();
  }

  /* ---------- text outputs ---------- */
  function esc(s) { return String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])); }
  function renderText() {
    const rec = S.record, sc = D.score(rec), st = sc.stats, R = rec.fighters.red.name, B = rec.fighters.blue.name;
    $("score").innerHTML = `<div class="card" role="table" aria-label="Score card">
      <div class="r ${sc.winner === "red" ? "" : ""}" role="row"><span role="rowheader">Red: ${esc(R)}</span></div><div class="pts r ${sc.winner === "red" ? "win" : ""}" role="cell">${sc.red}</div>
      <div class="b" role="row"><span role="rowheader">Blue: ${esc(B)}</span></div><div class="pts b ${sc.winner === "blue" ? "win" : ""}" role="cell">${sc.blue}</div></div>
      <p class="reason"><strong>${sc.winner ? esc(rec.fighters[sc.winner].name) + " wins the round" : "Even round"}${sc.stopped ? " by " + sc.how + " at " + D.clockShort(rec.end.t) : ""}.</strong> ${sc.reason.map(esc).join(" ")}</p>
      <p class="reason">Points used for the card: landed jab 1, landed power punch 2, landed counter +0.5, a hurt opponent +2, each knockdown minus 1 point on the card.</p>`;
    $("recap").innerHTML = D.recap(rec).map(p => `<p>${esc(p)}</p>`).join("");
    const rows = [["Thrown", "thrown"], ["Landed", "landed"], ["Jabs landed", "jabsLanded"], ["Power punches landed", "powerLanded"], ["To the head", "head"], ["To the body", "body"], ["Blocked", "blocked"], ["Slipped", "slipped"], ["Missed", "missed"], ["Counters landed", "counters"], ["Knockdowns scored", "kdFor"]];
    $("stats").innerHTML = `<caption>Counted from the event record, seed ${rec.seed}</caption><thead><tr><th scope="col">Stat</th><th scope="col" class="num">Red: ${esc(R)}</th><th scope="col" class="num">Blue: ${esc(B)}</th></tr></thead><tbody>` +
      rows.map(([l, k]) => `<tr><th scope="row">${l}</th><td class="num" data-k="red-${k}">${st.red[k]}</td><td class="num" data-k="blue-${k}">${st.blue[k]}</td></tr>`).join("") + "</tbody>";
    $("cues").innerHTML = `<caption>${S.cues.length} cues</caption><thead><tr><th scope="col">Cue</th><th scope="col">Start</th><th scope="col" class="num">Seconds available</th><th scope="col">Priority</th><th scope="col">What happened</th><th scope="col">Event ids</th><th scope="col">Replay</th></tr></thead><tbody>` +
      S.cues.map(c => `<tr data-cue="${c.index}"><td>${c.index}</td><td>${D.clock(c.start)}</td><td class="num">${c.avail.toFixed(1)}</td><td>${c.priority}</td><td>${esc(c.text)}</td><td>${c.ids.join(", ")}</td><td><button type="button" data-seek="${c.start}" aria-label="Play from cue ${c.index}, ${D.clock(c.start)}">Play from here</button></td></tr>`).join("") + "</tbody>";
    $("summary").textContent = D.summaryText(rec);
    renderEvents();
  }
  function renderEvents() {
    const rec = S.record, show = $("show-moves").checked;
    const list = rec.events.filter(e => show || e.type !== "move");
    const who = c => c === "ref" ? "Referee" : (c === "red" ? "Red" : "Blue") + ": " + rec.fighters[c].name;
    $("events").innerHTML = `<caption>${list.length} of ${rec.events.length} events shown</caption><thead><tr><th scope="col" class="num">Id</th><th scope="col">Time</th><th scope="col">Who</th><th scope="col">Event</th><th scope="col">Target</th><th scope="col">Result</th><th scope="col">Effect</th></tr></thead><tbody>` +
      list.map(e => {
        const key = ["knockdown", "stagger", "stoppage", "getup"].indexOf(e.type) >= 0 || e.effect.knockdown;
        return `<tr${key ? ' class="key"' : ""}><td class="num">${e.id}</td><td>${D.clock(e.t)}</td><td class="who-${e.actor}">${esc(who(e.actor))}</td><td>${e.counter ? "counter " : ""}${esc(e.type)}</td><td>${e.target ? (e.target === "red" || e.target === "blue" ? esc(who(e.target)) : esc(e.target)) : ""}</td><td>${esc(e.result || "")}</td><td>${esc(D.effectText(e))}</td></tr>`;
      }).join("") + "</tbody>";
  }

  /* ---------- replay ---------- */
  const cv = $("cv"), ctx = cv.getContext("2d");
  function fitCanvas() {
    const dpr = Math.min(2, window.devicePixelRatio || 1), w = cv.clientWidth || 1000;
    cv.width = Math.round(w * dpr); cv.height = Math.round(w * 0.56 * dpr);
    draw();
  }
  function setPlaying(p) {
    S.playing = p; $("b-play").textContent = p ? "Pause" : "Play"; $("b-play").setAttribute("aria-pressed", p ? "true" : "false");
    if (p && S.record && S.T >= D.replayLength(S.record) - 0.01) S.T = 0;
    S.last = performance.now();
    if (p) requestAnimationFrame(tick);
  }
  function tick(now) {
    if (!S.playing) return;
    const dt = Math.min(0.1, (now - S.last) / 1000); S.last = now;
    S.T += dt * S.speed;
    const end = D.replayLength(S.record);
    if (S.T >= end) { S.T = end; setPlaying(false); }
    draw();
    if (S.playing) requestAnimationFrame(tick);
  }
  const COL = { red: "#a3262a", blue: "#1d4a91", redGlove: "#b8282c", blueGlove: "#2457ad", skinR: "#c99272", skinB: "#8a5a3e", trunkR: "#8f1f24", trunkB: "#183f7c" };
  function draw() {
    if (!S.record) return;
    const rec = S.record, T = S.T, fr = D.frameAt(rec, T);
    const k = cv.width / 1000;
    ctx.setTransform(k, 0, 0, k, 0, 0);
    // arena
    ctx.fillStyle = "#1e2a38"; ctx.fillRect(0, 0, 1000, 560);
    const g = ctx.createRadialGradient(500, 330, 60, 500, 330, 560); g.addColorStop(0, "#33465c"); g.addColorStop(1, "#1a2430");
    ctx.fillStyle = g; ctx.fillRect(0, 0, 1000, 560);
    const P = (x, y) => D.project(x, y);
    // broadcast camera: follows the midpoint of the two fighters, zoomed in (drawing only, stage units stay the same)
    const fa = fr.fighters.red, fb = fr.fighters.blue, Z = 1.5;
    let cx = (fa.sx + fb.sx) / 2, cy = (fa.sy + fb.sy) / 2 - 70;
    cx = Math.max(500 / Z, Math.min(1000 - 500 / Z, cx)); cy = Math.max(280 / Z, Math.min(560 - 280 / Z, cy));
    ctx.setTransform(k * Z, 0, 0, k * Z, k * (500 - cx * Z), k * (280 - cy * Z));
    // apron and floor
    const H = 3.05, A = 3.45;
    poly([P(-A, A), P(A, A), P(A, -A), P(-A, -A)], "#2c3d52");
    const ap = [P(-A, -A), P(A, -A)]; ctx.fillStyle = "#24344a"; ctx.fillRect(ap[0][0], ap[0][1], ap[1][0] - ap[0][0], 26);
    poly([P(-H, H), P(H, H), P(H, -H), P(-H, -H)], "#e4ddcd");
    // canvas logo ring and centre mark
    ctx.strokeStyle = "rgba(24,34,45,.12)"; ctx.lineWidth = 2; ctx.beginPath();
    for (let i = 0; i <= 48; i++) { const a = i / 48 * Math.PI * 2, p = P(Math.cos(a) * 1.1, Math.sin(a) * 1.1); i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]); }
    ctx.stroke();
    const posts = [[-H, H, COL.red], [H, H, "#f2f2f2"], [H, -H, COL.blue], [-H, -H, "#f2f2f2"]];
    const ropeH = [34, 62, 90];
    const rope = (a, b) => { for (const h of ropeH) { ctx.strokeStyle = "#f5f2ea"; ctx.lineWidth = 3 * a[2]; ctx.beginPath(); ctx.moveTo(a[0], a[1] - h * a[2]); ctx.lineTo(b[0], b[1] - h * b[2]); ctx.stroke(); } };
    const post = p => { const q = P(p[0], p[1]); ctx.fillStyle = p[2]; ctx.fillRect(q[0] - 5 * q[2], q[1] - 100 * q[2], 10 * q[2], 100 * q[2]); };
    rope(P(-H, H), P(H, H)); rope(P(-H, H), P(-H, -H)); rope(P(H, H), P(H, -H));
    post(posts[0]); post(posts[1]);
    // fighters, far one first
    for (const c of fr.order) fighter(fr.fighters[c], rec);
    // the punching arm of either fighter is drawn again on top, so the glove is never hidden at contact
    for (const c of fr.order) {
      const f = fr.fighters[c];
      if (f.contact && f.contact.u > 0.35 && !f.down) {
        const arm = f[f.contact.glove], skin = c === "red" ? COL.skinR : COL.skinB;
        limb(arm.sh, arm.el, arm.gl, 9.5 * f.s, skin); gloveAt(arm.gl, 9 * f.s, c === "red" ? COL.redGlove : COL.blueGlove);
      }
    }
    // contact flash
    for (const c of ["red", "blue"]) {
      const f = fr.fighters[c];
      if (f.contact && f.contact.result === "landed" && Math.abs(T - f.contact.t) < 0.09 && f.aim) star(f.aim[0], f.aim[1], 1 - Math.abs(T - f.contact.t) / 0.09);
    }
    post(posts[3]); post(posts[2]);
    rope(P(-H, -H), P(H, -H));
    tags(fr, rec);
    ctx.setTransform(k, 0, 0, k, 0, 0);
    bug(fr, rec);
    // seek and time text
    $("seek").value = Math.min(T, D.replayLength(rec)).toFixed(1);
    $("seek").setAttribute("aria-valuetext", `${fr.clock} of ${D.clockShort(rec.end.t)}`);
    $("tc").textContent = fr.clockFine;
    const ci = D.cueAt(S.cues, T);
    if (ci !== S.cueShown) {
      S.cueShown = ci;
      const c = S.cues[ci];
      $("cue-meta").textContent = c ? `Cue ${c.index} of ${S.cues.length}, at ${D.clock(c.start)}, ${c.avail.toFixed(1)} s available, priority ${c.priority}, events ${c.ids.join(", ")}` : "Cue";
      $("cue-text").textContent = c ? c.text : "Before the first cue.";
      document.querySelectorAll("#cues tr.active").forEach(r => r.classList.remove("active"));
      if (c) { const row = document.querySelector(`#cues tr[data-cue="${c.index}"]`); if (row) row.classList.add("active"); }
    }
    const st = fr.stats;
    $("nowline").textContent = `Replay at ${fr.clock}. Landed so far: ${rec.fighters.red.name} ${st.red.landed} of ${st.red.thrown}, ${rec.fighters.blue.name} ${st.blue.landed} of ${st.blue.thrown}.${fr.count ? " Count over " + rec.fighters[fr.count.who].name + (fr.count.n ? ": " + fr.count.n : "") + "." : ""}${fr.phase === "stopped" ? " Stopped." : fr.phase === "ended" ? " Round over." : fr.phase === "clinch" ? " Clinch." : ""}`;
  }
  function poly(pts, fill) { ctx.fillStyle = fill; ctx.beginPath(); pts.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.closePath(); ctx.fill(); }
  function line(a, b, w, col) { ctx.strokeStyle = col; ctx.lineWidth = w; ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); }
  function limb(a, b, c, w, col) { ctx.strokeStyle = col; ctx.lineWidth = w; ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.lineTo(c[0], c[1]); ctx.stroke(); }
  function star(x, y, a) {
    ctx.save(); ctx.globalAlpha = Math.max(0, a); ctx.strokeStyle = "#fffbe8"; ctx.lineWidth = 2.5;
    for (let i = 0; i < 8; i++) { const an = i / 8 * Math.PI * 2; line([x + Math.cos(an) * 7, y + Math.sin(an) * 7], [x + Math.cos(an) * 17, y + Math.sin(an) * 17], 2.5, "#fffbe8"); }
    ctx.restore();
  }
  function fighter(f, rec) {
    const c = f.c, k = f.s, skin = c === "red" ? COL.skinR : COL.skinB, dark = c === "red" ? "#a8765a" : "#6e452f";
    const glove = c === "red" ? COL.redGlove : COL.blueGlove, trunk = c === "red" ? COL.trunkR : COL.trunkB;
    ctx.save();
    // shadow
    ctx.fillStyle = "rgba(20,25,30,.22)"; ctx.beginPath(); ctx.ellipse(f.sx, f.sy + 2, 34 * k * (1 + f.down * 1.4), 7 * k, 0, 0, Math.PI * 2); ctx.fill();
    if (f.down > 0) { const dir = f.sx < 500 ? 1 : -1; ctx.translate(f.sx, f.sy); ctx.rotate(dir * f.down * 1.42); ctx.translate(-f.sx, -f.sy); }   // falls toward the middle of the ring
    // back leg, rear arm
    limb(f.hip, f.kneeB, f.footB, 12 * k, dark);
    boot(f.footB, f.f, k);
    limb(f.rear.sh, f.rear.el, f.rear.gl, 9 * k, dark);
    gloveAt(f.rear.gl, 8.5 * k, glove);
    // torso
    const sh = f.sh, hp = f.hip, n = [-(sh[1] - hp[1]), sh[0] - hp[0]], nl = Math.hypot(n[0], n[1]) || 1;
    const nx = n[0] / nl, ny = n[1] / nl;
    poly([[sh[0] + nx * 17 * k, sh[1] + ny * 17 * k], [sh[0] - nx * 17 * k, sh[1] - ny * 17 * k], [hp[0] - nx * 13 * k, hp[1] - ny * 13 * k], [hp[0] + nx * 13 * k, hp[1] + ny * 13 * k]], skin);
    ctx.fillStyle = skin; ctx.beginPath(); ctx.arc(sh[0], sh[1] + 2 * k, 15 * k, 0, Math.PI * 2); ctx.fill();
    // trunks
    const tr = [hp[0], hp[1] - 8 * k];
    poly([[tr[0] - 15 * k, tr[1]], [tr[0] + 15 * k, tr[1]], [tr[0] + 18 * k, tr[1] + 26 * k], [tr[0] + 2 * k, tr[1] + 28 * k], [tr[0], tr[1] + 18 * k], [tr[0] - 3 * k, tr[1] + 28 * k], [tr[0] - 18 * k, tr[1] + 26 * k]], trunk);
    line([tr[0] - 15 * k, tr[1] + 1 * k], [tr[0] + 15 * k, tr[1] + 1 * k], 4 * k, "#f4f1e8");
    // front leg
    limb([hp[0] + f.f * 4 * k, hp[1] + 6 * k], f.kneeF, f.footF, 12.5 * k, skin);
    boot(f.footF, f.f, k);
    // neck and head
    line(f.neck, [f.head[0], f.head[1] + 6 * k], 9 * k, skin);
    ctx.fillStyle = skin; ctx.beginPath(); ctx.arc(f.head[0], f.head[1], f.headR, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#2a211c"; ctx.beginPath(); ctx.arc(f.head[0] - f.f * 1.5 * k, f.head[1] - 2 * k, f.headR * 0.98, Math.PI * (f.f > 0 ? 0.95 : 1.05), Math.PI * (f.f > 0 ? 1.95 : 0.05) + (f.f > 0 ? 0 : Math.PI * 2), f.f < 0); ctx.fill();
    ctx.fillStyle = skin; ctx.beginPath(); ctx.arc(f.head[0] + f.f * 11 * k, f.head[1] + 2 * k, 3 * k, 0, Math.PI * 2); ctx.fill();
    // lead arm in front
    limb(f.lead.sh, f.lead.el, f.lead.gl, 9.5 * k, skin);
    gloveAt(f.lead.gl, 9 * k, glove);
    ctx.restore();
  }
  // name tags (text, not only colour), drawn last so nobody stands in front of them; the nearer one moves down if they touch
  function tags(fr, rec) {
    const boxes = fr.order.map(c => {
      const f = fr.fighters[c], k = f.s;
      ctx.font = `600 ${Math.round(13 * k)}px system-ui, sans-serif`;
      const label = (c === "red" ? "Red " : "Blue ") + rec.fighters[c].name.split(" ").slice(-1)[0], w = ctx.measureText(label).width + 12;
      return { c, k, label, w, h: 18 * k, x: f.sx - f.f * 34 * k - w / 2, y: f.sy + 10 };
    });
    const [p, q] = boxes;
    if (p.x < q.x + q.w + 4 && q.x < p.x + p.w + 4 && Math.abs(p.y - q.y) < p.h + 4) q.y = p.y + p.h + 4;
    ctx.textAlign = "center";
    for (const b of boxes) {
      ctx.font = `600 ${Math.round(13 * b.k)}px system-ui, sans-serif`;
      ctx.fillStyle = b.c === "red" ? COL.red : COL.blue; ctx.fillRect(b.x, b.y, b.w, b.h);
      ctx.fillStyle = "#fff"; ctx.fillText(b.label, b.x + b.w / 2, b.y + 13 * b.k);
    }
  }
  function boot(p, f, k) { ctx.fillStyle = "#20262d"; ctx.beginPath(); ctx.ellipse(p[0] + f * 5 * k, p[1] - 2 * k, 10 * k, 5 * k, 0, 0, Math.PI * 2); ctx.fill(); }
  function gloveAt(p, r, col) { ctx.fillStyle = col; ctx.beginPath(); ctx.arc(p[0], p[1], r, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = "rgba(0,0,0,.35)"; ctx.lineWidth = 1.2; ctx.stroke(); }
  function bug(fr, rec) {
    // broadcast score graphic
    const x = 18, y = 16, w = 330;
    ctx.fillStyle = "rgba(20,28,38,.92)"; ctx.fillRect(x, y, w, 76);
    ctx.fillStyle = "#f4efe2"; ctx.fillRect(x + w - 92, y, 92, 76);
    ctx.fillStyle = "#18222d"; ctx.textAlign = "center";
    ctx.font = "600 14px 'Bahnschrift','Roboto Condensed','Arial Narrow',sans-serif"; ctx.fillText("Round 1", x + w - 46, y + 24);
    ctx.font = "700 30px 'Bahnschrift','Roboto Condensed','Arial Narrow',sans-serif"; ctx.fillText(fr.clock, x + w - 46, y + 58);
    for (const [i, c] of [[0, "red"], [1, "blue"]]) {
      const yy = y + 8 + i * 34;
      ctx.fillStyle = c === "red" ? COL.red : COL.blue; ctx.fillRect(x + 8, yy, 8, 26);
      ctx.textAlign = "left"; ctx.fillStyle = "#fff"; ctx.font = "600 17px 'Bahnschrift','Roboto Condensed','Arial Narrow',sans-serif";
      ctx.fillText(rec.fighters[c].name.split(" ").slice(-1)[0] + (fr.kd[c] ? "  KD " + fr.kd[c] : ""), x + 24, yy + 19);
      ctx.textAlign = "right"; ctx.font = "700 18px 'Bahnschrift','Roboto Condensed','Arial Narrow',sans-serif";
      ctx.fillText(fr.stats[c].landed + "/" + fr.stats[c].thrown, x + w - 104, yy + 19);
    }
    ctx.textAlign = "right"; ctx.fillStyle = "rgba(255,255,255,.75)"; ctx.font = "12px system-ui,sans-serif"; ctx.fillText("landed/thrown", x + w - 104, y + 90);
    let banner = null;
    if (fr.count) banner = fr.count.n ? `Count ${fr.count.n}: ${rec.fighters[fr.count.who].name}` : `${rec.fighters[fr.count.who].name} is down`;
    if (fr.phase === "stopped") banner = `Stopped: ${rec.fighters[rec.end.loser].name} loses by ${rec.end.how}`;
    if (fr.phase === "ended") { const sc = D.score(rec); banner = `End of round: ${sc.line}${sc.winner ? " " + rec.fighters[sc.winner].name : " even"}`; }
    if (banner) {
      ctx.font = "700 24px 'Bahnschrift','Roboto Condensed','Arial Narrow',sans-serif"; ctx.textAlign = "center";
      const bw = ctx.measureText(banner).width + 40;
      ctx.fillStyle = "rgba(244,239,226,.96)"; ctx.fillRect(500 - bw / 2, 500, bw, 42);
      ctx.fillStyle = "#18222d"; ctx.fillText(banner, 500, 529);
    }
  }
  function seekTo(t) { S.T = Math.max(0, Math.min(D.replayLength(S.record), t)); draw(); }
  function keyJump(dir) {
    const keys = S.cues.filter(c => c.priority <= 2).map(c => c.start);
    const t = dir > 0 ? keys.find(x => x > S.T + 0.05) : keys.slice().reverse().find(x => x < S.T - 0.05);
    if (t !== undefined) seekTo(t);
    else $("announce").textContent = dir > 0 ? "No more key events after this point." : "No key event before this point.";
  }

  /* ---------- change one rating ---------- */
  function avg(fighters, n) {
    const a = { redLanded: 0, blueLanded: 0, margin: 0, redWins: 0, blueWins: 0, kd: 0, stops: 0 };
    for (let s = 1; s <= n; s++) {
      const r = E.engine(fighters, s), sc = D.score(r);
      a.redLanded += sc.stats.red.landed; a.blueLanded += sc.stats.blue.landed; a.margin += sc.red - sc.blue;
      if (sc.winner === "red") a.redWins++; if (sc.winner === "blue") a.blueWins++;
      a.kd += sc.stats.red.kdFor + sc.stats.blue.kdFor; if (sc.stopped) a.stops++;
    }
    for (const k of ["redLanded", "blueLanded", "margin", "kd"]) a[k] /= n;
    return a;
  }
  function compare() {
    track("compare-rating");
    $("ch-err").textContent = "";
    const r = readForm();
    if (r.err) { $("ch-err").textContent = r.err.msg; return; }
    const who = $("ch-who").value, key = $("ch-key").value, v = $("ch-val").value.trim(), n = Number(v);
    const lo = key === "reach_cm" ? E.REACH_MIN : 0, hi = key === "reach_cm" ? E.REACH_MAX : 100;
    if (v === "" || !isFinite(n) || n < lo || n > hi) { $("ch-err").textContent = `New value: enter a number from ${lo} to ${hi}.`; $("ch-val").focus(); return; }
    const before = r.fighters, after = JSON.parse(JSON.stringify(before)); after[who][key] = n;
    const seed = Math.max(1, Math.floor(Number($("seed").value)) || 1);
    const a = E.engine(before, seed), b = E.engine(after, seed), sa = D.score(a), sb = D.score(b);
    let div = null;
    for (let i = 0; i < Math.min(a.events.length, b.events.length); i++) {
      const x = a.events[i], y = b.events[i];
      if (x.t !== y.t || x.type !== y.type || x.actor !== y.actor || x.result !== y.result) { div = Math.min(x.t, y.t); break; }
    }
    const fname = before[who].name, lab = E.LABELS[key];
    const rowsA = [["Red landed / thrown", s => s.stats.red.landed + " / " + s.stats.red.thrown], ["Blue landed / thrown", s => s.stats.blue.landed + " / " + s.stats.blue.thrown], ["Knockdowns", s => s.stats.red.kdFor + s.stats.blue.kdFor], ["Score", s => s.line + (s.winner ? " " + (s.winner === "red" ? "Red" : "Blue") : " even") + (s.stopped ? " (" + s.how + ")" : "")]];
    const out = $("change-out");
    out.innerHTML = `<div><h3>Same seed (${seed}), ${esc(fname)}: ${esc(lab)} ${before[who][key]} to ${n}</h3>
      <p>${div === null ? "The two rounds are identical." : "The rounds are the same until " + D.clock(div) + ", then they split."}</p>
      <table><caption>One round before and after</caption><thead><tr><th scope="col">Measure</th><th scope="col" class="num">Before</th><th scope="col" class="num">After</th></tr></thead><tbody>${rowsA.map(([l, f]) => `<tr><th scope="row">${l}</th><td class="num">${f(sa)}</td><td class="num">${f(sb)}</td></tr>`).join("")}</tbody></table></div>
      <div id="ch-many"><h3>200 rounds, seeds 1 to 200</h3><p>Running 400 rounds...</p></div>`;
    $("announce").textContent = "Same-seed comparison ready. Running 200 rounds before and after.";
    $("b-compare").disabled = true;
    setTimeout(() => {
      const t0 = performance.now();
      const A = avg(before, 200), B = avg(after, 200), ms = Math.round(performance.now() - t0);
      const f1 = x => (Math.round(x * 100) / 100).toFixed(2);
      const d = (x, y) => { const z = y - x; return (z > 0 ? "+" : "") + f1(z); };
      const rows = [["Red punches landed, average", A.redLanded, B.redLanded], ["Blue punches landed, average", A.blueLanded, B.blueLanded], ["Score margin, red minus blue, average", A.margin, B.margin],
        ["Rounds won by red", A.redWins, B.redWins], ["Rounds won by blue", A.blueWins, B.blueWins], ["Knockdowns per round", A.kd, B.kd], ["Stoppages in 200 rounds", A.stops, B.stops]];
      $("ch-many").innerHTML = `<h3>200 rounds, seeds 1 to 200</h3>
        <table><caption>Averages over 200 rounds (${ms} ms for 400 rounds in this browser)</caption><thead><tr><th scope="col">Measure</th><th scope="col" class="num">Before</th><th scope="col" class="num">After</th><th scope="col" class="num">Change</th></tr></thead><tbody>${rows.map(([l, x, y]) => `<tr><th scope="row">${l}</th><td class="num">${Number.isInteger(x) ? x : f1(x)}</td><td class="num">${Number.isInteger(y) ? y : f1(y)}</td><td class="num">${d(x, y)}</td></tr>`).join("")}</tbody></table>`;
      $("announce").textContent = `200 rounds done. Red landed ${f1(A.redLanded)} before, ${f1(B.redLanded)} after. Blue landed ${f1(A.blueLanded)} before, ${f1(B.blueLanded)} after. Score margin ${f1(A.margin)} before, ${f1(B.margin)} after.`;
      $("b-compare").disabled = false;
    }, 30);
  }

  /* ---------- files ---------- */
  function download(name, text, type) {
    const url = URL.createObjectURL(new Blob([text], { type }));
    const a = document.createElement("a"); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }
  function onLink(id, fn) { $(id).addEventListener("click", ev => { ev.preventDefault(); fn(); }); }

  /* ---------- wiring ---------- */
  function init(fighters) {
    S.fighters = fighters; buildForm(fighters);
    $("ch-key").innerHTML = KEYS.map(k => `<option value="${k}">${E.LABELS[k]}</option>`).join("");
    const syncVal = () => { const f = readForm().fighters; $("ch-val").value = Math.min(KEYS.indexOf($("ch-key").value) === KEYS.length - 1 ? E.REACH_MAX : 100, (f[$("ch-who").value][$("ch-key").value] || 0) + 20); };
    $("ch-key").addEventListener("change", syncVal); $("ch-who").addEventListener("change", syncVal); syncVal();
    $("b-run").addEventListener("click", run);
    $("seed").addEventListener("keydown", e => { if (e.key === "Enter") run(); });
    $("b-play").addEventListener("click", () => { track("play-pause"); setPlaying(!S.playing); });
    $("seek").addEventListener("input", () => { S.T = Number($("seek").value); draw(); });
    $("seek").addEventListener("change", () => track("seek"));
    document.querySelectorAll("[data-speed]").forEach(b => b.addEventListener("click", () => {
      track("speed"); S.speed = Number(b.dataset.speed);
      document.querySelectorAll("[data-speed]").forEach(x => x.setAttribute("aria-pressed", x === b ? "true" : "false"));
    }));
    $("b-next").addEventListener("click", () => { track("next-key-event"); keyJump(1); });
    $("b-prev").addEventListener("click", () => { track("prev-key-event"); keyJump(-1); });
    $("cues").addEventListener("click", e => { const b = e.target.closest("[data-seek]"); if (b) { track("cue-play"); seekTo(Number(b.dataset.seek)); setPlaying(true); } });
    $("show-moves").addEventListener("change", () => { track("show-moves"); renderEvents(); });
    $("b-compare").addEventListener("click", compare);
    onLink("dl-template", () => { track("csv-template"); download("fighters-template.csv", E.toCSV(readForm().fighters.red.name ? readForm().fighters : fighters), "text/csv"); });
    onLink("dl-json", () => { track("download-json"); download(`round-seed-${S.record.seed}.json`, D.recordJSON(S.record), "application/json"); });
    onLink("dl-txt", () => { track("download-txt"); download(`round-seed-${S.record.seed}.txt`, D.summaryText(S.record), "text/plain"); });
    onLink("dl-events", () => { track("download-events"); download(`round-seed-${S.record.seed}-events.csv`, D.eventsCSV(S.record), "text/csv"); });
    onLink("dl-cues-csv", () => { track("download-cues-csv"); download(`cues-seed-${S.record.seed}.csv`, D.cuesCSV(S.cues), "text/csv"); });
    onLink("dl-cues-vtt", () => { track("download-cues-vtt"); download(`cues-seed-${S.record.seed}.vtt`, D.cuesVTT(S.cues), "text/vtt"); });
    $("f-csv").addEventListener("change", async e => {
      track("import-csv"); const file = e.target.files[0]; e.target.value = ""; if (!file) return;
      const res = E.parseCSV(await file.text()), msg = $("csvmsg");
      if (!res.ok) { msg.className = "csvmsg"; msg.textContent = res.error + " The current fighters are kept."; return; }
      buildForm(res.fighters); syncVal();
      msg.className = "csvmsg ok"; msg.textContent = `Loaded ${res.fighters.red.name} (red) and ${res.fighters.blue.name} (blue). Press Run round.`;
    });
    $("f-json").addEventListener("change", async e => {
      track("load-record"); const file = e.target.files[0]; e.target.value = ""; if (!file) return;
      const res = D.loadRecord(await file.text()), msg = $("jsonmsg");
      if (!res.ok) { msg.className = "csvmsg"; msg.textContent = res.error + " The current round is kept."; return; }
      msg.className = "csvmsg ok"; msg.textContent = `Loaded the saved record (seed ${res.record.seed}, ${res.record.events.length} events). Replay, score, recap and cues now come from it.`;
      buildForm(res.record.fighters); $("seed").value = res.record.seed; setRecord(res.record, true);
    });
    window.addEventListener("resize", fitCanvas);
    fitCanvas();
    setRecord(E.engine(fighters, Number($("seed").value) || 7), false);
  }
  window.__boxLoad = text => { const r = D.loadRecord(text); if (r.ok) setRecord(r.record, false); return r.ok; };
  fetch("data/fighters.csv?v=1").then(r => r.text()).then(t => {
    const res = E.parseCSV(t);
    if (!res.ok) { $("csvmsg").textContent = "data/fighters.csv: " + res.error; return; }
    init(res.fighters);
  }).catch(() => { $("csvmsg").textContent = "Could not load data/fighters.csv."; });
})();
