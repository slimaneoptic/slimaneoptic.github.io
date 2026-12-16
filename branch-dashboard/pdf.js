/* Hand-written one-page-per-branch PDF (US Letter, vector, standard Helvetica). */
(function () {
  "use strict";
  var W = 612, H = 792, MX = 42;
  var REG = [278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584];
  var BOLD = [278,333,474,556,556,889,722,238,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,333,333,584,584,584,611,975,722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,667,778,722,667,611,722,667,944,667,667,611,333,278,333,584,556,333,556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,611,611,389,556,333,611,556,778,556,556,500,389,280,389,584];
  var C = { ink: [0.08, 0.13, 0.17], mute: [0.38, 0.44, 0.49], rule: [0.80, 0.83, 0.86], faint: [0.94, 0.95, 0.96], accent: [0.04, 0.36, 0.48], ok: [0.12, 0.48, 0.30], amber: [0.60, 0.40, 0.0], red: [0.70, 0.15, 0.12] };
  var MAP = { 0x2013: "-", 0x2014: "-", 0x2018: "'", 0x2019: "'", 0x201c: '"', 0x201d: '"', 0x2022: "\x95", 0x2026: "...", 0x2212: "-", 0xa0: " " };

  function clean(s) {
    var o = "";
    for (var i = 0; i < s.length; i++) {
      var c = s.charCodeAt(i);
      if (c < 32) continue;
      if (MAP[c] !== undefined) o += MAP[c]; else if (c < 127 || (c >= 160 && c <= 255)) o += s[i]; else o += "?";
    }
    return o;
  }
  function width(s, size, bold) {
    var t = bold ? BOLD : REG, w = 0;
    for (var i = 0; i < s.length; i++) { var c = s.charCodeAt(i); w += (c >= 32 && c <= 126) ? t[c - 32] : 556; }
    return w * size / 1000;
  }
  function esc(s) {
    var o = "";
    for (var i = 0; i < s.length; i++) {
      var c = s.charCodeAt(i);
      if (c === 40 || c === 41 || c === 92) o += "\\" + s[i];
      else if (c > 126) o += "\\" + c.toString(8).padStart(3, "0");
      else o += s[i];
    }
    return o;
  }
  function n(x) { return (Math.round(x * 100) / 100).toString(); }
  function col(c, stroke) { return n(c[0]) + " " + n(c[1]) + " " + n(c[2]) + (stroke ? " RG " : " rg "); }

  function wrap(text, size, bold, maxW) {
    var words = clean(text).split(/\s+/), lines = [], cur = "";
    words.forEach(function (w) {
      var t = cur ? cur + " " + w : w;
      if (width(t, size, bold) <= maxW || !cur) cur = t; else { lines.push(cur); cur = w; }
    });
    if (cur) lines.push(cur);
    return lines;
  }

  function Page() { this.o = []; }
  Page.prototype.text = function (x, y, s, size, bold, color, align) {
    s = clean(s);
    var w = width(s, size, bold);
    if (align === "right") x -= w; else if (align === "center") x -= w / 2;
    this.o.push("BT " + col(color || C.ink) + "/" + (bold ? "F2" : "F1") + " " + n(size) + " Tf " + n(x) + " " + n(y) + " Td (" + esc(s) + ") Tj ET");
  };
  Page.prototype.line = function (x1, y1, x2, y2, color, wd, dash) {
    this.o.push(col(color, true) + n(wd || 0.75) + " w " + (dash ? "[" + dash + "] 0 d " : "[] 0 d ") + n(x1) + " " + n(y1) + " m " + n(x2) + " " + n(y2) + " l S");
  };
  Page.prototype.rect = function (x, y, w, h, fill) { this.o.push(col(fill) + n(x) + " " + n(y) + " " + n(w) + " " + n(h) + " re f"); };
  Page.prototype.poly = function (pts, fill) {
    var s = col(fill); pts.forEach(function (p, i) { s += n(p[0]) + " " + n(p[1]) + (i ? " l " : " m "); });
    this.o.push(s + "h f");
  };
  Page.prototype.circle = function (cx, cy, r, fill) {
    var k = 0.5523 * r;
    this.o.push(col(fill) + n(cx + r) + " " + n(cy) + " m " +
      n(cx + r) + " " + n(cy + k) + " " + n(cx + k) + " " + n(cy + r) + " " + n(cx) + " " + n(cy + r) + " c " +
      n(cx - k) + " " + n(cy + r) + " " + n(cx - r) + " " + n(cy + k) + " " + n(cx - r) + " " + n(cy) + " c " +
      n(cx - r) + " " + n(cy - k) + " " + n(cx - k) + " " + n(cy - r) + " " + n(cx) + " " + n(cy - r) + " c " +
      n(cx + k) + " " + n(cy - r) + " " + n(cx + r) + " " + n(cy - k) + " " + n(cx + r) + " " + n(cy) + " c f");
  };
  Page.prototype.marker = function (status, cx, cy, r) {
    if (status === "ok") this.circle(cx, cy, r, C.ok);
    else if (status === "amber") this.poly([[cx, cy + r * 1.15], [cx + r * 1.15, cy - r * 0.85], [cx - r * 1.15, cy - r * 0.85]], C.amber);
    else this.poly([[cx, cy + r * 1.25], [cx + r * 1.25, cy], [cx, cy - r * 1.25], [cx - r * 1.25, cy]], C.red);
  };
  Page.prototype.spark = function (x, y, w, h, series, base, color) {
    var vals = series.map(function (s) { return s.value; }).concat([base]);
    var lo = Math.min.apply(null, vals), hi = Math.max.apply(null, vals);
    if (hi === lo) { hi += 1; lo -= 1; }
    var pad = (hi - lo) * 0.1; lo -= pad; hi += pad;
    function py(v) { return y + (v - lo) / (hi - lo) * h; }
    this.line(x, py(base), x + w, py(base), C.mute, 0.6, "2 2");
    var nn = series.length, s = col(color, true) + "1.4 w [] 0 d 1 j 1 J ";
    series.forEach(function (p, i) {
      var px = nn === 1 ? x + w / 2 : x + i * w / (nn - 1);
      s += n(px) + " " + n(py(p.value)) + (i ? " l " : " m ");
    });
    this.o.push(s + "S");
    var last = series[nn - 1];
    this.circle(nn === 1 ? x + w / 2 : x + w, py(last.value), 2.4, color);
  };

  var STATUS_WORD = { ok: "OK", amber: "Amber", red: "Red" };
  function sColor(s) { return s === "red" ? C.red : s === "amber" ? C.amber : C.ok; }

  function drawBranch(pg, b, ctx) {
    var pb = ctx.pb, M = ctx.M, mdl = ctx.model, y = H - 40;
    pg.rect(0, H - 14, W, 14, C.accent);
    pg.text(MX, y - 4, "Monthly branch review", 9.5, true, C.accent);
    pg.text(W - MX, y - 4, M.monthLabel(mdl.month), 9.5, true, C.accent, "right");
    // name, fitted to width
    var size = 28, name = clean(b.name);
    while (size > 14 && width(name, size, true) > W - 2 * MX) size -= 1;
    y -= 40;
    pg.text(MX, y, name, size, true, C.ink);
    y -= 17;
    var sub = (b.region ? "Region: " + b.region + "   " : "") + (b.jobs != null ? "Jobs completed this month: " + Math.round(b.jobs) : "");
    pg.text(MX, y, sub, 10.5, false, C.mute);
    // status summary
    y -= 30;
    var nOk = pb.metrics.length - b.reds.length - b.ambers.length, x = MX;
    [["red", b.reds.length, "red"], ["amber", b.ambers.length, "amber"], ["ok", nOk, "within limits"]].forEach(function (it) {
      pg.marker(it[0], x + 6, y + 3.5, 5);
      var t = it[1] + " " + it[2];
      pg.text(x + 17, y, t, 11, true, C.ink);
      x += 17 + width(t, 11, true) + 26;
    });
    // table
    y -= 26;
    var cx = { m: MX, v: 232, b: 300, c: 368, s: 424, t: 482 };
    pg.line(MX, y + 14, W - MX, y + 14, C.ink, 1);
    pg.text(cx.m, y, "Metric", 8.5, true, C.mute);
    pg.text(cx.v + 52, y, "This month", 8.5, true, C.mute, "right");
    pg.text(cx.b + 48, y, "Baseline", 8.5, true, C.mute, "right");
    pg.text(cx.c + 44, y, "Change", 8.5, true, C.mute, "right");
    pg.text(cx.s, y, "Status", 8.5, true, C.mute);
    pg.text(cx.t, y, "Trend, " + pb.trend_months + " months", 8.5, true, C.mute);
    y -= 8;
    var rowH = 30;
    pb.metrics.forEach(function (m, i) {
      var d = b.metrics[m.key];
      pg.line(MX, y, W - MX, y, C.rule, 0.6);
      var by = y - 19;
      pg.text(cx.m, by, m.label, 10.5, false, C.ink);
      pg.text(cx.v + 52, by, M.fmt(m, d.value), 11, true, C.ink, "right");
      pg.text(cx.b + 48, by, M.fmt(m, d.base), 10.5, false, C.mute, "right");
      pg.text(cx.c + 44, by, M.fmtDev(d.dev), 10.5, d.status !== "ok", d.status === "ok" ? C.ink : sColor(d.status), "right");
      pg.marker(d.status, cx.s + 5, by + 3.5, 4.2);
      pg.text(cx.s + 15, by, STATUS_WORD[d.status], 10.5, true, sColor(d.status));
      pg.spark(cx.t, y - 24, W - MX - cx.t - 4, 17, d.series, d.base, d.status === "ok" ? C.accent : sColor(d.status));
      y -= rowH;
    });
    pg.line(MX, y, W - MX, y, C.ink, 1);
    pg.text(MX, y - 14, "Dashed line = baseline. Red = worse than baseline by the playbook threshold or more. Change is relative to baseline (value / baseline - 1).", 7.5, false, C.mute);
    // actions
    y -= 42;
    pg.text(MX, y, "Playbook actions triggered", 12.5, true, C.ink);
    y -= 8;
    var bottom = 58, asz = 9.5;
    function actionsHeight(sz) {
      var h = 0;
      b.reds.forEach(function (k) { h += 14 + wrap(ctx.byKey[k].action, sz, false, W - 2 * MX - 14).length * (sz + 2.6) + 8; });
      return h || 20;
    }
    while (asz > 7 && y - actionsHeight(asz) < bottom) asz -= 0.5;
    if (!b.reds.length) {
      pg.text(MX, y - 14, "No metric is red this month, so no playbook action is triggered.", 10.5, false, C.mute);
    } else {
      b.reds.forEach(function (k) {
        var m = ctx.byKey[k], d = b.metrics[k];
        y -= 14;
        pg.marker("red", MX + 4, y + 3.3, 3.6);
        pg.text(MX + 14, y, m.label + ": " + M.fmt(m, d.value) + " against " + M.fmt(m, d.base) + " (" + M.fmtDev(d.dev) + "). Trigger: " + m.red + "% or more " + (m.better === "higher" ? "below" : "above") + " baseline.", asz + 0.5, true, C.ink);
        wrap(m.action, asz, false, W - 2 * MX - 14).forEach(function (ln) { y -= asz + 2.6; pg.text(MX + 14, y, ln, asz, false, C.ink); });
        y -= 8;
      });
    }
    pg.line(MX, 44, W - MX, 44, C.rule, 0.6);
    pg.text(MX, 31, "Working sample on invented data. Built in the browser from the sheets loaded on the page.", 8, false, C.mute);
    pg.text(W - MX, 31, M.monthLabel(mdl.month), 8, false, C.mute, "right");
  }

  function assemble(pages, title) {
    var objs = [];
    function add(s) { objs.push(s); return objs.length; }
    add("<< /Type /Catalog /Pages 2 0 R >>");
    var kids = pages.map(function (_, i) { return (5 + i * 2) + " 0 R"; }).join(" ");
    add("<< /Type /Pages /Kids [" + kids + "] /Count " + pages.length + " >>");
    add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
    add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>");
    pages.forEach(function (pg, i) {
      var cid = 6 + i * 2;
      add("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 " + W + " " + H + "] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents " + cid + " 0 R >>");
      var stream = pg.o.join("\n");
      add("<< /Length " + stream.length + " >>\nstream\n" + stream + "\nendstream");
    });
    var info = add("<< /Title (" + esc(clean(title)) + ") /Producer (Branch dashboard sample) >>");
    var out = "%PDF-1.4\n", offs = [];
    objs.forEach(function (o, i) { offs.push(out.length); out += (i + 1) + " 0 obj\n" + o + "\nendobj\n"; });
    var xr = out.length;
    out += "xref\n0 " + (objs.length + 1) + "\n0000000000 65535 f \n";
    offs.forEach(function (o) { out += String(o).padStart(10, "0") + " 00000 n \n"; });
    out += "trailer\n<< /Size " + (objs.length + 1) + " /Root 1 0 R /Info " + info + " 0 R >>\nstartxref\n" + xr + "\n%%EOF\n";
    var bytes = new Uint8Array(out.length);
    for (var i = 0; i < out.length; i++) bytes[i] = out.charCodeAt(i) & 255;
    return new Blob([bytes], { type: "application/pdf" });
  }

  function makePdf(branches, model, pb, M) {
    var byKey = {}; pb.metrics.forEach(function (m) { byKey[m.key] = m; });
    var ctx = { pb: pb, model: model, M: M, byKey: byKey };
    var pages = branches.map(function (b) { var pg = new Page(); drawBranch(pg, b, ctx); return pg; });
    return assemble(pages, (branches.length === 1 ? branches[0].name : "All branches") + " " + model.month);
  }
  window.BD_PDF = { makePdf: makePdf };
})();
