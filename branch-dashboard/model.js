/* Reads the three sheet types, validates them, and builds the numbers the page shows. No data lives here. */
(function () {
  "use strict";
  var KINDS = { baseline: "Baseline", scorecard: "Scorecard", kpis: "KPIs" };

  function norm(s) { return String(s == null ? "" : s).trim().toLowerCase().replace(/\s+/g, " "); }
  function kindOfSheet(name) {
    var n = norm(name);
    if (n === "baseline") return "baseline";
    if (n === "scorecard") return "scorecard";
    if (n === "kpis" || n === "kpi") return "kpis";
    return null;
  }
  function monthOf(cell) {
    if (!cell) return null;
    var v = cell.v;
    if (typeof v === "number") {
      if (v > 20000 && v < 80000) { var d = new Date(Date.UTC(1899, 11, 30) + Math.round(v) * 864e5); return d.getUTCFullYear() + "-" + String(d.getUTCMonth() + 1).padStart(2, "0"); }
      return null;
    }
    var m = /^(\d{4})-(0[1-9]|1[0-2])(-\d{2})?$/.exec(String(v).trim());
    return m ? m[1] + "-" + m[2] : null;
  }
  function monthLabel(m) {
    var names = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
    return names[+m.slice(5, 7) - 1] + " " + m.slice(0, 4);
  }
  function monthShort(m) {
    return ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][+m.slice(5, 7) - 1];
  }

  /* Parse one sheet into rows keyed by header. Returns {errors, rows:[{row, cells:{header:cell}}]} */
  function readTable(fname, sheetName, sheet, required, optional) {
    var errors = [], where = fname + ', sheet "' + sheetName + '"';
    if (!sheet.rows.length) { errors.push(where + ": the sheet is empty."); return { errors: errors, rows: [] }; }
    var head = sheet.rows[0], idx = {};
    head.forEach(function (c, i) { if (c) idx[norm(c.v)] = i; });
    var cols = {};
    required.forEach(function (name) {
      var i = idx[norm(name)];
      if (i === undefined) errors.push(where + ': column "' + name + '" is missing (row 1 must hold the column names).');
      else cols[name] = i;
    });
    (optional || []).forEach(function (name) { if (idx[norm(name)] !== undefined) cols[name] = idx[norm(name)]; });
    if (errors.length) return { errors: errors, rows: [] };
    var rows = [];
    for (var r = 1; r < sheet.rows.length; r++) {
      var cells = {};
      Object.keys(cols).forEach(function (n) { cells[n] = sheet.rows[r][cols[n]] || null; });
      rows.push({ row: sheet.rowNo[r], cells: cells });
    }
    return { errors: errors, rows: rows, where: where };
  }

  function numberCell(t, row, name, errors, allowZero) {
    var c = row.cells[name];
    if (!c) { errors.push(t.where + ", row " + row.row + ', column "' + name + '": the cell is empty. Enter a number.'); return null; }
    if (typeof c.v !== "number" || !isFinite(c.v)) { errors.push(t.where + ", row " + row.row + ', column "' + name + '" (cell ' + c.ref + "): " + JSON.stringify(String(c.v).slice(0, 30)) + " is not a number."); return null; }
    if (c.v < 0 || (!allowZero && c.v === 0)) { errors.push(t.where + ", row " + row.row + ', column "' + name + '" (cell ' + c.ref + "): " + c.v + (c.v < 0 ? " is negative." : " is zero; a baseline must be above zero.")); return null; }
    return c.v;
  }
  function branchCell(t, row, errors) {
    var c = row.cells["Branch"];
    if (!c || !String(c.v).trim()) { errors.push(t.where + ", row " + row.row + ': column "Branch" is empty.'); return null; }
    return String(c.v).trim().slice(0, 60);
  }

  function parseBaseline(fname, sheetName, sheet, pb) {
    var req = ["Branch"].concat(pb.metrics.map(function (m) { return m.column; }));
    var t = readTable(fname, sheetName, sheet, req, ["Region"]);
    if (t.errors.length) return { errors: t.errors };
    var errors = [], seen = {}, out = [];
    t.rows.forEach(function (r) {
      var name = branchCell(t, r, errors); if (!name) return;
      if (seen[norm(name)]) { errors.push(t.where + ", row " + r.row + ': branch "' + name + '" appears twice (first on row ' + seen[norm(name)] + ")."); return; }
      seen[norm(name)] = r.row;
      var vals = {};
      pb.metrics.forEach(function (m) { var v = numberCell(t, r, m.column, errors, false); if (v !== null) vals[m.key] = v; });
      out.push({ name: name, region: r.cells["Region"] ? String(r.cells["Region"].v).slice(0, 40) : "", vals: vals, row: r.row });
    });
    if (!out.length && !errors.length) errors.push(t.where + ": no branch rows found.");
    return { errors: errors, branches: out };
  }

  function parseMonthly(fname, sheetName, sheet, pb, source) {
    var metrics = pb.metrics.filter(function (m) { return m.source === source; });
    var req = ["Branch", "Month"].concat(source === "scorecard" ? [pb.jobs_column] : [], metrics.map(function (m) { return m.column; }));
    var t = readTable(fname, sheetName, sheet, req, []);
    if (t.errors.length) return { errors: t.errors };
    var errors = [], seen = {}, out = [];
    t.rows.forEach(function (r) {
      var name = branchCell(t, r, errors); if (!name) return;
      var mc = r.cells["Month"], month = monthOf(mc);
      if (!month) { errors.push(t.where + ", row " + r.row + ', column "Month"' + (mc ? " (cell " + mc.ref + "): " + JSON.stringify(String(mc.v).slice(0, 20)) : ": the cell is empty") + " is not a month. Use YYYY-MM, for example 2026-12."); return; }
      var key = norm(name) + "|" + month;
      if (seen[key]) { errors.push(t.where + ", row " + r.row + ': branch "' + name + '" has two rows for ' + month + " (first on row " + seen[key] + ")."); return; }
      seen[key] = r.row;
      var vals = {}, jobs = null;
      if (source === "scorecard") jobs = numberCell(t, r, pb.jobs_column, errors, true);
      metrics.forEach(function (m) { var v = numberCell(t, r, m.column, errors, true); if (v !== null) vals[m.key] = v; });
      out.push({ name: name, month: month, vals: vals, jobs: jobs, row: r.row });
    });
    if (!out.length && !errors.length) errors.push(t.where + ": no data rows found.");
    return { errors: errors, rows: out };
  }

  /* files: [{name, file}]. current: {baseline,scorecard,kpis} parsed parts (or null). Returns {errors, parts} */
  async function loadSet(files, current, pb) {
    var errors = [], found = {};
    for (var i = 0; i < files.length; i++) {
      var f = files[i], wb;
      try { wb = await window.XLSX_MINI.readWorkbook(f.file); }
      catch (e) { errors.push('"' + f.name + '" ' + (e && e.message ? e.message : "could not be read") + "."); continue; }
      var hit = null, names = Object.keys(wb);
      names.forEach(function (n) { var k = kindOfSheet(n); if (k && !hit) hit = { kind: k, sheet: n }; });
      if (!hit) { errors.push('"' + f.name + '": wrong sheet. This page needs a sheet named Baseline, Scorecard or KPIs. Sheets found: ' + (names.length ? names.map(function (n) { return '"' + n.slice(0, 40) + '"'; }).join(", ") : "none") + "."); continue; }
      if (found[hit.kind]) { errors.push('"' + f.name + '" is a second ' + KINDS[hit.kind] + ' file (the first is "' + found[hit.kind].name + '"). Upload one file of each kind.'); continue; }
      var parsed = hit.kind === "baseline" ? parseBaseline(f.name, hit.sheet, wb[hit.sheet], pb) : parseMonthly(f.name, hit.sheet, wb[hit.sheet], pb, hit.kind);
      if (parsed.errors.length) { Array.prototype.push.apply(errors, parsed.errors); continue; }
      parsed.file = f.name; found[hit.kind] = parsed;
    }
    if (errors.length) return { errors: errors };
    var parts = {};
    Object.keys(KINDS).forEach(function (k) { parts[k] = found[k] || (current && current[k]) || null; });
    Object.keys(KINDS).forEach(function (k) { if (!parts[k]) errors.push("No " + KINDS[k] + " file yet. Upload it with the others."); });
    if (errors.length) return { errors: errors };
    // Cross checks
    var known = {}, baseNames = parts.baseline.branches.map(function (b) { known[norm(b.name)] = b.name; return b.name; });
    var latest = {};
    ["scorecard", "kpis"].forEach(function (k) {
      var months = parts[k].rows.map(function (r) { return r.month; }).sort();
      latest[k] = months[months.length - 1];
    });
    if (latest.scorecard !== latest.kpis) {
      errors.push('Month mismatch: "' + parts.scorecard.file + '" ends at ' + latest.scorecard + ' but "' + parts.kpis.file + '" ends at ' + latest.kpis + ". Upload the scorecard and the KPI sheet for the same month together.");
      return { errors: errors };
    }
    ["scorecard", "kpis"].forEach(function (k) {
      var p = parts[k], have = {};
      p.rows.forEach(function (r) {
        if (!known[norm(r.name)]) { errors.push('"' + p.file + '", sheet "' + KINDS[k] + '", row ' + r.row + ': unknown branch "' + r.name + '". It is not in the Baseline file. Add it to the Baseline or remove the row.'); }
        else if (r.month === latest[k]) have[norm(r.name)] = true;
      });
      baseNames.forEach(function (n) {
        if (!have[norm(n)]) errors.push('"' + p.file + '", sheet "' + KINDS[k] + '": branch "' + n + '" has no row for ' + latest[k] + ".");
      });
    });
    if (errors.length) return { errors: errors };
    return { errors: [], parts: parts };
  }

  function statusOf(m, base, value) {
    var dev = (value - base) / base * 100;
    var worse = m.better === "higher" ? -dev : dev;
    return { dev: dev, worse: worse, status: worse >= m.red ? "red" : worse >= m.amber ? "amber" : "ok" };
  }

  function build(parts, pb) {
    var month = parts.scorecard.rows.reduce(function (a, r) { return r.month > a ? r.month : a; }, "");
    var known = {};
    parts.baseline.branches.forEach(function (b) { known[norm(b.name)] = b; });
    var branches = parts.baseline.branches.map(function (b) {
      var o = { name: b.name, region: b.region, metrics: {}, reds: [], ambers: [], jobs: null, months: [] };
      var sc = parts.scorecard.rows.filter(function (r) { return norm(r.name) === norm(b.name); }).sort(function (a, c) { return a.month < c.month ? -1 : 1; });
      var kp = parts.kpis.rows.filter(function (r) { return norm(r.name) === norm(b.name); }).sort(function (a, c) { return a.month < c.month ? -1 : 1; });
      var trend = pb.trend_months || 6;
      pb.metrics.forEach(function (m) {
        var rows = (m.source === "scorecard" ? sc : kp).filter(function (r) { return r.month <= month; });
        var cur = rows.filter(function (r) { return r.month === month; })[0];
        var s = statusOf(m, b.vals[m.key], cur.vals[m.key]);
        o.metrics[m.key] = { value: cur.vals[m.key], base: b.vals[m.key], dev: s.dev, worse: s.worse, status: s.status,
          series: rows.slice(-trend).map(function (r) { return { month: r.month, value: r.vals[m.key] }; }) };
        if (s.status === "red") o.reds.push(m.key); else if (s.status === "amber") o.ambers.push(m.key);
      });
      var cs = sc.filter(function (r) { return r.month === month; })[0];
      o.jobs = cs ? cs.jobs : null;
      o.jobsSeries = sc.filter(function (r) { return r.month <= month; }).slice(-(pb.trend_months || 6)).map(function (r) { return { month: r.month, value: r.jobs }; });
      return o;
    });
    return { month: month, branches: branches, files: { baseline: parts.baseline.file, scorecard: parts.scorecard.file, kpis: parts.kpis.file } };
  }

  function fmt(m, v) {
    var s = Number(v).toFixed(m.decimals || 0);
    return (m.prefix || "") + s + (m.unit || "");
  }
  function fmtDev(d) { var s = Math.abs(d).toFixed(1); return (d > 0 && Number(s) !== 0 ? "+" : d < 0 && Number(s) !== 0 ? "-" : "") + s + "%"; }

  window.BD_MODEL = { loadSet: loadSet, build: build, fmt: fmt, fmtDev: fmtDev, monthLabel: monthLabel, monthShort: monthShort, norm: norm };
})();
