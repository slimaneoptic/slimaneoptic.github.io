(function () {
  "use strict";
  var M = window.BD_MODEL, SVGNS = "http://www.w3.org/2000/svg";
  var pb = null, parts = null, model = null, active = "summary";
  var sort = { key: "attention", dir: 1 };
  var $ = function (id) { return document.getElementById(id); };
  function track(n) { try { window.scTrack && window.scTrack(n); } catch (e) {} }

  function h(tag, attrs) {
    var el = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      if (attrs[k] == null) return; if (k === "class") el.className = attrs[k]; else if (k === "text") el.textContent = attrs[k]; else el.setAttribute(k, attrs[k]);
    });
    for (var i = 2; i < arguments.length; i++) { var c = arguments[i]; if (c == null) continue; el.appendChild(typeof c === "string" ? document.createTextNode(c) : c); }
    return el;
  }
  function svg(tag, attrs) {
    var el = document.createElementNS(SVGNS, tag);
    Object.keys(attrs || {}).forEach(function (k) { el.setAttribute(k, attrs[k]); });
    return el;
  }
  var WORD = { ok: "OK", amber: "Amber", red: "Red" };
  function glyph(status) {
    var s = svg("svg", { "class": "g g-" + status, width: 12, height: 12, viewBox: "0 0 12 12", "aria-hidden": "true", focusable: "false" });
    if (status === "ok") s.appendChild(svg("circle", { cx: 6, cy: 6, r: 4.6 }));
    else if (status === "amber") s.appendChild(svg("path", { d: "M6 .8 11.4 10.8H.6z" }));
    else s.appendChild(svg("path", { d: "M6 .2 11.8 6 6 11.8.2 6z" }));
    return s;
  }
  function slug(s) { return s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "branch"; }
  function byKey(k) { return pb.metrics.filter(function (m) { return m.key === k; })[0]; }
  function branchBy(name) { return model.branches.filter(function (b) { return b.name === name; })[0]; }

  /* ---------- summary ---------- */
  function attentionScore(b) { return b.reds.length * 1000 + b.ambers.length * 10; }
  function cmp(a, b) {
    var r;
    if (sort.key === "branch") r = a.name.localeCompare(b.name);
    else if (sort.key === "attention") r = attentionScore(b) - attentionScore(a);
    else r = b.metrics[sort.key].worse - a.metrics[sort.key].worse;
    if (r === 0) r = a.name.localeCompare(b.name);
    return r * sort.dir;
  }
  function rowStatus(b) { return b.reds.length ? "red" : b.ambers.length ? "amber" : "ok"; }

  function renderSummary() {
    var panel = $("panel");
    panel.textContent = "";
    var reds = model.branches.filter(function (b) { return b.reds.length; }).length;
    var ambs = model.branches.filter(function (b) { return !b.reds.length && b.ambers.length; }).length;
    panel.appendChild(h("div", { "class": "ph" }, h("div", null, h("h2", { id: "ph-title", text: "All branches, " + M.monthLabel(model.month) }),
      h("p", { text: model.branches.length + " branches against their baseline. Branches that need attention are first." }))));
    var chips = h("div", { "class": "chips" });
    chips.appendChild(h("span", { "class": "chip red" }, glyph("red"), reds + " with red metrics"));
    chips.appendChild(h("span", { "class": "chip amber" }, glyph("amber"), ambs + " with amber only"));
    chips.appendChild(h("span", { "class": "chip ok" }, glyph("ok"), (model.branches.length - reds - ambs) + " within limits"));
    panel.appendChild(chips);
    panel.appendChild(h("p", { "class": "hint", text: "Each metric shows this month's value and its change relative to baseline (87.4% against 93.2% is -6.2%). Select a heading to sort; metric headings sort by change against baseline, worst first. Select a row or a branch name to open the branch." }));

    var table = h("table", { id: "sum" });
    var cap = h("caption", { "class": "sr", text: "All branches against baseline, " + M.monthLabel(model.month) });
    var head = h("tr");
    function th(label, key, num) {
      var t = h("th", { scope: "col", "class": num ? "num" : "", "aria-sort": sort.key === key ? (sort.dir === 1 ? "ascending" : "descending") : "none" });
      var arrow = h("span", { "class": "ar", "aria-hidden": "true", text: sort.key === key ? (sort.dir === 1 ? "\u25BC" : "\u25B2") : "" });
      var b = h("button", { type: "button", "data-sort": key }, label, arrow);
      t.appendChild(b); head.appendChild(t);
    }
    th("Branch", "branch"); th("Needs attention", "attention");
    pb.metrics.forEach(function (m) { th(m.label, m.key, true); });
    table.appendChild(cap); table.appendChild(h("thead", null, head));
    var tb = h("tbody");
    model.branches.slice().sort(cmp).forEach(function (b) {
      var st = rowStatus(b);
      var tr = h("tr", { "class": "r-" + st, "data-branch": b.name });
      var c1 = h("td", { "data-col": "branch" }, h("button", { type: "button", "class": "bn", "data-open": b.name, text: b.name }), h("span", { "class": "sub", text: b.region || "" }));
      tr.appendChild(c1);
      var txt = b.reds.length || b.ambers.length ? [b.reds.length ? b.reds.length + " red" : "", b.ambers.length ? b.ambers.length + " amber" : ""].filter(Boolean).join(", ") : "None";
      tr.appendChild(h("td", { "class": "att", "data-col": "attention" }, h("span", { "class": "st " + st }, glyph(st), txt)));
      pb.metrics.forEach(function (m) {
        var d = b.metrics[m.key];
        tr.appendChild(h("td", { "class": "num", "data-metric": m.key, "data-status": d.status },
          h("span", { "class": "cell", "data-v": "1", text: M.fmt(m, d.value) }),
          h("span", { "class": "dv " + d.status }, glyph(d.status), h("span", { "data-d": "1", text: M.fmtDev(d.dev) }), h("span", { "class": "sr", text: ", " + WORD[d.status] }))));
      });
      tb.appendChild(tr);
    });
    table.appendChild(tb);
    panel.appendChild(h("div", { "class": "scroll" }, table));
    panel.appendChild(h("p", { "class": "fine", text: "Marks: circle = OK, triangle = amber, diamond = red. Thresholds are in the playbook table below the page." }));
  }

  /* ---------- branch ---------- */
  function trend(m, d) {
    var W = 260, Hh = 84, L = 30, R = 10, T = 8, B = 20;
    var s = svg("svg", { "class": "trend", viewBox: "0 0 " + W + " " + Hh, role: "img" });
    var vals = d.series.map(function (p) { return p.value; }).concat([d.base]);
    var lo = Math.min.apply(null, vals), hi = Math.max.apply(null, vals);
    if (hi === lo) { hi += 1; lo -= 1; }
    var pad = (hi - lo) * 0.12; lo -= pad; hi += pad;
    var X = function (i) { return d.series.length === 1 ? (L + W - R) / 2 : L + i * (W - L - R) / (d.series.length - 1); };
    var Y = function (v) { return T + (1 - (v - lo) / (hi - lo)) * (Hh - T - B); };
    var desc = m.label + " trend: " + d.series.map(function (p) { return M.monthShort(p.month) + " " + M.fmt(m, p.value); }).join(", ") + ". Baseline " + M.fmt(m, d.base) + ".";
    s.setAttribute("aria-label", desc);
    s.appendChild(svg("line", { "class": "bl", x1: L, x2: W - R, y1: Y(d.base), y2: Y(d.base) }));
    var t1 = svg("text", { x: 2, y: Y(d.base) + 4 }); t1.textContent = "base"; s.appendChild(t1);
    s.appendChild(svg("polyline", { "class": "ln", points: d.series.map(function (p, i) { return X(i).toFixed(1) + "," + Y(p.value).toFixed(1); }).join(" ") }));
    d.series.forEach(function (p, i) {
      var last = i === d.series.length - 1;
      var c = svg("circle", { "class": "pt" + (last ? " " + d.status : ""), cx: X(i).toFixed(1), cy: Y(p.value).toFixed(1), r: last ? 4.5 : 2.6 });
      var t = svg("title"); t.textContent = M.monthShort(p.month) + ": " + M.fmt(m, p.value); c.appendChild(t); s.appendChild(c);
    });
    [0, d.series.length - 1].forEach(function (i, j) {
      if (j === 1 && i === 0) return;
      var tx = svg("text", { x: X(i).toFixed(1), y: Hh - 4, "text-anchor": i === 0 ? "start" : "end" }); tx.textContent = M.monthShort(d.series[i].month); s.appendChild(tx);
    });
    return s;
  }
  function card(m, d) {
    var rel = Math.abs(d.dev) < 0.05 ? "" : d.worse > 0 ? " (worse)" : " (better)";
    return h("article", { "class": "card " + d.status, "data-metric": m.key, "data-status": d.status },
      h("h4", { text: m.label }),
      h("div", { "class": "big", "data-v": "1", text: M.fmt(m, d.value) }),
      h("div", { "class": "row" },
        h("span", { "class": "st " + d.status }, glyph(d.status), WORD[d.status]),
        h("span", null, h("span", { "data-d": "1", text: M.fmtDev(d.dev) }), " vs baseline" + rel)),
      h("div", { "class": "row" }, h("span", null, "Baseline ", h("b", { "data-base": "1", text: M.fmt(m, d.base) }))),
      trend(m, d));
  }
  function renderBranch(b) {
    var panel = $("panel"); panel.textContent = "";
    var exp = h("button", { type: "button", "class": "btn primary", id: "b-one", text: "Export one-page PDF" });
    exp.addEventListener("click", function () { track("export_branch"); download([b], slug(b.name)); });
    panel.appendChild(h("div", { "class": "ph" },
      h("div", null, h("h2", { id: "ph-title", text: b.name }),
        h("p", null, (b.region ? "Region: " + b.region + ". " : "") + M.monthLabel(model.month) + ". Jobs completed: ", h("b", { "data-jobs": "1", text: b.jobs != null ? String(Math.round(b.jobs)) : "n/a" }))),
      exp));
    var nOk = pb.metrics.length - b.reds.length - b.ambers.length;
    panel.appendChild(h("div", { "class": "chips" },
      h("span", { "class": "chip red" }, glyph("red"), b.reds.length + " red"),
      h("span", { "class": "chip amber" }, glyph("amber"), b.ambers.length + " amber"),
      h("span", { "class": "chip ok" }, glyph("ok"), nOk + " within limits")));
    [["scorecard", "Service scorecard"], ["kpis", "Monthly KPIs"]].forEach(function (g) {
      panel.appendChild(h("h3", { text: g[1] + ", against baseline" }));
      var cards = h("div", { "class": "cards" });
      pb.metrics.filter(function (m) { return m.source === g[0]; }).forEach(function (m) { cards.appendChild(card(m, b.metrics[m.key])); });
      panel.appendChild(cards);
    });
    panel.appendChild(h("h3", { text: "Playbook actions triggered" }));
    if (!b.reds.length) panel.appendChild(h("p", { "class": "none", text: "No metric is red this month, so no playbook action is triggered." + (b.ambers.length ? " " + b.ambers.length + " amber metric" + (b.ambers.length > 1 ? "s are" : " is") + " worth watching." : "") }));
    else {
      var ul = h("ul", { "class": "actions", id: "actions" });
      b.reds.forEach(function (k) {
        var m = byKey(k), d = b.metrics[k];
        ul.appendChild(h("li", { "data-metric": k },
          h("b", null, glyph("red"), m.label + ": " + M.fmt(m, d.value) + " against " + M.fmt(m, d.base)),
          h("p", { text: m.action }),
          h("p", { "class": "why", text: "Triggers when " + m.label.toLowerCase() + " is " + m.red + "% or more " + (m.better === "higher" ? "below" : "above") + " baseline. This month: " + M.fmtDev(d.dev) + "." })));
      });
      panel.appendChild(ul);
    }
  }

  /* ---------- tabs ---------- */
  function tabCount(b) {
    var s = h("span", { "class": "cnt" });
    if (!b.reds.length && !b.ambers.length) s.appendChild(h("span", null, glyph("ok"), h("span", { "class": "sr", text: "all within limits" })));
    if (b.reds.length) s.appendChild(h("span", null, glyph("red"), String(b.reds.length), h("span", { "class": "sr", text: " red" })));
    if (b.ambers.length) s.appendChild(h("span", null, glyph("amber"), String(b.ambers.length), h("span", { "class": "sr", text: " amber" })));
    return s;
  }
  function renderTabs() {
    var tabs = $("tabs"); tabs.textContent = "";
    function mk(id, label, count) {
      var t = h("button", { type: "button", "class": "tab", role: "tab", id: "tab-" + id, "data-tab": id, "aria-controls": "panel", tabindex: id === active ? "0" : "-1", "aria-selected": id === active ? "true" : "false" }, h("span", { "class": "nm", text: label }), count || null);
      tabs.appendChild(t);
    }
    mk("summary", "Summary, all branches");
    model.branches.forEach(function (b) { mk("b:" + b.name, b.name, tabCount(b)); });
    $("panel").setAttribute("aria-labelledby", "tab-" + active);
  }
  function select(id, focus) {
    if (id !== "summary" && !branchBy(id.slice(2))) id = "summary";
    active = id;
    Array.prototype.forEach.call($("tabs").children, function (t) {
      var on = t.getAttribute("data-tab") === id;
      t.setAttribute("aria-selected", on ? "true" : "false"); t.tabIndex = on ? 0 : -1;
      if (on && focus) t.focus();
    });
    $("panel").setAttribute("aria-labelledby", "tab-" + id);
    if (id === "summary") renderSummary(); else renderBranch(branchBy(id.slice(2)));
    try { history.replaceState(null, "", id === "summary" ? location.pathname + location.search : "#" + slug(id.slice(2))); } catch (e) {}
  }
  function renderAll() {
    renderTabs();
    $("lead").textContent = model.branches.length + " branches, " + M.monthLabel(model.month) + ". Built in your browser from three spreadsheets, a baseline, a service scorecard and monthly KPIs.";
    var f = model.files;
    $("files").textContent = "Showing " + M.monthLabel(model.month) + " from " + f.baseline + ", " + f.scorecard + ", " + f.kpis + ".";
    $("b-all").disabled = false;
    var tb = $("pb-table").tBodies[0]; tb.textContent = "";
    pb.metrics.forEach(function (m) {
      var dir = m.better === "higher" ? "below" : "above";
      tb.appendChild(h("tr", null, h("td", { text: m.label }), h("td", { text: m.column }), h("td", { text: m.amber + "% or more " + dir }), h("td", { text: m.red + "% or more " + dir }), h("td", { text: m.action })));
    });
    var want = location.hash ? location.hash.slice(1) : "";
    var hit = model.branches.filter(function (b) { return slug(b.name) === want; })[0];
    if (!/^b:/.test(active) || !branchBy(active.slice(2))) active = "summary";
    select(hit && !window.__bdHashUsed ? "b:" + hit.name : active, false);
    window.__bdHashUsed = true;
  }

  /* ---------- download ---------- */
  function download(list, name) {
    var blob = window.BD_PDF.makePdf(list, model, pb, M);
    var a = h("a", { href: URL.createObjectURL(blob), download: "branch-review-" + name + "-" + model.month + ".pdf" });
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
  }

  /* ---------- messages / upload ---------- */
  function showMsg(kind, title, items) {
    var m = $("msg"); m.textContent = "";
    var box = h("div", { "class": "box " + kind, role: kind === "err" ? "alert" : null }, h("b", { text: title }));
    if (items && items.length) {
      var ul = h("ul"); items.slice(0, 10).forEach(function (t) { ul.appendChild(h("li", { text: t })); });
      if (items.length > 10) ul.appendChild(h("li", { text: "and " + (items.length - 10) + " more." }));
      box.appendChild(ul);
    }
    m.appendChild(box);
    $("upload").hidden = false; $("b-upload").setAttribute("aria-expanded", "true");
  }
  async function handleFiles(fileList) {
    var files = Array.prototype.slice.call(fileList);
    if (!files.length) return;
    track("upload_files");
    var errors = [];
    if (files.length > 6) { showMsg("err", "Nothing changed. " + M.monthLabel(model.month) + " is still showing.", ["Too many files (" + files.length + "). Upload at most 6 at once, normally the scorecard and the KPI sheet."]); return; }
    var ok = files.filter(function (f) {
      if (!/\.xlsx$/i.test(f.name)) { errors.push('"' + f.name.slice(0, 80) + '" is not an .xlsx file. Save the sheet as Excel Workbook (.xlsx).'); return false; }
      return true;
    }).map(function (f) { return { name: f.name.slice(0, 80), file: f }; });
    var res = ok.length || !errors.length ? await M.loadSet(ok, parts, pb) : { errors: [] };
    errors = errors.concat(res.errors);
    if (errors.length) { showMsg("err", "Nothing changed. " + M.monthLabel(model.month) + " is still showing. " + errors.length + " problem" + (errors.length > 1 ? "s" : "") + " found:", errors); return; }
    parts = res.parts; model = M.build(parts, pb);
    renderAll();
    showMsg("good", "Loaded " + ok.length + " file" + (ok.length > 1 ? "s" : "") + ". Every view now shows " + M.monthLabel(model.month) + ".", ok.map(function (f) { return f.name; }));
  }

  async function fetchFile(path) {
    var r = await fetch(path, { cache: "no-store" });
    if (!r.ok) throw new Error(path + " (" + r.status + ")");
    return { name: path.split("/").pop(), file: await r.blob() };
  }
  async function loadSample() {
    var res = await M.loadSet(await Promise.all(["data/baseline.xlsx", "data/scorecard-2026-11.xlsx", "data/kpis-2026-11.xlsx"].map(fetchFile)), null, pb);
    if (res.errors.length) throw new Error(res.errors.join(" "));
    parts = res.parts; model = M.build(parts, pb);
  }

  async function init() {
    try {
      pb = await (await fetch("data/playbook.json", { cache: "no-store" })).json();
      await loadSample();
      renderAll();
    } catch (e) {
      $("lead").textContent = "The sample sheets could not be loaded. Open this page from a web server, not from a file.";
      showMsg("err", "Could not load the sample sheets.", [String(e.message || e).slice(0, 200)]);
      return;
    }
  }

  /* ---------- events ---------- */
  document.addEventListener("click", function (e) {
    var t = e.target.closest ? e.target : e.target.parentNode;
    var sb = t.closest("[data-sort]");
    if (sb) {
      var k = sb.getAttribute("data-sort");
      if (sort.key === k) sort.dir = -sort.dir; else { sort.key = k; sort.dir = 1; }
      track("sort"); renderSummary();
      var again = document.querySelector('[data-sort="' + k + '"]'); if (again) again.focus();
      return;
    }
    var tab = t.closest("[data-tab]");
    if (tab) { track("tab"); select(tab.getAttribute("data-tab"), false); return; }
    var row = t.closest("#sum tbody tr");
    if (row) { track("open_branch"); select("b:" + row.getAttribute("data-branch"), false); $("panel").scrollIntoView({ block: "nearest" }); $("panel").focus({ preventScroll: true }); return; }
    var trk = t.closest("[data-track]"); if (trk) track(trk.getAttribute("data-track"));
  });
  $("tabs").addEventListener("keydown", function (e) {
    var tabs = Array.prototype.slice.call($("tabs").children), i = tabs.indexOf(document.activeElement);
    if (i < 0) return;
    var n = null;
    if (e.key === "ArrowDown" || e.key === "ArrowRight") n = (i + 1) % tabs.length;
    else if (e.key === "ArrowUp" || e.key === "ArrowLeft") n = (i - 1 + tabs.length) % tabs.length;
    else if (e.key === "Home") n = 0; else if (e.key === "End") n = tabs.length - 1;
    if (n === null) return;
    e.preventDefault(); track("tab"); select(tabs[n].getAttribute("data-tab"), true);
  });
  $("b-all").addEventListener("click", function () { track("export_all"); download(model.branches, "all-branches"); });
  $("b-upload").addEventListener("click", function () {
    var open = $("upload").hidden; $("upload").hidden = !open; this.setAttribute("aria-expanded", String(open)); track("upload_open");
  });
  $("file-in").addEventListener("change", function () { var f = this.files; handleFiles(f).then(function () { $("file-in").value = ""; }); });
  var drop = $("drop");
  ["dragenter", "dragover"].forEach(function (ev) { drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.add("over"); }); });
  ["dragleave", "drop"].forEach(function (ev) { drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.remove("over"); }); });
  drop.addEventListener("drop", function (e) { handleFiles(e.dataTransfer.files); });
  $("b-reset").addEventListener("click", async function () {
    track("reset_sample");
    try { await loadSample(); renderAll(); showMsg("good", "Reloaded the November 2026 sample.", []); } catch (e) { showMsg("err", "Could not reload the sample.", [String(e.message || e)]); }
  });
  window.__bd = { get model() { return model; }, get pb() { return pb; } };
  init();
})();
