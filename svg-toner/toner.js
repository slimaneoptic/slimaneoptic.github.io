// Toner engine. Outlines in, outlines out.
// Each letter's outline becomes a distance field; copier wear is worked out on that field
// (edge spread, starved stroke centres, mottle, drum streaks, breaks) and traced back to closed curves.
// Paper.js (MIT) is used to read and flatten the incoming path data.
(function (root) {
'use strict';
const TAU = Math.PI * 2, imul = Math.imul;
function hash(a, b) { let h = (a | 0) ^ imul((b | 0) + 0x9e3779b9, 0x85ebca6b); h = imul(h ^ (h >>> 15), 0x2c1b3c6d); h = imul(h ^ (h >>> 12), 0x297a2d39); return (h ^ (h >>> 15)) >>> 0; }
function rng(seed) { let a = seed >>> 0; return function () { a = (a + 0x6D2B79F5) | 0; let t = imul(a ^ (a >>> 15), 1 | a); t = (t + imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function lat(ix, iy, s) { let h = imul(ix, 0x27d4eb2d) ^ imul(iy, 0x165667b1) ^ s; h = imul(h ^ (h >>> 15), 0x85ebca6b); h = imul(h ^ (h >>> 13), 0xc2b2ae35); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
// value noise, 0..1
function n2(x, y, s) { const ix = Math.floor(x), iy = Math.floor(y); let u = x - ix, v = y - iy; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
  const a = lat(ix, iy, s), b = lat(ix + 1, iy, s), c = lat(ix, iy + 1, s), d = lat(ix + 1, iy + 1, s); return (a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v; }
const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
const sstep = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
const area = p => { let a = 0; for (let i = 0, n = p.length; i < n; i++) { const q = p[(i + 1) % n]; a += p[i][0] * q[1] - q[0] * p[i][1]; } return a / 2; };
function inside(pt, poly) { let c = false; const x = pt[0], y = pt[1]; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; }

// ---- path "d" -> closed polylines, grouped into letters (outer contour + its holes)
function contoursOf(d, tol) {
  const cp = new paper.CompoundPath(d), kids = cp.children ? cp.children.slice() : [cp], out = [];
  for (const k of kids) { const c = k.clone(); c.flatten(tol); const pts = c.segments.map(s => [s.point.x, s.point.y]); if (pts.length > 2) out.push(pts); c.remove(); }
  cp.remove(); return out;
}
function groupLetters(polys) {
  const info = polys.map(p => ({ p, a: Math.abs(area(p)), depth: 0 }));
  for (const c of info) { let best = null; for (const o of info) { if (o === c || o.a <= c.a) continue; if (inside(c.p[0], o.p)) { c.depth++; if (!best || o.a < best.a) best = o; } } c.parent = best; }
  const groups = new Map(info.filter(c => c.depth % 2 === 0).map(r => [r, [r]]));
  for (const c of info) if (c.depth % 2 === 1) { let o = c.parent; while (o && o.depth % 2 === 1) o = o.parent; if (o && groups.has(o)) groups.get(o).push(c); else groups.set(c, [c]); }
  return [...groups.values()].map(g => g.map(c => c.p));
}

// ---- signed distance to the letter outline on a grid (positive = ink), exact inside the band
function distanceField(polys, x0, y0, nx, ny, h, band) {
  const D = new Float32Array(nx * ny).fill(band), reach = band;
  for (const p of polys) for (let i = 0, n = p.length; i < n; i++) {
    const a = p[i], b = p[(i + 1) % n], ex = b[0] - a[0], ey = b[1] - a[1], L2 = ex * ex + ey * ey; if (!L2) continue;
    const i0 = Math.max(0, Math.ceil((Math.min(a[0], b[0]) - reach - x0) / h)), i1 = Math.min(nx - 1, Math.floor((Math.max(a[0], b[0]) + reach - x0) / h));
    const j0 = Math.max(0, Math.ceil((Math.min(a[1], b[1]) - reach - y0) / h)), j1 = Math.min(ny - 1, Math.floor((Math.max(a[1], b[1]) + reach - y0) / h));
    for (let j = j0; j <= j1; j++) { const py = y0 + j * h - a[1]; let k = j * nx + i0; for (let i2 = i0; i2 <= i1; i2++, k++) { const px = x0 + i2 * h - a[0]; let t = (px * ex + py * ey) / L2; t = t < 0 ? 0 : t > 1 ? 1 : t; const qx = px - t * ex, qy = py - t * ey, d2 = qx * qx + qy * qy; if (d2 < D[k] * D[k]) D[k] = Math.sqrt(d2); } }
  }
  const xs = []; for (let j = 0; j < ny; j++) { const y = y0 + j * h; xs.length = 0;
    for (const p of polys) for (let i = 0, n = p.length; i < n; i++) { const a = p[i], b = p[(i + 1) % n]; if ((a[1] > y) !== (b[1] > y)) xs.push((b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]); }
    xs.sort((a, b) => a - b); let c = 0, k = j * nx; for (let i = 0; i < nx; i++, k++) { const x = x0 + i * h; while (c < xs.length && xs[c] <= x) c++; if (!(c & 1)) D[k] = -D[k]; } }
  return D;
}
function boxBlur(A, nx, ny, r, passes) { let B = new Float32Array(A.length); const w = 2 * r + 1;
  for (let p = 0; p < passes; p++) {
    for (let j = 0; j < ny; j++) { const o = j * nx; let s = 0; for (let i = -r; i <= r; i++) s += A[o + clamp(i, 0, nx - 1)]; for (let i = 0; i < nx; i++) { B[o + i] = s / w; s += A[o + Math.min(nx - 1, i + r + 1)] - A[o + Math.max(0, i - r)]; } }
    for (let i = 0; i < nx; i++) { let s = 0; for (let j = -r; j <= r; j++) s += B[clamp(j, 0, ny - 1) * nx + i]; for (let j = 0; j < ny; j++) { A[j * nx + i] = s / w; s += B[Math.min(ny - 1, j + r + 1) * nx + i] - B[Math.max(0, j - r) * nx + i]; } }
  } return A; }

// ---- closed zero contours of a grid field (marching squares, ink always on the same side)
function trace(F, nx, ny) {
  const N = nx * ny, next = new Int32Array(2 * N).fill(-1), starts = [];
  // edge ids: horizontal (i,j)-(i+1,j) = k, vertical (i,j)-(i,j+1) = N + k
  const add = (a, b) => { next[a] = b; starts.push(a); };
  for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) { const k = j * nx + i, a = F[k] > 0, b = F[k + 1] > 0, c = F[k + nx + 1] > 0, d = F[k + nx] > 0, m = (a ? 1 : 0) | (b ? 2 : 0) | (c ? 4 : 0) | (d ? 8 : 0);
    if (m === 0 || m === 15) continue; const T = k, R = N + k + 1, B = k + nx, L = N + k;
    switch (m) { case 1: add(T, L); break; case 2: add(R, T); break; case 3: add(R, L); break; case 4: add(B, R); break; case 6: add(B, T); break; case 7: add(B, L); break; case 8: add(L, B); break; case 9: add(T, B); break; case 11: add(R, B); break; case 12: add(L, R); break; case 13: add(T, R); break; case 14: add(L, T); break;
      case 5: if (F[k] + F[k + 1] + F[k + nx] + F[k + nx + 1] > 0) { add(T, R); add(B, L); } else { add(T, L); add(B, R); } break;
      case 10: if (F[k] + F[k + 1] + F[k + nx] + F[k + nx + 1] > 0) { add(L, T); add(R, B); } else { add(R, T); add(L, B); } break; } }
  const pt = e => { if (e < N) { const i = e % nx, j = (e / nx) | 0, a = F[e], b = F[e + 1]; return [i + a / (a - b), j]; } e -= N; const i = e % nx, j = (e / nx) | 0, a = F[e], b = F[e + nx]; return [i, j + a / (a - b)]; };
  const loops = []; for (const s of starts) { if (next[s] < 0) continue; const loop = []; let e = s; while (next[e] >= 0) { loop.push(pt(e)); const q = next[e]; next[e] = -1; e = q; } if (loop.length > 2) loops.push(loop); } return loops;
}
function simplify(p, eps) { // Douglas-Peucker on a closed loop
  const n = p.length; if (n < 6) return p; let far = 0, fd = -1; for (let i = 1; i < n; i++) { const d = (p[i][0] - p[0][0]) ** 2 + (p[i][1] - p[0][1]) ** 2; if (d > fd) { fd = d; far = i; } }
  const keep = new Uint8Array(n + 1); keep[0] = keep[far] = keep[n] = 1; const st = [[0, far], [far, n]], e2 = eps * eps;
  while (st.length) { const [a, b] = st.pop(), A = p[a], B = p[b % n], dx = B[0] - A[0], dy = B[1] - A[1], L = dx * dx + dy * dy || 1e-9; let md = -1, mi = -1;
    for (let i = a + 1; i < b; i++) { const q = p[i], t = clamp(((q[0] - A[0]) * dx + (q[1] - A[1]) * dy) / L, 0, 1), ex = q[0] - A[0] - t * dx, ey = q[1] - A[1] - t * dy, d = ex * ex + ey * ey; if (d > md) { md = d; mi = i; } }
    if (md > e2) { keep[mi] = 1; st.push([a, mi], [mi, b]); } }
  const out = []; for (let i = 0; i < n; i++) if (keep[i]) out.push(p[i]); return out;
}
// closed polyline -> compact path data, corners rounded with quadratic curves (fused toner has no sharp points)
function serialize(loops, dec, rmax) {
  const f = 10 ** dec, q = v => Math.round(v * f), num = v => { let s = (v / f).toFixed(dec); if (s.indexOf('.') >= 0) s = s.replace(/\.?0+$/, ''); return s.replace(/^(-?)0\./, '$1.') || '0'; };
  const join = a => { let s = ''; for (const v of a) { const t = num(v); s += (s && t[0] !== '-') ? ' ' + t : t; } return s; };
  let d = '', nodes = 0;
  for (const p of loops) { const n = p.length; if (n < 3) continue; let cx = 0, cy = 0, last = '', body = '', c0 = 0;
    const cut = (a, b) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]); return L / 2 <= rmax ? .5 : rmax / L; };
    const at = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    const s = at(p[0], p[1], cut(p[0], p[1])); cx = q(s[0]); cy = q(s[1]); body = 'M' + join([cx, cy]);
    for (let i = 1; i <= n; i++) { const a = p[i - 1], v = p[i % n], b = p[(i + 1) % n], t1 = cut(a, v), t2 = cut(v, b), e = at(v, b, t2);
      if (t1 < .5) { const l = at(v, a, t1), X = q(l[0]), Y = q(l[1]); if (X !== cx || Y !== cy) { body += (last === 'l' ? (X - cx < 0 ? '' : ' ') : 'l') + join([X - cx, Y - cy]); last = 'l'; cx = X; cy = Y; nodes++; } }
      const X = q(e[0]), Y = q(e[1]), vx = q(v[0]), vy = q(v[1]); if (X === cx && Y === cy) continue;
      const t = join([vx - cx, vy - cy, X - cx, Y - cy]); body += (last === 'q' ? (t[0] === '-' ? '' : ' ') : 'q') + t; last = 'q'; cx = X; cy = Y; nodes++; }
    d += body + 'z'; }
  return { d, nodes };
}

const DEF = { distortion: 50, erosion: 50, accumulation: 50, fragmentation: 50, granules: 50, economy: 50 };

// ---- tone one letter (outer + holes). ctx: {U, seed, gx, gy, fseed}
function toneLetter(polys, P, ctx) {
  const U = ctx.U, rand = rng(ctx.seed), S = i => hash(ctx.seed, i), FS = i => hash(ctx.fseed, i);
  const dk = P.distortion / 50, ek = P.erosion / 50, ak = P.accumulation / 50, fk = P.fragmentation / 50, gk = P.granules / 50, eco = P.economy / 50;
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const p of polys) for (const q of p) { if (q[0] < x0) x0 = q[0]; if (q[0] > x1) x1 = q[0]; if (q[1] < y0) y0 = q[1]; if (q[1] > y1) y1 = q[1]; }
  const big = Math.max(x1 - x0, y1 - y0), h = Math.max(U / 250, big / 560), mg = 0.07 * U; x0 -= mg; y0 -= mg; x1 += mg; y1 += mg;
  const nx = Math.ceil((x1 - x0) / h) + 1, ny = Math.ceil((y1 - y0) / h) + 1, band = 0.16 * U, N = nx * ny;
  const D = distanceField(polys, x0, y0, nx, ny, h, band);
  // toner spread: a small blur rounds corners and fills tight joins
  const C = new Float32Array(N); for (let k = 0; k < N; k++) C[k] = clamp(.5 + D[k] / h, 0, 1);
  const r = Math.max(1, Math.round((0.006 + 0.007 * ak) * U / h)), sg = h * Math.sqrt(((2 * r + 1) ** 2 - 1) / 6); boxBlur(C, nx, ny, r, 2);
  const F = new Float32Array(N), sE = S(1), sF = S(2), sG = S(3), sM = S(4), sN = S(5), sO = S(6), sW = S(7), sR = S(8), sX = S(9), sY = S(10), tW = FS(1), tS = FS(2), tT = FS(3), tG = FS(4);
  const mood = rand(), lw = 0.75 + 0.5 * mood; // each copy of a letter gets its own general state
  for (let j = 0; j < ny; j++) { const y = y0 + j * h, gy = (ctx.gy + y) / U;
    for (let i = 0; i < nx; i++) { const k = j * nx + i, d = D[k]; if (d < -0.045 * U) { F[k] = -0.02 * U; continue; }
      const x = x0 + i * h, gx = (ctx.gx + x) / U, lx = x / U, ly = y / U;
      const lim = 1.2 * sg, e0 = (C[k] - .5) * sg * 2.5 + (d - clamp(d, -lim, lim));
      // how tired the copier is here: drifts along the whole line, differs inside the letter, plus drum streaks
      const drift = n2(gx / 1.7, gy / 1.3, tW), local = n2(lx / 0.42, ly / 0.42, sW), fine = n2(gx / 2.6, gy / 0.035, tS), st = sstep(.62, .95, fine) * sstep(.35, .75, n2(gx / 1.1, gy / 0.5, tT));
      const wear = clamp((0.55 * drift + 0.55 * local - 0.05) * lw + 0.35 * st, 0, 1.3);
      // edge: slow swell, then particle-size roughness
      const g1 = n2(lx / 0.19, ly / 0.19, sE) - .5, g2 = n2(lx / 0.031, ly / 0.031, sF) - .5, g3 = n2(lx / 0.0105, ly / 0.0105, sG) - .5, rough = 0.25 + 1.5 * wear * wear + 0.5 * st;
      const swell = n2(gx / 0.6, gy / 0.5, tG);
      let e = e0 + U * (dk * (0.011 * g1 + (0.0125 * g2 + 0.0135 * g3) * rough) + ak * 0.0125 * (swell - .42) - ek * 0.005 * wear);
      if (e > -0.004 * U) {
        // mottle: three grain sizes of missing toner
        const m = 0.36 * n2(lx / 0.058, ly / 0.058, sM) + 0.32 * n2(lx / 0.021, ly / 0.021, sN) + 0.32 * n2(lx / 0.0095, ly / 0.0095, sO);
        // solid centres starve first, edges hold their toner
        const core = sstep(0.008, 0.05, d / U);
        let tau = 0.955 - ek * (0.055 * core + wear * (0.14 + 0.19 * core)) - 0.12 * ek * st * core;
        // breaks: wandering weak bands where the toner falls apart into grains
        if (fk > 0) { const wx = lx + 0.10 * (n2(lx / 0.11, ly / 0.11, sX) - .5), wy = ly + 0.10 * (n2(lx / 0.11, ly / 0.11, sY) - .5), rg = Math.abs(n2(wx / 0.40, wy / 0.40, sR) - .5) * 2, on = sstep(.42, .74, n2(lx / 0.33 + 7, ly / 0.33, sR ^ 0x5bd1e995) * .7 + .3 * wear);
          tau -= fk * on * 0.46 * (1 - sstep(0.02, 0.075 + 0.07 * fk * wear, rg)); }
        const hole = (tau - m) * 0.06 * U; if (hole < e) e = hole; }
      F[k] = e; } }
  for (let i = 0; i < nx; i++) { F[i] = -1; F[(ny - 1) * nx + i] = -1; } for (let j = 0; j < ny; j++) { F[j * nx] = -1; F[j * nx + nx - 1] = -1; }
  // trace, drop dust too small to print, simplify
  const eps = (0.0007 + 0.0008 * eco) * U, minA = (0.000012 + 0.000028 * eco) * U * U, loops = [];
  for (const l of trace(F, nx, ny)) { const p = l.map(q => [x0 + q[0] * h, y0 + q[1] * h]); if (Math.abs(area(p)) < minA) continue; const s = simplify(p, eps); if (s.length > 2) loops.push(s); }
  // loose grains around the letter and pinholes inside it, sizes follow a power law (many tiny, few large)
  const fieldAt = (x, y) => { const i = Math.round((x - x0) / h), j = Math.round((y - y0) / h); return i < 0 || j < 0 || i >= nx || j >= ny ? -1e9 : F[j * nx + i]; };
  const ring = polys[0], per = ring.reduce((a, p, i) => { const q = ring[(i + 1) % ring.length]; return a + Math.hypot(q[0] - p[0], q[1] - p[1]); }, 0), placed = [];
  const clear = (x, y, rr, sign) => { for (let a = 0; a < 8; a++) if (sign * fieldAt(x + Math.cos(a * TAU / 8) * rr, y + Math.sin(a * TAU / 8) * rr) <= 0) return false; for (const q of placed) if (Math.hypot(q[0] - x, q[1] - y) < q[2] + rr) return false; return sign * fieldAt(x, y) > 0; };
  const grain = (x, y, rr, sign) => { if (!clear(x, y, rr * 1.7, sign)) return; placed.push([x, y, rr * 1.3]); const m = rr > 0.007 * U ? 8 : 5, a0 = rand() * TAU, el = 1 + rand() * .7, an = rand() * TAU, ca = Math.cos(an), sa = Math.sin(an), pts = [];
    for (let i = 0; i < m; i++) { const t = a0 + TAU * i / m, q = rr * (0.7 + 0.6 * rand()), X = Math.cos(t) * q * el, Y = Math.sin(t) * q / el; pts.push([x + X * ca - Y * sa, y + X * sa + Y * ca]); }
    if ((area(pts) > 0) !== (sign > 0 ? INK : !INK)) pts.reverse(); loops.push(pts); };
  const big0 = loops.reduce((b, l) => Math.abs(area(l)) > Math.abs(area(b)) ? l : b, loops[0] || [[0, 0], [1, 0], [0, 1]]), INKS = area(big0) > 0, INK = INKS;
  const size = (lo, hi) => Math.min(hi, lo * Math.pow(1 - rand() * .985, -0.62)) * U, nOut = Math.round(gk * (per / U) * 4.2 * (0.35 + 1.3 * rand())), nIn = Math.round(gk * (per / U) * 1.6 * rand());
  for (let i = 0; i < nOut; i++) { const a = Math.floor(rand() * polys.length), p = polys[a], t = Math.floor(rand() * p.length), u = p[t], v = p[(t + 1) % p.length], w = rand(), an = rand() * TAU, ds = -Math.log(1 - rand() * .97) * 0.026 * U + 0.006 * U; grain(u[0] + (v[0] - u[0]) * w + Math.cos(an) * ds, u[1] + (v[1] - u[1]) * w + Math.sin(an) * ds, size(0.0021, 0.0115), -1); }
  for (let i = 0; i < nIn; i++) grain(x0 + rand() * (x1 - x0), y0 + rand() * (y1 - y0), size(0.0021, 0.008), 1);
  return loops;
}
function tonePath(d, P, o) {
  const letters = groupLetters(contoursOf(d, 0.0012 * o.U)); let loops = [];
  letters.forEach((g, li) => { loops = loops.concat(toneLetter(g, P, { U: o.U, seed: hash(hash(o.seed, o.pathIndex), li), gx: o.gx || 0, gy: o.gy || 0, fseed: o.fseed || 1 })); });
  return serialize(loops, o.U >= 2000 ? 0 : o.U >= 200 ? 1 : o.U >= 20 ? 2 : 3, 0.045 * o.U);
}
function exportTitle(title, seed, P, U, G) {
  let x = 0, out = '', nodes = 0, i = 0;
  for (const ch of title) { if (ch === ' ') { x += G.space; continue; } const g = G.g[ch]; if (!g) { x += G.space; continue; }
    const r = tonePath(g.d, P, { U, seed, pathIndex: i++, gx: x, gy: 0, fseed: hash(seed, 7) }); nodes += r.nodes; out += `<path transform="translate(${x} 0)" d="${r.d}"/>`; x += g.a; }
  const pad = 60;
  return { svg: `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-pad} ${-G.asc - pad} ${Math.round(x) + 2 * pad} ${G.asc - G.desc + 2 * pad}"><g fill="#111">${out}</g></svg>`, nodes, letters: i };
}
// one batch job: a sample title, or the paths of a visitor's own file. Runs in a worker, or on the page if workers fail.
function runJob(j, m, G) { const t0 = performance.now();
  if (j.ds) { let nodes = 0; const out = j.ds.map((d, k) => { const t = tonePath(d, m.P, { U: j.U, seed: j.seed, pathIndex: k, gx: j.org[k][0], gy: j.org[k][1], fseed: hash(j.seed, 7) }); nodes += t.nodes; return t.d; }); return { i: j.i, nodes, letters: j.ds.length, ms: performance.now() - t0, out }; }
  const o = exportTitle(j.title, j.seed, m.P, m.U, G); return { i: j.i, size: new TextEncoder().encode(o.svg).length, nodes: o.nodes, letters: o.letters, ms: performance.now() - t0, svg: m.keep ? o.svg : null }; }
function estimateU(ds) { const hs = []; for (const d of ds) for (const g of groupLetters(contoursOf(d, 2))) { let a = 1e9, b = -1e9; for (const p of g[0]) { if (p[1] < a) a = p[1]; if (p[1] > b) b = p[1]; } hs.push(b - a); } hs.sort((x, y) => x - y); return hs.length ? hs[Math.floor(hs.length * 0.7)] : 100; }
root.Toner = { DEF, runJob, exportTitle, estimateU, tonePath, hash, init() { if (!root.__ps) { root.__ps = true; paper.setup(new paper.Size(10, 10)); } } };
})(typeof window !== 'undefined' ? window : self);
