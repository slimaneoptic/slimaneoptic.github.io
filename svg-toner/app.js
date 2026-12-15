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
const P = Object.assign({}, Toner.DEF);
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
function withViewBox(svgStr, vb, zoom) { const v = zoom ? [vb[0], vb[1], vb[2] * 0.3, vb[3]] : vb; return svgStr.replace(/viewBox="[^"]*"/, `viewBox="${v.join(' ')}"`).replace(/<svg /, '<svg width="100%" '); }

let toned = null, tonedStr = '';
function update() {
  const t0 = performance.now();
  try { toned = toneDoc(st.doc, st.seed, P); } catch (e) { $('msg').innerHTML = '<span class="err">' + e.message + '</span>'; console.error(e); return; }
  st.ms = performance.now() - t0;
  const comment = `<!-- toner seed=${st.seed} ${NAMES.map(n => n[0] + '=' + P[n[0]]).join(' ')} -->`;
  tonedStr = '<?xml version="1.0" encoding="UTF-8"?>\n' + comment + '\n' + ser(toned.clone);
  const zoom = $('zoom').checked, vb = st.doc.vb;
  $('base').innerHTML = withViewBox(ser(st.doc.root), vb, zoom);
  $('topwrap').innerHTML = withViewBox(ser(toned.clone), vb, zoom);
  const kb = new Blob([tonedStr]).size / 1024;
  $('msg').textContent = `${st.doc.ds.length} outline paths toned in ${st.ms.toFixed(0)} ms. ${toned.nodes.toLocaleString()} nodes, ${kb.toFixed(0)} KB.` + (st.doc.other ? ` ${st.doc.other} non-path shapes in the file were left as they are.` : '');
  renderGrid();
}
function renderGrid() {
  const ch = ($('letter').value || 'e')[0], g = G.g[ch]; if (!g) { $('fixed').textContent = $('varied').textContent = 'Letter not in the sample font.'; return; }
  const box = new paper.CompoundPath(g.d).bounds, pad = 80, vb = `${box.x - pad} ${box.y - pad} ${box.width + 2 * pad} ${box.height + 2 * pad}`, U = st.sampleU; let a = '', b = '';
  for (let i = 0; i < 12; i++) {
    if (i < 6) a += `<div class="paper"><svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}"><path fill="#111" d="${g.d}"/></svg></div>`;
    const r = Toner.tonePath(g.d, P, { U, seed: st.seed, pathIndex: 100 + i, gx: i * 900, gy: 0, fseed: Toner.hash(st.seed, 7) });
    b += `<div class="paper"><svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}"><path fill="#111" d="${r.d}"/></svg></div>`;
  }
  $('fixed').innerHTML = a; $('varied').innerHTML = b;
}
let pending = 0; const schedule = () => { if (!pending) pending = requestAnimationFrame(() => { pending = 0; update(); }); };

function loadText(text, label) { try { st.doc = parseDoc(text); $('msg').textContent = ''; update(); } catch (e) { $('msg').innerHTML = '<span class="err">' + e.message + '</span>'; } }
function loadSample(i) { loadText(typeset(TITLES[i])); }

// ---- UI
const sel = $('sample'); [7, 0, 2, 4, 5, 3].forEach(i => sel.add(new Option(TITLES[i], i)));
sel.onchange = () => loadSample(+sel.value);
$('sliders').innerHTML = NAMES.map(([k, n]) => `<label>${n} <b id="v_${k}">${P[k]}</b><input type="range" min="0" max="100" value="${P[k]}" id="s_${k}"></label>`).join('');
NAMES.forEach(([k]) => $('s_' + k).oninput = e => { P[k] = +e.target.value; $('v_' + k).textContent = P[k]; schedule(); });
$('seed').oninput = e => { st.seed = Math.max(0, Math.floor(+e.target.value) || 0); schedule(); };
$('dice').onclick = () => { st.seed = Math.floor(Math.random() * 999999); $('seed').value = st.seed; schedule(); };
$('zoom').onchange = schedule; $('letter').oninput = () => { if ($('letter').value) renderGrid(); };
$('wipe').oninput = e => { const v = +e.target.value; $('topwrap').style.clipPath = `inset(0 0 0 ${v}%)`; $('divider').style.left = v + '%'; };
$('pick').onclick = () => $('file').click();
$('file').onchange = e => { const f = e.target.files[0]; if (f) f.text().then(t => loadText(t)); };
const drop = $('drop'); ['dragenter', 'dragover'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add('over'); }));
['dragleave', 'drop'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove('over'); }));
drop.addEventListener('drop', e => { const f = e.dataTransfer.files[0]; if (f) f.text().then(t => loadText(t)); });
window.addEventListener('dragover', e => e.preventDefault()); window.addEventListener('drop', e => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f && e.target !== drop && !drop.contains(e.target)) f.text().then(t => loadText(t)); });
$('dl').onclick = () => { if (!tonedStr) return; const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([tonedStr], { type: 'image/svg+xml' })); a.download = `toner-seed${st.seed}.svg`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); };

