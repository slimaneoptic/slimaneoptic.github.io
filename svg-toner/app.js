(function () {
'use strict';
const $ = id => document.getElementById(id);
Toner.init();
const G = window.GLYPHS;
const TITLES = ["Pride and Prejudice", "Moby-Dick; or, The Whale", "The Adventures of Sherlock Holmes", "Frankenstein; or, The Modern Prometheus", "Alice’s Adventures in Wonderland", "The Picture of Dorian Gray",
 "Great Expectations", "Dracula", "Wuthering Heights", "The Count of Monte Cristo", "Jane Eyre", "A Tale of Two Cities", "Little Women", "The Brothers Karamazov", "Crime and Punishment", "War and Peace",
 "Anna Karenina", "Les Misérables", "Treasure Island", "The Time Machine", "The War of the Worlds", "Twenty Thousand Leagues Under the Sea", "The Scarlet Letter", "Heart of Darkness", "Middlemarch",
 "The Importance of Being Earnest", "Walden", "Leaves of Grass", "The Odyssey", "The Metamorphosis", "A Study in Scarlet", "The Hound of the Baskervilles", "Gulliver’s Travels", "Don Quixote",
 "The Call of the Wild", "Persuasion", "Emma", "Sense and Sensibility", "The Jungle Book", "The Secret Garden"];
const NAMES = [['distortion', 'Contour distortion'], ['erosion', 'Toner erosion'], ['accumulation', 'Toner accumulation'], ['fragmentation', 'Fragmentation'], ['granules', 'Granules'], ['economy', 'Path economy']];
const SETS = { light: { distortion: 35, erosion: 24, accumulation: 60, fragmentation: 8, granules: 40, economy: 50 }, worn: Object.assign({}, Toner.DEF), heavy: { distortion: 70, erosion: 82, accumulation: 35, fragmentation: 92, granules: 80, economy: 50 } };
const P = Object.assign({}, Toner.DEF);
const track = l => { try { if (window.scTrack) window.scTrack(l); } catch (e) { /* counting never breaks the page */ } };
const st = { doc: null, seed: 1, ms: 0, sampleU: 0 };

// ---- typesetting a title from the outlined font data (no kerning: plain advances)
function typeset(title) {
  let x = 0, parts = [];
  for (const ch of title) { if (ch === ' ') { x += G.space; continue; } const g = G.g[ch]; if (!g) { x += G.space; continue; } parts.push(`<path transform="translate(${x} 0)" d="${g.d}"/>`); x += g.a; }
  const pad = 60, h = G.asc + G.desc * -1;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-pad} ${-G.asc - pad} ${Math.round(x) + 2 * pad} ${h + 2 * pad}"><g fill="#111">${parts.join('')}</g></svg>`;
}
function parseDoc(text) {
  const d = new DOMParser().parseFromString(text, 'image/svg+xml'); const root = d.documentElement;
  if (d.querySelector('parsererror') || root.localName !== 'svg') throw new Error('This is not a readable SVG file.');
  root.querySelectorAll('script,foreignObject').forEach(n => n.remove());
  root.querySelectorAll('*').forEach(n => [...n.attributes].forEach(a => { if (/^on/i.test(a.name)) n.removeAttribute(a.name); }));
  const paths = [...root.querySelectorAll('path[d]')].filter(p => !p.closest('defs,clipPath,mask,symbol'));
  if (!paths.length) throw new Error('No path outlines found in this SVG. Convert the text to outlines first.');
  const other = root.querySelectorAll('rect,circle,ellipse,polygon,polyline,text,image,use,filter,clipPath,mask').length;
  let vb = (root.getAttribute('viewBox') || '').trim().split(/[\s,]+/).map(Number);
  if (vb.length !== 4 || vb.some(isNaN)) { const w = parseFloat(root.getAttribute('width')), h = parseFloat(root.getAttribute('height')); vb = (w > 0 && h > 0) ? [0, 0, w, h] : null; root.setAttribute('viewBox', vb ? vb.join(' ') : '0 0 1000 1000'); if (!vb) vb = [0, 0, 1000, 1000]; }
  if (!root.getAttribute('xmlns')) root.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  return { root, paths, ds: paths.map(p => p.getAttribute('d')), vb, other, U: Toner.estimateU(paths.map(p => p.getAttribute('d'))) };
}
function origin(el) { const t = el.getAttribute('transform') || ''; let m = /translate\(\s*([-\d.e]+)[\s,]+([-\d.e]+)?/.exec(t); if (m) return [parseFloat(m[1]), parseFloat(m[2] || 0)]; m = /matrix\(([^)]+)\)/.exec(t); if (m) { const v = m[1].split(/[\s,]+/).map(Number); return [v[4] || 0, v[5] || 0]; } return [0, 0]; }
function toneDoc(doc, seed, P) {
  const clone = doc.root.cloneNode(true), paths = [...clone.querySelectorAll('path[d]')].filter(p => !p.closest('defs,clipPath,mask,symbol')); let nodes = 0;
  paths.forEach((p, i) => { const o = origin(p); const r = Toner.tonePath(doc.ds[i], P, { U: doc.U, seed, pathIndex: i, gx: o[0], gy: o[1], fseed: Toner.hash(seed, 7) }); p.setAttribute('d', r.d); nodes += r.nodes; });
  return { clone, nodes };
}
const ser = el => new XMLSerializer().serializeToString(el);
function withViewBox(svgStr, v) { return svgStr.replace(/viewBox="[^"]*"/, `viewBox="${v.join(' ')}"`).replace(/<svg /, '<svg width="100%" '); }

let toned = null, tonedStr = '', gridTimer = 0;
function update() {
  const t0 = performance.now();
  try { toned = toneDoc(st.doc, st.seed, P); } catch (e) { $('msg').innerHTML = '<span class="err">' + e.message + '</span>'; console.error(e); return; }
  st.ms = performance.now() - t0;
  const comment = `<!-- toner seed=${st.seed} ${NAMES.map(n => n[0] + '=' + P[n[0]]).join(' ')} -->`;
  tonedStr = '<?xml version="1.0" encoding="UTF-8"?>\n' + comment + '\n' + ser(toned.clone);
  $('base').innerHTML = withViewBox(ser(st.doc.root), st.doc.vb);
  $('topwrap').innerHTML = withViewBox(ser(toned.clone), st.doc.vb);
  const kb = new Blob([tonedStr]).size / 1024;
  $('msg').textContent = `${st.doc.ds.length} ${st.doc.ds.length === 1 ? 'path' : 'paths'}, drawn in ${st.ms.toFixed(0)} ms. ${toned.nodes.toLocaleString('en')} curve segments, ${kb.toFixed(0)} KB. Seed ${st.seed}.` + (st.doc.other ? ` ${st.doc.other} non-path shapes in the file were left as they are.` : '');
  clearTimeout(gridTimer); gridTimer = setTimeout(renderGrid, gridTimer ? 140 : 0);
}
function renderGrid() {
  const ch = ($('letter').value || 'e')[0], g = G.g[ch]; if (!g || !g.d) { $('varied').textContent = 'That letter is not in the sample type.'; return; }
  const b = new paper.CompoundPath(g.d).bounds, pad = 46, vb = `${b.x - pad} ${b.y - pad} ${b.width + 2 * pad} ${b.height + 2 * pad}`; let h = '';
  for (let i = 0; i < 12; i++) h += `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}"><path fill="#111" d="${Toner.tonePath(g.d, P, { U: st.sampleU, seed: st.seed, pathIndex: 100 + i, gx: i * 900, gy: 0, fseed: Toner.hash(st.seed, 7) }).d}"/></svg>`;
  $('varied').innerHTML = h;
}
let pending = 0; const schedule = () => { if (!pending) pending = requestAnimationFrame(() => { pending = 0; update(); }); };

function loadText(text, label) { try { st.doc = parseDoc(text); $('msg').textContent = ''; update(); } catch (e) { $('msg').innerHTML = '<span class="err">' + e.message + '</span>'; } }
function loadSample(i) { loadText(typeset(TITLES[i])); }

// ---- UI
const sel = $('sample'); [7, 0, 2, 4, 5, 3].forEach(i => sel.add(new Option(TITLES[i], i)));
sel.onchange = () => { loadSample(+sel.value); sweep(); };
const markSet = () => document.querySelectorAll('[data-set]').forEach(b => b.setAttribute('aria-pressed', NAMES.every(([k]) => SETS[b.dataset.set][k] === P[k])));
$('sliders').innerHTML = NAMES.map(([k, n]) => `<label>${n} <b id="v_${k}">${P[k]}</b><input type="range" min="0" max="100" value="${P[k]}" id="s_${k}"></label>`).join('');
NAMES.forEach(([k, n]) => { $('s_' + k).oninput = e => { P[k] = +e.target.value; $('v_' + k).textContent = P[k]; markSet(); schedule(); }; $('s_' + k).onchange = () => track('slider ' + n.toLowerCase()); });
document.querySelectorAll('[data-set]').forEach(b => b.onclick = () => { Object.assign(P, SETS[b.dataset.set]); NAMES.forEach(([k]) => { $('s_' + k).value = P[k]; $('v_' + k).textContent = P[k]; }); markSet(); update(); sweep(); }); markSet();
$('dice').onclick = () => { st.seed = 1 + Math.floor(Math.random() * 999998); update(); sweep(); };
$('letter').oninput = () => { if ($('letter').value) { renderGrid(); track('letter changed'); } };
// compare: drag on the sheet or use the slider. Each side hides the other, so gaps in the worn type show paper.
let sweepId = 0;
function setWipe(v) { v = Math.max(0, Math.min(100, v)); $('wipe').value = v; $('topwrap').style.clipPath = `inset(0 0 0 ${v}%)`; $('base').style.clipPath = `inset(0 ${100 - v}% 0 0)`; $('divider').style.left = v + '%'; }
function sweep() { cancelAnimationFrame(sweepId); const end = 14; if (matchMedia('(prefers-reduced-motion: reduce)').matches) return setWipe(end); const t0 = performance.now(), T = 1500;
  const step = t => { const k = Math.max(0, Math.min(1, (t - t0) / T)); setWipe(100 - (100 - end) * (k < .5 ? 2 * k * k : 1 - 2 * (1 - k) * (1 - k))); if (k < 1) sweepId = requestAnimationFrame(step); }; setWipe(100); sweepId = requestAnimationFrame(step); }
$('wipe').oninput = e => { cancelAnimationFrame(sweepId); setWipe(+e.target.value); }; $('wipe').onchange = () => track('compare clean and worn');
{ const sh = $('sheet'); let on = false; const mv = e => { const b = sh.getBoundingClientRect(); setWipe((e.clientX - b.left) / b.width * 100); };
  sh.addEventListener('pointerdown', e => { on = true; cancelAnimationFrame(sweepId); try { sh.setPointerCapture(e.pointerId); } catch (_) { } mv(e); }); sh.addEventListener('pointermove', e => { if (on) mv(e); });
  ['pointerup', 'pointercancel'].forEach(n => sh.addEventListener(n, () => { if (on) { on = false; track('compare clean and worn'); } })); }
$('pick').onclick = () => $('file').click();
$('file').onchange = e => { const f = e.target.files[0]; if (f) own(f); e.target.value = ''; };
function own(f) { f.text().then(t => { loadText(t); sweep(); track($('msg').querySelector('.err') ? 'own SVG not readable' : 'own SVG loaded'); }); }
let depth = 0; addEventListener('dragenter', () => { depth++; document.body.classList.add('over'); }); addEventListener('dragleave', () => { if (--depth <= 0) { depth = 0; document.body.classList.remove('over'); } });
addEventListener('dragover', e => e.preventDefault()); addEventListener('drop', e => { e.preventDefault(); depth = 0; document.body.classList.remove('over'); const f = e.dataTransfer.files; if (f.length > 1) runOwn([...f]); else if (f[0]) own(f[0]); });
$('dl').onclick = () => { if (!tonedStr) return; const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([tonedStr], { type: 'image/svg+xml' })); a.download = `toner-seed${st.seed}.svg`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); };

