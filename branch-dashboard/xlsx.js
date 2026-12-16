/* Minimal .xlsx reader: zip (stored/deflate) + XML. Runs in the browser, nothing is uploaded. */
(function () {
  "use strict";
  var LIMITS = { fileBytes: 5 * 1024 * 1024, entryBytes: 20 * 1024 * 1024, rows: 5000, cols: 60 };

  function u16(d, o) { return d[o] | (d[o + 1] << 8); }
  function u32(d, o) { return (d[o] | (d[o + 1] << 8) | (d[o + 2] << 16) | (d[o + 3] << 24)) >>> 0; }

  async function inflate(bytes) {
    var ds = new DecompressionStream("deflate-raw");
    var stream = new Blob([bytes]).stream().pipeThrough(ds);
    var reader = stream.getReader(), chunks = [], total = 0;
    for (;;) {
      var r = await reader.read();
      if (r.done) break;
      total += r.value.length;
      if (total > LIMITS.entryBytes) { reader.cancel(); throw new Error("is too large when unpacked"); }
      chunks.push(r.value);
    }
    var out = new Uint8Array(total), p = 0;
    chunks.forEach(function (c) { out.set(c, p); p += c.length; });
    return out;
  }

  function listEntries(d) {
    var eocd = -1;
    for (var i = d.length - 22; i >= Math.max(0, d.length - 65557); i--) {
      if (u32(d, i) === 0x06054b50) { eocd = i; break; }
    }
    if (eocd < 0) throw new Error("is not an .xlsx file (it is not a zip archive)");
    var n = u16(d, eocd + 10), off = u32(d, eocd + 16), map = {};
    if (n > 200) throw new Error("has too many parts to be a normal workbook");
    for (var k = 0; k < n; k++) {
      if (u32(d, off) !== 0x02014b50) throw new Error("has a damaged zip directory");
      var method = u16(d, off + 10), csize = u32(d, off + 20), usize = u32(d, off + 24);
      var nl = u16(d, off + 28), el = u16(d, off + 30), cl = u16(d, off + 32), lho = u32(d, off + 42);
      var name = new TextDecoder().decode(d.subarray(off + 46, off + 46 + nl));
      map[name] = { method: method, csize: csize, usize: usize, lho: lho };
      off += 46 + nl + el + cl;
    }
    return map;
  }

  async function entryText(d, map, name) {
    var e = map[name];
    if (!e) return null;
    if (e.usize > LIMITS.entryBytes) throw new Error("is too large when unpacked");
    var lh = e.lho, start = lh + 30 + u16(d, lh + 26) + u16(d, lh + 28);
    var raw = d.subarray(start, start + e.csize), bytes;
    if (e.method === 0) bytes = raw;
    else if (e.method === 8) bytes = await inflate(raw);
    else throw new Error("uses a zip method this page cannot read");
    return new TextDecoder("utf-8").decode(bytes);
  }

  function parseXml(text) {
    var doc = new DOMParser().parseFromString(text, "application/xml");
    if (doc.getElementsByTagName("parsererror").length) throw new Error("contains damaged XML");
    return doc;
  }
  function kids(node, name) {
    var out = [];
    for (var c = node.firstChild; c; c = c.nextSibling) if (c.nodeType === 1 && c.localName === name) out.push(c);
    return out;
  }
  function allText(node) {
    var s = "", ts = node.getElementsByTagName("t");
    for (var i = 0; i < ts.length; i++) {
      var p = ts[i].parentNode;
      if (p.localName === "rPh") continue;
      s += ts[i].textContent;
    }
    return s;
  }
  function colIndex(ref) {
    var m = /^([A-Z]+)(\d+)$/.exec(ref), n = 0;
    if (!m) return null;
    for (var i = 0; i < m[1].length; i++) n = n * 26 + m[1].charCodeAt(i) - 64;
    return { col: n - 1, row: +m[2] };
  }
  function colName(i) { var s = ""; i++; while (i) { var r = (i - 1) % 26; s = String.fromCharCode(65 + r) + s; i = Math.floor((i - 1) / 26); } return s; }

  /* Returns { sheets: { name: { rows: [[{v, ref}|null,...]] , firstRow } } } where rows are arrays of cells.
     Each cell: { v: string|number, ref: "C7" }. Row arrays are indexed by column. rowNo[] holds sheet row numbers. */
  async function readWorkbook(file) {
    if (file.size > LIMITS.fileBytes) throw new Error("is larger than " + (LIMITS.fileBytes / 1048576) + " MB, which this page does not accept");
    var d = new Uint8Array(await file.arrayBuffer());
    var map = listEntries(d);
    var wbText = await entryText(d, map, "xl/workbook.xml");
    if (!wbText) throw new Error("is not an .xlsx workbook (no workbook part inside)");
    var wb = parseXml(wbText);
    var relText = await entryText(d, map, "xl/_rels/workbook.xml.rels");
    var rels = {};
    if (relText) {
      var rd = parseXml(relText).getElementsByTagName("Relationship");
      for (var i = 0; i < rd.length; i++) rels[rd[i].getAttribute("Id")] = rd[i].getAttribute("Target");
    }
    var sst = [], sstText = await entryText(d, map, "xl/sharedStrings.xml");
    if (sstText) {
      var sis = parseXml(sstText).getElementsByTagName("si");
      for (var j = 0; j < sis.length; j++) sst.push(allText(sis[j]));
    }
    var sheetEls = wb.getElementsByTagName("sheet"), out = {};
    for (var s = 0; s < sheetEls.length; s++) {
      var el = sheetEls[s], name = el.getAttribute("name");
      var rid = el.getAttributeNS("http://schemas.openxmlformats.org/officeDocument/2006/relationships", "id") || el.getAttribute("r:id");
      var target = rels[rid] || ("worksheets/sheet" + (s + 1) + ".xml");
      target = target.replace(/^\//, "");
      var path = target.indexOf("xl/") === 0 ? target : "xl/" + target;
      var xml = await entryText(d, map, path);
      if (!xml) continue;
      var sd = parseXml(xml).getElementsByTagName("sheetData")[0], rows = [], rowNo = [];
      var rowEls = sd ? kids(sd, "row") : [];
      if (rowEls.length > LIMITS.rows) throw new Error("has more than " + LIMITS.rows + " rows on sheet \"" + name + "\", which this page does not accept");
      rowEls.forEach(function (re) {
        var arr = [], rn = +re.getAttribute("r") || (rowNo.length ? rowNo[rowNo.length - 1] + 1 : 1);
        kids(re, "c").forEach(function (c) {
          var pos = colIndex(c.getAttribute("r") || "");
          if (!pos) return;
          if (pos.col >= LIMITS.cols) return;
          var t = c.getAttribute("t"), vEl = kids(c, "v")[0], val = null;
          if (t === "inlineStr") { var is = kids(c, "is")[0]; val = is ? allText(is) : ""; }
          else if (vEl) {
            var raw = vEl.textContent;
            if (t === "s") val = sst[+raw] != null ? sst[+raw] : "";
            else if (t === "str" || t === "e") val = raw;
            else if (t === "b") val = raw === "1" ? 1 : 0;
            else { val = raw.trim() === "" ? null : Number(raw); if (val !== null && !isFinite(val)) val = raw; }
          }
          if (val === null || val === "") return;
          arr[pos.col] = { v: val, ref: colName(pos.col) + rn };
        });
        if (arr.some(Boolean)) { rows.push(arr); rowNo.push(rn); }
      });
      out[name] = { rows: rows, rowNo: rowNo };
    }
    return out;
  }

  window.XLSX_MINI = { readWorkbook: readWorkbook, LIMITS: LIMITS };
})();
