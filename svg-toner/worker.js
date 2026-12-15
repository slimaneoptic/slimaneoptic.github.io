self.window = self;
self.HTMLCanvasElement = OffscreenCanvas; self.HTMLElement = self.Element = function () {};
const cv = () => { const c = new OffscreenCanvas(1, 1); c.style = {}; c.ownerDocument = self.document; c.nodeType = 1; c.getBoundingClientRect = () => ({ left: 0, top: 0, width: 10, height: 10 }); c.getAttribute = () => null; c.hasAttribute = () => false; c.setAttribute = () => {}; c.addEventListener = c.addEventListener || (() => {}); return c; };
const el = () => ({ style: {}, getContext: () => new Proxy({}, { get: (t, k) => (k in t ? t[k] : () => ({})), set: (t, k, v) => (t[k] = v, true) }), addEventListener() {}, appendChild() {}, setAttribute() {}, getAttribute: () => null, childNodes: [], getBoundingClientRect: () => ({ left: 0, top: 0, width: 0, height: 0 }) });
self.document = { createElement: t => (t === 'canvas' ? cv() : el()), createElementNS: el, documentElement: el(), body: el(), addEventListener() {}, getElementById: () => null, readyState: 'complete' };
self.navigator = self.navigator || {};
importScripts('paper-core.min.js', 'glyphs.js?v=3', 'toner.js?v=3');
Toner.init();
onmessage = e => postMessage({ r: e.data.jobs.map(j => Toner.runJob(j, e.data, self.GLYPHS)) });