// ---- batch
function crc32(u8) { let c, crc = -1; if (!crc32.t) { crc32.t = []; for (let n = 0; n < 256; n++) { c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; crc32.t[n] = c; } } for (let i = 0; i < u8.length; i++) crc = crc32.t[(crc ^ u8[i]) & 255] ^ (crc >>> 8); return (crc ^ -1) >>> 0; }
function zip(files) { const enc = new TextEncoder(), parts = [], cd = []; let off = 0;
  files.forEach(([name, text]) => { const nm = enc.encode(name), data = enc.encode(text), crc = crc32(data); const h = new DataView(new ArrayBuffer(30)); h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint32(14, crc, true); h.setUint32(18, data.length, true); h.setUint32(22, data.length, true); h.setUint16(26, nm.length, true);
    parts.push(h.buffer, nm, data); const c = new DataView(new ArrayBuffer(46)); c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint32(16, crc, true); c.setUint32(20, data.length, true); c.setUint32(24, data.length, true); c.setUint16(28, nm.length, true); c.setUint32(42, off, true); cd.push(c.buffer, nm); off += 30 + nm.length + data.length; });
  const csz = cd.reduce((a, b) => a + b.byteLength, 0), e = new DataView(new ArrayBuffer(22)); e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, csz, true); e.setUint32(16, off, true);
  return new Blob([...parts, ...cd, e.buffer], { type: 'application/zip' }); }