// ---- batch
function crc32(u8) { let c, crc = -1; if (!crc32.t) { crc32.t = []; for (let n = 0; n < 256; n++) { c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; crc32.t[n] = c; } } for (let i = 0; i < u8.length; i++) crc = crc32.t[(crc ^ u8[i]) & 255] ^ (crc >>> 8); return (crc ^ -1) >>> 0; }
function zip(files) { const enc = new TextEncoder(), parts = [], cd = []; let off = 0;
  files.forEach(([name, text]) => { const nm = enc.encode(name), data = enc.encode(text), crc = crc32(data); const h = new DataView(new ArrayBuffer(30)); h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint32(14, crc, true); h.setUint32(18, data.length, true); h.setUint32(22, data.length, true); h.setUint16(26, nm.length, true);
    parts.push(h.buffer, nm, data); const c = new DataView(new ArrayBuffer(46)); c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint32(16, crc, true); c.setUint32(20, data.length, true); c.setUint32(24, data.length, true); c.setUint16(28, nm.length, true); c.setUint32(42, off, true); cd.push(c.buffer, nm); off += 30 + nm.length + data.length; });
  const csz = cd.reduce((a, b) => a + b.byteLength, 0), e = new DataView(new ArrayBuffer(22)); e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, csz, true); e.setUint32(16, off, true);
  return new Blob([...parts, ...cd, e.buffer], { type: 'application/zip' }); }
let zipFiles = null, running = false;
async function runBatch(n, nw) {
  if (running) return; running = true; $('brun').disabled = true; $('bzip').disabled = true; zipFiles = []; const keep = n <= 500;
  const pool = []; for (let k = 0; k < nw; k++) pool.push(new Worker('worker.js'));
  const res = new Array(n); let next = 0, done = 0; const CH = 4; const t0 = performance.now();
  await new Promise((resolve, reject) => { pool.forEach(w => { const feed = () => { if (next >= n) return; const jobs = []; for (let k = 0; k < CH && next < n; k++, next++) jobs.push({ i: next, title: TITLES[next % TITLES.length], seed: 1000 + next }); w.postMessage({ jobs, P, U: st.sampleU, keep }); };
    w.onmessage = e => { e.data.r.forEach(x => { res[x.i] = x; done++; }); $('bmsg').textContent = `${done} / ${n}`; if (done >= n) resolve(); else feed(); }; w.onerror = e => reject(new Error(e.message)); feed(); }); }).catch(e => { $('bmsg').innerHTML = '<span class="err">' + e.message + '</span>'; });
  const T = performance.now() - t0; pool.forEach(w => w.terminate());
  const sizes = res.map(x => x.size), tot = sizes.reduce((a, b) => a + b, 0), nodes = res.reduce((a, x) => a + x.nodes, 0), letters = res.reduce((a, x) => a + x.letters, 0), cpu = res.reduce((a, x) => a + x.ms, 0);
  if (keep) res.forEach((x, i) => zipFiles.push([`title-${String(i + 1).padStart(4, '0')}.svg`, x.svg]));
  const cell = (b, v) => `<div><b>${v}</b>${b}</div>`;
  $('stats').innerHTML = cell('titles', n) + cell('workers', nw) + cell('wall time', (T / 1000).toFixed(1) + ' s') + cell('per title (wall)', (T / n).toFixed(0) + ' ms') + cell('per title (one worker)', (cpu / n).toFixed(0) + ' ms') + cell('average file', (tot / n / 1024).toFixed(0) + ' KB') + cell('smallest / largest', (Math.min(...sizes) / 1024).toFixed(0) + ' / ' + (Math.max(...sizes) / 1024).toFixed(0) + ' KB') + cell('all files together', (tot / 1048576).toFixed(1) + ' MB') + cell('nodes per letter', (nodes / letters).toFixed(0));
  window.__batch = { n, workers: nw, wallMs: T, perTitleWallMs: T / n, perTitleWorkerMs: cpu / n, avgKB: tot / n / 1024, minKB: Math.min(...sizes) / 1024, maxKB: Math.max(...sizes) / 1024, totalMB: tot / 1048576, nodesPerLetter: nodes / letters, letters };
  $('bmsg').textContent = keep ? 'Done.' : 'Done. Files are not kept above 500 titles (memory); statistics only.'; $('bzip').disabled = !keep; $('brun').disabled = false; running = false;
}
$('brun').onclick = () => runBatch(Math.max(1, Math.min(5000, +$('bn').value || 100)), Math.max(1, Math.min(16, +$('bw').value || 1)));
$('bzip').onclick = () => { if (!zipFiles) return; const a = document.createElement('a'); a.href = URL.createObjectURL(zip(zipFiles)); a.download = 'toner-batch.zip'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); };

// sample-type scale: 70th percentile letter height of the sample alphabet
st.sampleU = Toner.estimateU(Object.values(G.g).filter(g => g.d).map(g => g.d));
window.__app = { st, P, toneDoc, parseDoc, typeset, update, get tonedStr() { return tonedStr; }, loadText, runBatch, TITLES };
loadSample(7);
$('bw').value = Math.max(1, Math.min(8, (navigator.hardwareConcurrency || 4) - 1));
})();
