// Toner engine: real path geometry in, real path geometry out. Uses Paper.js (MIT) only for path parsing and boolean operations.
(function (root) {
'use strict';
const TAU = Math.PI * 2;
function hash(a, b) { let h = (a | 0) ^ Math.imul((b | 0) + 0x9e3779b9, 0x85ebca6b); h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d); h = Math.imul(h ^ (h >>> 12), 0x297a2d39); return (h ^ (h >>> 15)) >>> 0; }
function rng(seed) { let a = seed >>> 0; return function () { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const lat = (i, s) => hash(i, s) / 4294967296;
const sm = f => f * f * (3 - 2 * f);
function n2(x, y, s) { const ix = Math.floor(x), iy = Math.floor(y), u = sm(x - ix), v = sm(y - iy), a = hash(ix, s), b = hash(ix + 1, s);
  return (lat(iy, a) * (1 - u) + lat(iy, b) * u) * (1 - v) + (lat(iy + 1, a) * (1 - u) + lat(iy + 1, b) * u) * v; }
const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
const area = p => { let a = 0; for (let i = 0, n = p.length; i < n; i++) { const q = p[(i + 1) % n]; a += p[i][0] * q[1] - q[0] * p[i][1]; } return a / 2; };
function inside(pt, poly) { let c = false; const x = pt[0], y = pt[1]; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; }

// ---- parse a path "d" into closed polylines, grouped into letters (outer contour + its holes)
function contoursOf(d, tol) {
  const P = paper.Path.prototype; const cp = new paper.CompoundPath(d);
  const kids = cp.children ? cp.children.slice() : [cp]; const out = [];
  for (const k of kids) { const c = k.clone(); c.flatten(tol); const pts = c.segments.map(s => [s.point.x, s.point.y]); if (pts.length > 2) out.push(pts); c.remove(); }
  cp.remove(); return out;
}
function groupLetters(polys) {
  const info = polys.map((p, i) => ({ p, i, a: Math.abs(area(p)), depth: 0, par: -1 }));
  for (const c of info) { let best = null; for (const o of info) { if (o === c || o.a <= c.a) continue; if (inside(c.p[0], o.p)) { c.depth++; if (!best || o.a < best.a) best = o; } } c.parent = best; }
  const roots = info.filter(c => c.depth % 2 === 0), groups = new Map(roots.map(r => [r, [r]]));
  for (const c of info) if (c.depth % 2 === 1) { let o = c.parent; while (o && o.depth % 2 === 1) o = o.parent; if (o && groups.has(o)) groups.get(o).push(c); else groups.set(c, [c]); }
  // orientation: outer positive, holes negative
  return [...groups.values()].map(g => g.map((c, k) => { const isOuter = c.depth % 2 === 0; let p = c.p; if ((area(p) > 0) !== isOuter) p = p.slice().reverse(); return p; }));
}
function resample(p, step) {
  const out = []; for (let i = 0, n = p.length; i < n; i++) { const a = p[i], b = p[(i + 1) % n], L = Math.hypot(b[0] - a[0], b[1] - a[1]), k = Math.max(1, Math.ceil(L / step)); for (let j = 0; j < k; j++) out.push([a[0] + (b[0] - a[0]) * j / k, a[1] + (b[1] - a[1]) * j / k]); } return out;
}
function smooth(p, w) { const n = p.length; return p.map((q, i) => { const a = p[(i + n - 1) % n], b = p[(i + 1) % n]; return [q[0] * (1 - 2 * w) + (a[0] + b[0]) * w, q[1] * (1 - 2 * w) + (a[1] + b[1]) * w]; }); }
function normals(p) { const n = p.length; return p.map((q, i) => { const a = p[(i + n - 1) % n], b = p[(i + 1) % n]; let dx = b[0] - a[0], dy = b[1] - a[1]; const L = Math.hypot(dx, dy) || 1; return [dy / L, -dx / L, dx / L, dy / L]; }); } // nx,ny (out of ink), tx,ty

function blob(rand, cx, cy, rx, ry, ang, jag, m) {
  m = m || 9; const pts = [], ca = Math.cos(ang), sa = Math.sin(ang); const r = []; for (let i = 0; i < m; i++) r.push(1 + (rand() - .5) * 2 * jag);
  for (let i = 0; i < m; i++) { const t = TAU * i / m, x = Math.cos(t) * rx * r[i], y = Math.sin(t) * ry * r[i]; pts.push([cx + x * ca - y * sa, cy + x * sa + y * ca]); } return pts;
}
function toPaths(list) { return list.map(pts => new paper.Path({ segments: pts, closed: true })); }

const DEF = { distortion: 50, erosion: 50, accumulation: 50, fragmentation: 50, granules: 50, economy: 50 };

// ---- tone one letter (outer + holes). ctx: {U, seed, gx, gy, fseed}
function toneLetter(contours, P, ctx) {
  let bx0 = 1e9, by0 = 1e9, bx1 = -1e9, by1 = -1e9; for (const p of contours[0]) { bx0 = Math.min(bx0, p[0]); bx1 = Math.max(bx1, p[0]); by0 = Math.min(by0, p[1]); by1 = Math.max(by1, p[1]); } ctx.bx0 = bx0; ctx.by0 = by0; ctx.bx1 = bx1; ctx.by1 = by1;
  const U = ctx.U, rand = rng(ctx.seed), s1 = hash(ctx.seed, 11), s2 = hash(ctx.seed, 23), s3 = hash(ctx.seed, 37);
  const dk = P.distortion / 50, ek = P.erosion / 50, ak = P.accumulation / 50, fk = P.fragmentation / 50, gk = P.granules / 50;
  const step = 0.011 * U;
  const D = (x, y) => clamp(0.5 + 0.38 * (2 * n2((ctx.gx + x) / (3 * U), (ctx.gy + y) / (3 * U), ctx.fseed) - 1) + 0.32 * (2 * n2(x / (0.55 * U), y / (0.55 * U), s1) - 1), 0.03, 1);
  // 1. contour distortion (ink gain/loss plus two scales of edge roughness, strength itself varies along the edge)
  const polys = [];
  for (const c0 of contours) {
    let c = resample(c0, step); c = smooth(smooth(c, 0.25), 0.25); const nm = normals(c), n = c.length;
    let L = 0; for (let i = 0; i < n; i++) { const q = c[(i + 1) % n]; L += Math.hypot(q[0] - c[i][0], q[1] - c[i][1]); }
    const ph = rand() * 50, R = L / TAU, o = [];
    for (let i = 0; i < n; i++) {
      const th = TAU * i / n, cx = Math.cos(th), sy = Math.sin(th), x = c[i][0], y = c[i][1];
      const w1 = 2 * n2(R / (0.13 * U) * cx + ph, R / (0.13 * U) * sy, s2) - 1, w2 = 2 * n2(R / (0.03 * U) * cx + ph, R / (0.03 * U) * sy + 9, s3) - 1;
      const mod = 0.25 + 0.75 * n2(R / (0.5 * U) * cx + ph, R / (0.5 * U) * sy + 4, hash(s2, 5));
      const gain = (D(x, y) - 0.5) * 0.012 * U;
      const d = dk * (mod * (0.0085 * U * w1 + 0.0045 * U * w2) + gain);
      o.push([x + nm[i][0] * d, y + nm[i][1] * d]);
    }
    polys.push(o);
  }
  // sampling helpers over the distorted outline
  const pts = []; for (const p of polys) { const nm = normals(p), n = p.length; for (let i = 0; i < n; i++) { const k = 4; const a = p[(i + n - k) % n], b = p[(i + k) % n]; const cc = (nm[i][0] * (a[0] + b[0] - 2 * p[i][0]) + nm[i][1] * (a[1] + b[1] - 2 * p[i][1])) / (k * step * 0.5); pts.push({ x: p[i][0], y: p[i][1], nx: nm[i][0], ny: nm[i][1], tx: nm[i][2], ty: nm[i][3], conc: clamp(cc, 0, 1) }); } }
  const perim = pts.length * step / U;
  const pick = (count, wf) => { const r = []; let tries = 0; while (r.length < count && tries < count * 6) { tries++; const q = pts[(rand() * pts.length) | 0]; if (rand() < wf(q)) r.push(q); } return r; };
  const heavy = (a, b, e) => U * (a + b * Math.pow(rand(), e));
  const add = [], sub = [];
  // 2. toner erosion: scraped, edge-hugging bites
  for (const q of pick(Math.round(3.2 * ek * perim), q => Math.pow(D(q.x, q.y), 1.7) * 1.7)) { const r = heavy(0.004, 0.013, 2.8), asp = 1 + rand() * 2.2, ang = Math.atan2(q.ty, q.tx) + (rand() - .5) * .9, off = (rand() * 0.8 - .15) * r; sub.push(blob(rand, q.x - q.nx * off, q.y - q.ny * off, r * asp, r, ang, 0.35)); }
  // 3. toner accumulation: ink pooling, mostly in concave corners
  for (const q of pick(Math.round(2.6 * ak * perim), q => Math.pow(D(q.x, q.y), 1.2) * (0.45 + 1.4 * q.conc))) { const r = heavy(0.003, 0.011, 2.6) * (1 + 0.8 * q.conc), asp = 1 + rand() * 1.6, ang = Math.atan2(q.ty, q.tx) + (rand() - .5) * .6, off = (rand() * 0.7 - .2) * r; add.push(blob(rand, q.x + q.nx * off, q.y + q.ny * off, r * asp, r, ang, 0.3)); }
  // 4. fragmentation: thin cracks across a stroke, more likely where the stroke is thin
  const allSegs = []; for (const p of polys) for (let i = 0, n = p.length; i < n; i++) allSegs.push([p[i], p[(i + 1) % n]]);
  for (const q of pick(Math.round(1.0 * fk * perim), q => (1 - D(q.x, q.y)) * 0.8 + 0.2)) {
    const a = Math.atan2(-q.ny, -q.nx) + (rand() - .5) * 0.7, dx = Math.cos(a), dy = Math.sin(a); let t = Infinity;
    for (const [A, B] of allSegs) { const ex = B[0] - A[0], ey = B[1] - A[1], den = dx * ey - dy * ex; if (Math.abs(den) < 1e-9) continue; const wx = A[0] - q.x, wy = A[1] - q.y, tt = (wx * ey - wy * ex) / den, uu = (wx * dy - wy * dx) / den; if (tt > 0.002 * U && uu >= 0 && uu <= 1 && tt < t) t = tt; }
    if (!isFinite(t) || t > 0.2 * U) continue; if (rand() > clamp(0.13 * U / t, 0.15, 1)) continue;
    const w = U * (0.0025 + 0.005 * rand()), ext = 0.02 * U, px = -dy, py = dx, x0 = q.x - dx * ext, y0 = q.y - dy * ext, x1 = q.x + dx * (t + ext), y1 = q.y + dy * (t + ext), j = () => (rand() - .5) * w * 0.9;
    sub.push([[x0 + px * (w + j()), y0 + py * (w + j())], [(x0 + x1) / 2 + px * (w * .5 + j()), (y0 + y1) / 2 + py * (w * .5 + j())], [x1 + px * (w + j()), y1 + py * (w + j())], [x1 - px * (w + j()), y1 - py * (w + j())], [(x0 + x1) / 2 - px * (w * .5 + j()), (y0 + y1) / 2 - py * (w * .5 + j())], [x0 - px * (w + j()), y0 - py * (w + j())]]);
  }
  // 5. granules: loose specks around the letter and pinholes inside the ink
  for (const q of pick(Math.round(6 * gk * perim), q => Math.pow(D(q.x, q.y), 1.4))) { const r = heavy(0.0022, 0.009, 3.2), dist = U * 0.11 * Math.pow(rand(), 2.2) + r * 0.6, along = (rand() - .5) * 0.06 * U; add.push(blob(rand, q.x + q.nx * dist + q.tx * along, q.y + q.ny * dist + q.ty * along, r * (1 + rand() * .5), r, rand() * TAU, 0.3, 7)); }
  for (const q of pick(Math.round(3 * gk * perim), q => Math.pow(D(q.x, q.y), 1.2))) { const r = heavy(0.0018, 0.0055, 2.2), dist = U * 0.06 * rand(); sub.push(blob(rand, q.x - q.nx * dist, q.y - q.ny * dist, r, r * (.7 + rand() * .5), rand() * TAU, 0.3, 7)); }
  // boolean assembly
  let res = new paper.CompoundPath({ children: toPaths(polys), fillRule: 'nonzero' });
  if (add.length) { const A = new paper.CompoundPath({ children: toPaths(add), fillRule: 'nonzero' }); const r = res.unite(A, { insert: false }); res.remove(); A.remove(); res = r; }
  if (sub.length) { const S = new paper.CompoundPath({ children: toPaths(sub), fillRule: 'nonzero' }); const r = res.subtract(S, { insert: false }); res.remove(); S.remove(); res = r; }
  
  const bb = new paper.Rectangle(new paper.Point(ctx.bx0 - 0.2 * U, ctx.by0 - 0.2 * U), new paper.Point(ctx.bx1 + 0.2 * U, ctx.by1 + 0.2 * U));
  if (res.children) res.children.slice().forEach(k => { { const w = k.bounds.width, h = k.bounds.height, L = Math.max(w, h); if (!bb.contains(k.bounds) || (L > 0.05 * U && Math.abs(k.area) < 0.02 * L * L)) k.remove(); } });
  return res;
}
const fmt = (v, p) => { const s = v.toFixed(p); return s.indexOf('.') < 0 ? s : s.replace(/0+$/, '').replace(/\.$/, ''); };
function serialize(item, prec, econ, U) {
  const kids = item.children ? item.children : [item]; let d = '', nodes = 0;
  for (const k of kids) {
    if (k.segments.length < 3 || Math.abs(k.area) < 0.0000012 * U * U) continue;
    if (econ > 0) k.simplify(econ * U * 0.0015);
    const S = k.segments, n = S.length; if (n < 3) continue; nodes += n; const f = v => fmt(v, prec);
    d += 'M' + f(S[0].point.x) + ' ' + f(S[0].point.y);
    for (let i = 1; i <= n; i++) { const a = S[i - 1], b = S[i % n]; if (i === n && !k.closed) break;
      if (a.handleOut.isZero() && b.handleIn.isZero()) d += 'L' + f(b.point.x) + ' ' + f(b.point.y);
      else d += 'C' + f(a.point.x + a.handleOut.x) + ' ' + f(a.point.y + a.handleOut.y) + ' ' + f(b.point.x + b.handleIn.x) + ' ' + f(b.point.y + b.handleIn.y) + ' ' + f(b.point.x) + ' ' + f(b.point.y); }
    d += 'Z';
  }
  return { d, nodes };
}
// ---- tone one <path d>: returns {d, nodes}. opts: {U, seed, pathIndex, gx, gy, fseed}
function tooWide(item, g, U) {
  const kids = item.children ? item.children : [item]; const ref = []; for (const c of g) for (const q of resample(c, 0.02 * U)) ref.push(q); const lim = 0.05 * U * 0.05 * U * 1.0, far = 0.04 * U;
  for (const k of kids) { if (Math.abs(k.area) < 0.003 * U * U) continue; for (const sg of k.segments) { const x = sg.point.x, y = sg.point.y; let best = 1e18; for (const q of ref) { const d = (q[0] - x) * (q[0] - x) + (q[1] - y) * (q[1] - y); if (d < best) best = d; } if (best > far * far) return true; } }
  return false;
}
function hasSpike(item, U) {
  const kids = item.children ? item.children : [item];
  for (const k of kids) { const S = k.segments, n = S.length; for (let i = 0; i < n; i++) { const a = S[(i + n - 1) % n].point, b = S[i].point, c = S[(i + 1) % n].point; const ax = b.x - a.x, ay = b.y - a.y, cx = c.x - b.x, cy = c.y - b.y, la = Math.hypot(ax, ay), lc = Math.hypot(cx, cy);
    if (la > 0.03 * U && lc > 0.03 * U && -(ax * cx + ay * cy) / (la * lc) > 0.93) return true; } }
  return false;
}
function exportTitle(title, seed, P, U, G) {
  let x = 0, out = '', nodes = 0, i = 0;
  for (const ch of title) { if (ch === ' ') { x += G.space; continue; } const g = G.g[ch]; if (!g) { x += G.space; continue; }
    const r = tonePath(g.d, P, { U, seed, pathIndex: i++, gx: x, gy: 0, fseed: hash(seed, 7) }); nodes += r.nodes; out += `<path transform="translate(${x} 0)" d="${r.d}"/>`; x += g.a; }
  const pad = 60;
  return { svg: `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-pad} ${-G.asc - pad} ${Math.round(x) + 2 * pad} ${G.asc - G.desc + 2 * pad}"><g fill="#111">${out}</g></svg>`, nodes, letters: i };
}
function tonePath(d, P, o) {
  const polys = contoursOf(d, 0.0012 * o.U); const letters = groupLetters(polys); let out = '', nodes = 0;
  letters.forEach((g, li) => {
    let res, sd = hash(hash(o.seed, o.pathIndex), li);
    for (let tr = 0; tr < 4; tr++) { res = toneLetter(g, P, { U: o.U, seed: sd + tr * 7919, gx: o.gx || 0, gy: o.gy || 0, fseed: o.fseed || 1 }); if (!hasSpike(res, o.U) && !tooWide(res, g, o.U)) break; if (tr < 3) res.remove(); }
    const s = serialize(res, o.U >= 200 ? 1 : 2, P.economy / 50, o.U); res.remove(); out += s.d; nodes += s.nodes;
  });
  return { d: out, nodes };
}
function estimateU(ds) { const hs = []; for (const d of ds) for (const g of groupLetters(contoursOf(d, 2))) { let a = 1e9, b = -1e9; for (const p of g[0]) { if (p[1] < a) a = p[1]; if (p[1] > b) b = p[1]; } hs.push(b - a); } hs.sort((x, y) => x - y); return hs.length ? hs[Math.floor(hs.length * 0.7)] : 100; }
function pathBounds(d) { const p = new paper.CompoundPath(d); const b = p.bounds; p.remove(); return b; }
root.Toner = { DEF, exportTitle, estimateU, tonePath, pathBounds, hash, init() { if (!root.__ps) { root.__ps = true; paper.setup(new paper.Size(10, 10)); } } };
})(typeof window !== 'undefined' ? window : self);