let zipFiles = null, running = false;
const workers = () => Math.max(1, Math.min(16, +$('bw').value || 1));
async function pool(jobs, nw, extra, done) { // hands jobs to workers in small groups
  const ws = [], got = new Set(), m = Object.assign({ P: Object.assign({}, P), U: st.sampleU }, extra); let next = 0, fin = 0; const take = x => { if (!got.has(x.i)) { got.add(x.i); done(x, ++fin); } };
  try { for (let k = 0; k < Math.min(nw, jobs.length); k++) ws.push(new Worker('worker.js?v=3'));
    await new Promise((ok, bad) => ws.forEach(w => { const feed = () => { if (next >= jobs.length) return; const part = jobs.slice(next, next + 3); next += part.length; w.postMessage(Object.assign({ jobs: part }, m)); };
    w.onmessage = e => { e.data.r.forEach(take); if (fin >= jobs.length) ok(); else feed(); }; w.onerror = e => bad(new Error(e.message || 'The batch stopped.')); feed(); }));
  } catch (e) { ws.forEach(w => w.terminate()); for (const j of jobs) if (!got.has(j.i)) { await new Promise(r => setTimeout(r, 0)); take(Toner.runJob(j, m, G)); } // no workers in this browser: draw on the page
  } finally { ws.forEach(w => w.terminate()); }
}
const busy = b => { running = b; $('brun').disabled = $('bown').disabled = b; if (b) $('bzip').disabled = true; };
async function runBatch(n, nw) {
  if (running) return; busy(true); zipFiles = []; const keep = n <= 500, res = new Array(n), t0 = performance.now();
  try { await pool(Array.from({ length: n }, (_, i) => ({ i, title: TITLES[i % TITLES.length], seed: 1000 + i })), nw, { keep }, (x, k) => { res[x.i] = x; $('bmsg').textContent = `${k} of ${n}`; }); } catch (e) { $('bmsg').textContent = e.message; busy(false); return; }
  const T = performance.now() - t0;
  const sizes = res.map(x => x.size), tot = sizes.reduce((a, b) => a + b, 0), nodes = res.reduce((a, x) => a + x.nodes, 0), letters = res.reduce((a, x) => a + x.letters, 0), cpu = res.reduce((a, x) => a + x.ms, 0);
  if (keep) res.forEach((x, i) => zipFiles.push([`title-${String(i + 1).padStart(4, '0')}.svg`, x.svg]));
  showStats(n, nw, T, sizes, tot); window.__batch = { n, workers: nw, wallMs: T, perTitleWorkerMs: cpu / n, avgKB: tot / n / 1024, minKB: Math.min(...sizes) / 1024, maxKB: Math.max(...sizes) / 1024, totalMB: tot / 1048576, nodesPerLetter: nodes / letters, letters };
  $('bmsg').textContent = keep ? 'Done.' : 'Done. Above 500 titles it only measures and keeps no files.'; busy(false); $('bzip').disabled = !keep; track('batch finished');
}
function showStats(n, nw, T, sizes, tot) { const cell = (b, v) => `<div><b>${v}</b>${b}</div>`, kb = x => Math.round(x / 1024);
  $('stats').innerHTML = cell(n === 1 ? 'title' : 'titles', n.toLocaleString('en')) + cell(`on ${nw} ${nw === 1 ? 'worker' : 'workers'}`, (T / 1000).toFixed(1) + ' s') + cell('average file', kb(tot / n) + ' KB') + cell('smallest to largest', kb(Math.min(...sizes)) + ' to ' + kb(Math.max(...sizes)) + ' KB') + cell('together', (tot / 1048576).toFixed(1) + ' MB'); }
