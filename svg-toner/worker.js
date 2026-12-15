self.window = self;
self.HTMLCanvasElement = OffscreenCanvas; self.HTMLElement = self.Element = function () {};
const cv = () => { const c = new OffscreenCanvas(1, 1); c.style = {}; c.ownerDocument = self.document; c.nodeType = 1; c.getBoundingClientRect = () => ({ left: 0, top: 0, width: 10, height: 10 }); c.getAttribute = () => null; c.hasAttribute = () => false; c.setAttribute = () => {}; c.addEventListener = c.addEventListener || (() => {}); return c; };
const el = () => ({ style: {}, getContext: () => new Proxy({}, { get: (t, k) => (k in t ? t[k] : () => ({})), set: (t, k, v) => (t[k] = v, true) }), addEventListener() {}, appendChild() {}, setAttribute() {}, getAttribute: () => null, childNodes: [], getBoundingClientRect: () => ({ left: 0, top: 0, width: 0, height: 0 }) });
self.document = { createElement: t => (t === 'canvas' ? cv() : el()), createElementNS: el, documentElement: el(), body: el(), addEventListener() {}, getElementById: () => null, readyState: 'complete' };
self.navigator = self.navigator || {};
importScripts('paper-core.min.js', 'glyphs.js?v=2', 'toner.js?v=2');
Toner.init();
onmessage = e => { const m = e.data, r = [];
  for (const j of m.jobs) { const t0 = performance.now();
    if (j.ds) { let nodes = 0, size = 0; const out = j.ds.map((d, k) => { const t = Toner.tonePath(d, m.P, { U: j.U, seed: j.seed, pathIndex: k, gx: j.org[k][0], gy: j.org[k][1], fseed: Toner.hash(j.seed, 7) }); nodes += t.nodes; return t.d; }); r.push({ i: j.i, nodes, letters: j.ds.length, ms: performance.now() - t0, out }); }
    else { const o = Toner.exportTitle(j.title, j.seed, m.P, m.U, self.GLYPHS); r.push({ i: j.i, size: new TextEncoder().encode(o.svg).length, nodes: o.nodes, letters: o.letters, ms: performance.now() - t0, svg: m.keep ? o.svg : null }); } }
  postMessage({ r }); };