// the visitor's own files: parsed here, worn in the workers, nothing leaves the browser
async function runOwn(files) {
  files = files.filter(f => /\.svg$/i.test(f.name) || f.type === 'image/svg+xml'); if (running) return; $('batch').scrollIntoView({ block: 'start' });
  if (!files.length) { $('bmsg').textContent = 'No SVG files in that selection.'; return; } if (files.length > 500) { $('bmsg').textContent = 'Please choose up to 500 files at a time.'; return; }
  busy(true); zipFiles = []; const docs = [], bad = [], names = new Set();
  for (const f of files) { try { const d = parseDoc(await f.text()); d.name = f.name; docs.push(d); } catch (e) { bad.push(f.name); } }
  if (!docs.length) { $('bmsg').textContent = 'No outlines found in those files. Convert the text to outlines first.'; busy(false); return; }
  const nw = workers(), t0 = performance.now(), sizes = [], enc = new TextEncoder();
  try { await pool(docs.map((d, i) => ({ i, ds: d.ds, org: d.paths.map(origin), U: d.U, seed: 1000 + i })), nw, {}, (x, k) => { const d = docs[x.i]; d.paths.forEach((p, j) => p.setAttribute('d', x.out[j])); let nm = d.name; while (names.has(nm)) nm = '_' + nm; names.add(nm);
    const s = '<?xml version="1.0" encoding="UTF-8"?>\n' + ser(d.root); zipFiles.push([nm, s]); sizes.push(enc.encode(s).length); $('bmsg').textContent = `${k} of ${docs.length}`; }); } catch (e) { $('bmsg').textContent = e.message; busy(false); return; }
  showStats(docs.length, nw, performance.now() - t0, sizes, sizes.reduce((a, b) => a + b, 0)); $('bmsg').textContent = 'Done.' + (bad.length ? ` ${bad.length} ${bad.length === 1 ? 'file' : 'files'} skipped: no outlines found.` : ''); busy(false); $('bzip').disabled = false; track('own batch finished');
}
$('bown').onclick = () => $('bfiles').click(); $('bfiles').onchange = e => { const f = [...e.target.files]; e.target.value = ''; if (f.length) runOwn(f); };
$('brun').onclick = () => runBatch(Math.max(1, Math.min(5000, Math.floor(+$('bn').value) || 100)), workers());
$('bzip').onclick = () => { if (!zipFiles) return; const a = document.createElement('a'); a.href = URL.createObjectURL(zip(zipFiles)); a.download = 'toner-batch.zip'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); };

// sample-type scale: 70th percentile letter height of the sample alphabet
st.sampleU = Toner.estimateU(Object.values(G.g).filter(g => g.d).map(g => g.d));
// the stretch of titles: rows of sample titles, drawn by workers once the visitor scrolls near
function wall() {
  const phone = innerWidth < 640, rows = 7, el = $('wall'), order = [13, 17, 35, 2, 29, 9, 22, 39, 6, 1, 23, 31, 15, 5, 28, 12, 38, 0, 19, 30, 3, 10, 36, 25, 33, 11, 18, 24, 4, 37, 8, 14, 27, 21, 34, 16, 20, 26, 32, 7], jobs = [], per = phone ? 2 : 4; let h = '';
  for (let r = 0, k = 0; r < rows; r++) { h += `<div class="r" style="margin-left:${-[3, 21, 9, 30, 14, 2, 25][r]}vw">`; for (let c = 0; c < per; c++, k++) { h += `<span id="w${k}"></span>`; jobs.push({ i: k, title: TITLES[order[k % order.length]], seed: 41 + k * 13 }); } h += '</div>'; }
  el.innerHTML = h;
  pool(jobs, Math.max(1, Math.min(8, (navigator.hardwareConcurrency || 4) - 1)), { keep: true, P: Object.assign({}, SETS.worn, { economy: 90 }) }, x => { const s = $('w' + x.i); s.outerHTML = `<span id="w${x.i}" style="display:contents">${x.svg.replace(/<\?xml.*?\?>\s*/, '')}</span>`; const v = $('w' + x.i).firstElementChild; requestAnimationFrame(() => requestAnimationFrame(() => v.classList.add('on'))); }).catch(() => { el.style.display = 'none'; });
}
if ('IntersectionObserver' in window) { const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { io.disconnect(); wall(); } }, { rootMargin: '300px' }); io.observe($('wall')); } else wall();
window.__app = { st, P, parseDoc, update, get tonedStr() { return tonedStr; }, loadText, runBatch, setWipe, TITLES };
loadSample(7); sweep();
$('bw').value = Math.max(1, Math.min(8, (navigator.hardwareConcurrency || 4) - 1));
})();
