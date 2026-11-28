(function () {
  "use strict";
  var D = window.BASIS_DATA;
  if (!D) {
    document.getElementById("main").insertAdjacentHTML("afterbegin", '<p class="banner">data.js failed to load. Run build_data.py (see README).</p>');
    return;
  }
  var S = D.summary, META = S.meta;
  var NODES = ["BUZI_SLR_RN", "GRYH_SLR_RN"];
  var COLOR = { BUZI_SLR_RN: "#7a3e9d", GRYH_SLR_RN: "#0b7a75" };
  var NEGC = [31, 95, 168], POSC = [184, 71, 10]; // #1f5fa8 negative, #b8470a positive
  var isMobile = function () { return window.innerWidth < 600; };
  function shortN(n) { return n.replace(/_SLR_RN$/, ""); }
  var MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  var NS = "http://www.w3.org/2000/svg";
  var MINUS = "\u2212";

  function isNum(x) { return typeof x === "number" && isFinite(x); }
  function fmt(x, d) { return Math.abs(x).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d }); }
  function sgn(x, d) { if (!isNum(x)) return "n/a"; return (x < 0 ? MINUS : x > 0 ? "+" : "") + "$" + fmt(x, d); }
  function usd(x, d) { if (!isNum(x)) return "n/a"; return (x < 0 ? MINUS : "") + "$" + fmt(x, d); }
  function pct(x, d) { return isNum(x) ? (x * 100).toFixed(d) + "%" : "n/a"; }
  function num(x, d) { return isNum(x) ? x.toLocaleString("en-US", { maximumFractionDigits: d }) : "n/a"; }
  function cls(x) { return !isNum(x) ? "" : x < 0 ? "neg" : x > 0 ? "pos" : ""; }
  function mlabel(k) { var p = k.split("-"); return MON[+p[1] - 1] + " " + p[0]; }
  function mshort(k) { var p = k.split("-"); return MON[+p[1] - 1] + " \u2019" + p[0].slice(2); }
  function el(tag, attrs, text) {
    var e = document.createElementNS(NS, tag);
    for (var k in attrs) e.setAttribute(k, attrs[k]);
    if (text != null) e.textContent = text;
    return e;
  }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  // A metric is shown only if present, numeric, and not withheld. Otherwise null -> "n/a" (never zero).
  function metric(w, key) { return w && !w.withheld_reason && isNum(w[key]) ? w[key] : null; }

  /* ---- cards ---- */
  var html = "";
  NODES.forEach(function (n) {
    var w = S.window[n];
    if (!w) return;
    var sw = metric(w, "solar_weighted_basis");
    html += '<article class="card" style="--c:' + COLOR[n] + '"><h3>' + n + "</h3>" +
      '<div class="big ' + cls(sw) + '">' + (sw == null ? "Withheld" : sgn(sw, 2)) + "</div>" +
      '<div class="biglabel">solar-weighted basis, $/MWh vs HB_WEST</div>';
    if (w.withheld_reason) html += '<p class="note">Metrics withheld: ' + esc(w.withheld_reason) + "</p>";
    html += "<dl>" +
      "<dt>Simple avg basis ($/MWh)</dt><dd>" + sgn(metric(w, "simple_avg_basis"), 2) + "</dd>" +
      "<dt>Node capture price ($/MWh)</dt><dd>" + usd(metric(w, "node_capture_price"), 2) + "</dd>" +
      "<dt>Hub capture price ($/MWh)</dt><dd>" + usd(metric(w, "hub_capture_price"), 2) + "</dd>" +
      "<dt>Basis impact, 12 mo ($)</dt><dd class=\"" + cls(metric(w, "basis_impact_usd")) + '">' + sgn(metric(w, "basis_impact_usd"), 0) + "</dd>" +
      "<dt>Negative-price share of MWh</dt><dd>" + pct(metric(w, "negative_price_exposure"), 1) + "</dd>" +
      '</dl><div class="cov">100 MW illustrative profile &middot; ' + num(w.generation_mwh, 0) + " MWh &middot; coverage " +
      pct(w.coverage, 2) + " (" + num(w.intervals_used, 0) + " / " + num(w.intervals_expected, 0) + " intervals)</div></article>";
  });
  var a = S.window[NODES[0]], b = S.window[NODES[1]];
  var ia = metric(a, "basis_impact_usd"), ib = metric(b, "basis_impact_usd");
  var gap = (ia != null && ib != null) ? ib - ia : null;
  var swa = metric(a, "solar_weighted_basis"), swb = metric(b, "solar_weighted_basis");
  var gapPer = (swa != null && swb != null) ? swb - swa : null;
  var gapCard = '<article class="card gap"><h3>Location gap</h3><div class="big ' + cls(gap) + '">' + (gap == null ? "Withheld" : sgn(gap, 0)) + "</div>" +
    '<div class="biglabel">GRYH basis impact minus BUZI basis impact, over 12 months, ' + (META.profile_ac_mw || 100) + ' MW hypothetical profile</div><dl>' +
    "<dt>Per MWh ($/MWh)</dt><dd>" + sgn(gapPer, 2) + "</dd>" +
    "<dt>Shared hypothetical MWh</dt><dd>" + (a && b ? num(Math.min(a.generation_mwh, b.generation_mwh), 0) : "n/a") + "</dd></dl>" +
    '<div class="cov">Identical profile, hub and intervals, so the gap is price basis only. Historical, not a forecast.</div></article>';
  document.getElementById("cards").innerHTML = gapCard + html;
  (function headline() {
    var h = document.getElementById("headline");
    if (!h) return;
    if (gapPer == null) { h.textContent = "Two West Texas solar nodes compared with " + META.hub + " (metrics withheld)"; return; }
    var hi = gapPer >= 0 ? NODES[1] : NODES[0], lo = gapPer >= 0 ? NODES[0] : NODES[1];
    h.textContent = shortN(hi) + " earned $" + fmt(gapPer, 2) + "/MWh " + (gapPer === 0 ? "the same as" : "more than") + " " + shortN(lo) + " at the same West Texas hub";
  })();

  /* ---- shared month list ---- */
  var seen = {};
  NODES.forEach(function (n) { Object.keys(S.monthly[n] || {}).forEach(function (k) { seen[k] = 1; }); });
  D.heatmap.forEach(function (r) { seen[r.month] = 1; });
  var mkeys = Object.keys(seen).sort();
  function isPartial(k) {
    return NODES.some(function (n) {
      var m = (S.monthly[n] || {})[k];
      if (!m) return false; var p = k.split('-'); var days = new Date(+p[0], +p[1], 0).getDate(); return m.intervals_expected < days * 96 - 8; // fewer intervals than a full calendar month (DST-tolerant)
    });
  }

  /* ---- monthly chart ---- */
  var monthlyVals = [];
  NODES.forEach(function (n) {
    mkeys.forEach(function (k) {
      var v = metric((S.monthly[n] || {})[k], "solar_weighted_basis");
      if (v != null) monthlyVals.push(v);
    });
  });
  function monthlyTitle(n, k, m, v, partial) {
    return n + " " + mlabel(k) + ": " + sgn(v, 2) + "/MWh solar-weighted; coverage " + m.intervals_used + "/" + m.intervals_expected + " intervals" + (partial ? " (partial month)" : "");
  }
  function niceScale() {
    var lo = Math.min(0, Math.min.apply(null, monthlyVals)), hi = Math.max(0, Math.max.apply(null, monthlyVals));
    var steps = [1, 2, 5, 10, 20, 50];
    var step = steps.filter(function (s) { return (hi - lo) / s <= 8; })[0] || 50;
    lo = Math.floor(lo / step) * step; hi = Math.ceil(hi / step) * step;
    if (hi === lo) hi = lo + step;
    return { lo: lo, hi: hi, step: step };
  }
  function monthlyChart() {
    var host = document.getElementById("monthly");
    host.innerHTML = "";
    if (!monthlyVals.length) { host.textContent = "No monthly data available."; return; }
    var sc = niceScale(), lo = sc.lo, hi = sc.hi, step = sc.step;
    var label = "Bar chart of monthly solar-weighted basis in dollars per megawatt-hour for BUZI_SLR_RN and GRYH_SLR_RN versus HB_WEST";
    var svg;
    if (isMobile()) {
      /* horizontal bars: months on the y axis, 1 viewBox unit = 1 css px so fonts stay >= 12px */
      var W = Math.max(300, host.clientWidth || window.innerWidth - 32), rowH = 34, bh = 12, T = 44, Lm = 62, Rm = 6, B = 26;
      var padL = 44, padR = 46, px0 = Lm + padL, pw = W - px0 - Rm - padR, H = T + rowH * mkeys.length + B;
      var xx = function (v) { return px0 + pw * (v - lo) / (hi - lo); };
      svg = el("svg", { viewBox: "0 0 " + W + " " + H, role: "img", "aria-label": label });
      svg.appendChild(el("title", {}, "Monthly solar-weighted basis ($/MWh), node minus HB_WEST"));
      NODES.forEach(function (n, j) {
        var lx = 4 + j * 100;
        svg.appendChild(el("rect", { x: lx, y: 8, width: 14, height: 14, fill: COLOR[n] }));
        svg.appendChild(el("text", { x: lx + 19, y: 20, "font-size": 14 }, shortN(n)));
      });
      svg.appendChild(el("text", { x: 4, y: 38, "font-size": 12 }, "$/MWh vs HB_WEST; positive = node above hub"));
      for (var t0 = lo; t0 <= hi + 1e-9; t0 += step) {
        svg.appendChild(el("line", { x1: xx(t0), x2: xx(t0), y1: T, y2: T + rowH * mkeys.length, stroke: t0 === 0 ? "#1b1f24" : "#e3e7ec", "stroke-width": t0 === 0 ? 1.8 : 1 }));
        svg.appendChild(el("text", { x: xx(t0), y: H - 8, "text-anchor": "middle", "font-size": 12 }, (t0 < 0 ? MINUS : t0 > 0 ? "+" : "") + Math.abs(t0)));
      }
      mkeys.forEach(function (k, i) {
        var top = T + i * rowH, partial = isPartial(k);
        svg.appendChild(el("text", { x: Lm, y: top + rowH / 2 + 4, "text-anchor": "end", "font-size": 12 }, mshort(k) + (partial ? "*" : "")));
        NODES.forEach(function (n, j) {
          var m = (S.monthly[n] || {})[k], y0 = top + 3 + j * (bh + 2);
          var v = metric(m, "solar_weighted_basis");
          if (v == null) {
            var na = el("text", { x: xx(0) + 4, y: y0 + 10, "font-size": 12 }, "n/a");
            na.appendChild(el("title", {}, n + " " + mlabel(k) + ": " + (m && m.withheld_reason ? "withheld: " + m.withheld_reason : "no data")));
            svg.appendChild(na);
            return;
          }
          var r = el("rect", { x: Math.min(xx(v), xx(0)), y: y0, width: Math.max(1, Math.abs(xx(v) - xx(0))), height: bh, fill: COLOR[n], opacity: partial ? 0.55 : 1 });
          if (partial) { r.setAttribute("stroke", COLOR[n]); r.setAttribute("stroke-dasharray", "4 2"); r.setAttribute("stroke-width", "1.5"); }
          r.appendChild(el("title", {}, monthlyTitle(n, k, m, v, partial)));
          svg.appendChild(r);
          svg.appendChild(el("text", { x: v >= 0 ? xx(v) + 4 : xx(v) - 4, y: y0 + 10.5, "text-anchor": v >= 0 ? "start" : "end", "font-size": 12 }, (v < 0 ? MINUS : "+") + Math.abs(v).toFixed(1)));
        });
      });
    } else {
      var W2 = 1000, H2 = 430, L = 64, R = 12, T2 = 44, B2 = 56, pw2 = W2 - L - R, ph = H2 - T2 - B2;
      var y = function (v) { return T2 + ph * (hi - v) / (hi - lo); };
      svg = el("svg", { viewBox: "0 0 " + W2 + " " + H2, role: "img", "aria-label": label });
      svg.appendChild(el("title", {}, "Monthly solar-weighted basis ($/MWh), node minus HB_WEST"));
      for (var t = lo; t <= hi + 1e-9; t += step) {
        svg.appendChild(el("line", { x1: L, x2: W2 - R, y1: y(t), y2: y(t), stroke: t === 0 ? "#1b1f24" : "#e3e7ec", "stroke-width": t === 0 ? 1.8 : 1 }));
        svg.appendChild(el("text", { x: L - 8, y: y(t) + 4, "text-anchor": "end", "font-size": 13 }, (t < 0 ? MINUS : t > 0 ? "+" : "") + Math.abs(t)));
      }
      svg.appendChild(el("text", { x: 14, y: T2 + ph / 2, "text-anchor": "middle", "font-size": 13, transform: "rotate(-90 14 " + (T2 + ph / 2) + ")" }, "Solar-weighted basis ($/MWh)"));
      var gw = pw2 / mkeys.length, bw = Math.min(26, gw * 0.38);
      mkeys.forEach(function (k, i) {
        var cx = L + gw * (i + 0.5), partial = isPartial(k);
        NODES.forEach(function (n, j) {
          var m = (S.monthly[n] || {})[k], x = cx + (j === 0 ? -bw - 1 : 1);
          var v = metric(m, "solar_weighted_basis");
          if (v == null) {
            var why = m && m.withheld_reason ? "withheld: " + m.withheld_reason : "no data";
            var na = el("text", { x: x + bw / 2, y: y(0) - 6, "text-anchor": "middle", "font-size": 11 }, "n/a");
            na.appendChild(el("title", {}, n + " " + mlabel(k) + ": " + why));
            svg.appendChild(na);
            return;
          }
          var r = el("rect", { x: x, y: Math.min(y(v), y(0)), width: bw, height: Math.max(1, Math.abs(y(v) - y(0))), fill: COLOR[n], opacity: partial ? 0.55 : 1 });
          if (partial) { r.setAttribute("stroke", COLOR[n]); r.setAttribute("stroke-dasharray", "4 2"); r.setAttribute("stroke-width", "1.5"); }
          r.appendChild(el("title", {}, monthlyTitle(n, k, m, v, partial)));
          svg.appendChild(r);
          svg.appendChild(el("text", { x: x + bw / 2, y: v >= 0 ? y(v) - 4 : y(v) + 13, "text-anchor": "middle", "font-size": 10.5 }, (v < 0 ? MINUS : "+") + Math.abs(v).toFixed(1)));
        });
        svg.appendChild(el("text", { x: cx, y: H2 - B2 + 20, "text-anchor": "middle", "font-size": 12.5 }, mshort(k) + (partial ? "*" : "")));
      });
      NODES.forEach(function (n, j) {
        var lx = L + j * 170;
        svg.appendChild(el("rect", { x: lx, y: 10, width: 14, height: 14, fill: COLOR[n] }));
        svg.appendChild(el("text", { x: lx + 20, y: 22, "font-size": 14 }, n));
      });
      svg.appendChild(el("text", { x: W2 - R, y: 22, "text-anchor": "end", "font-size": 12 }, "vs HB_WEST \u00b7 100 MW hypothetical profile \u00b7 positive = node above hub"));
    }
    host.appendChild(svg);
  }
  monthlyChart();
  document.getElementById("monthly-note").textContent =
    "* Partial month (faded, dashed bars): Nov 2025 covers 3 operating days (Nov 28\u201330); Nov 2026 covers Nov 1\u201327. Months with withheld or missing metrics show \u201cn/a\u201d, never zero.";

  /* ---- heatmap ---- */
  var heatByNode = {};
  D.heatmap.forEach(function (r) { (heatByNode[r.node] = heatByNode[r.node] || {})[r.month + "|" + r.hour] = r; });
  var absVals = D.heatmap.map(function (r) { return Math.abs(r.avg_basis); }).filter(isNum).sort(function (p, q) { return p - q; });
  var clip = absVals.length ? Math.max(5, Math.ceil(absVals[Math.floor(absVals.length * 0.97)] / 5) * 5) : 10; // shared by both nodes
  function mix(c1, c2, t) { return [0, 1, 2].map(function (i) { return Math.round(c1[i] + (c2[i] - c1[i]) * t); }); }
  function color(v) { // blue (#1f5fa8) - white - orange (#b8470a); colour-blind safe, same as legend/labels
    var t = Math.max(-1, Math.min(1, v / clip)), w = [255, 255, 255];
    return "rgb(" + (t < 0 ? mix(w, NEGC, -t) : mix(w, POSC, t)).join(",") + ")";
  }
  var heatNode = NODES[0];
  var tip = document.createElement("div");
  tip.className = "tip";
  document.body.appendChild(tip);
  function showTip(e, t) {
    tip.innerHTML = t; tip.style.display = "block";
    var x = e.clientX + 14;
    if (x + 250 > window.innerWidth) x = e.clientX - 250;
    tip.style.left = Math.max(4, x) + "px"; tip.style.top = (e.clientY + 14) + "px";
  }
  function hideTip() { tip.style.display = "none"; }
  function heatChart() {
    var host = document.getElementById("heat");
    host.innerHTML = "";
    var hm = heatByNode[heatNode] || {};
    var mob = isMobile();
    var W, L, R, T, B, cw, ch, H;
    if (mob) {
      W = Math.max(300, host.clientWidth || window.innerWidth - 32); L = 58; R = 4; T = 34; B = 8;
      cw = (W - L - R) / 24; ch = 24; H = T + mkeys.length * ch + B;
    } else {
      W = 1000; L = 60; R = 10; T = 30; B = 44; cw = (W - L - R) / mkeys.length; ch = 20; H = T + 24 * ch + B;
    }
    var svg = el("svg", { viewBox: "0 0 " + W + " " + H, role: "img", "aria-label": "Heatmap of average basis in dollars per megawatt-hour by month and hour of day for " + heatNode });
    svg.appendChild(el("title", {}, heatNode + ": average basis ($/MWh) vs HB_WEST by month and Central-time hour"));
    var defs = el("defs", {});
    var pat = el("pattern", { id: "nodata", width: 5, height: 5, patternUnits: "userSpaceOnUse", patternTransform: "rotate(45)" });
    pat.appendChild(el("rect", { width: 5, height: 5, fill: "#fff" }));
    pat.appendChild(el("line", { x1: 0, y1: 0, x2: 0, y2: 5, stroke: "#999", "stroke-width": 1.2 }));
    defs.appendChild(pat); svg.appendChild(defs);
    if (!mob) {
      svg.appendChild(el("text", { x: 12, y: T + 12 * ch, "text-anchor": "middle", "font-size": 12, transform: "rotate(-90 12 " + (T + 12 * ch) + ")" }, "Hour of day, Central time"));
      svg.appendChild(el("text", { x: L, y: 18, "font-size": 13, "font-weight": "600" }, heatNode + " \u2013 average basis vs HB_WEST ($/MWh)"));
    } else {
      svg.appendChild(el("text", { x: L, y: 12, "font-size": 12 }, "Hour of day, Central time"));
    }
    function cell(rect, r, k, h) {
      var swt = isNum(r.solar_weighted_basis) ? sgn(r.solar_weighted_basis, 2) + "/MWh" : "n/a (no solar output)";
      rect.appendChild(el("title", {}, heatNode + " \u00b7 " + mlabel(k) + ", hour " + h + ":00 CT\nAvg basis " + sgn(r.avg_basis, 2) + "/MWh\nSolar-weighted basis " + swt + "\nIntervals " + r.intervals));
      var tt = "<strong>" + heatNode + "</strong><br>" + mlabel(k) + ", hour " + h + ":00 CT<br>Avg basis: " + sgn(r.avg_basis, 2) + "/MWh<br>Solar-weighted: " + swt + "<br>Intervals: " + r.intervals;
      rect.addEventListener("mousemove", function (e) { showTip(e, tt); });
      rect.addEventListener("mouseleave", hideTip);
      rect.addEventListener("click", function (e) { showTip(e, tt); });
    }
    for (var h = 0; h < 24; h++) {
      if (h % 3 === 0) {
        if (mob) svg.appendChild(el("text", { x: L + h * cw, y: T - 4, "text-anchor": "start", "font-size": 12 }, String(h)));
        else svg.appendChild(el("text", { x: L - 6, y: T + h * ch + 14, "text-anchor": "end", "font-size": 12 }, String(h)));
      }
      mkeys.forEach(function (k, i) {
        var r = hm[k + "|" + h];
        var x = mob ? L + h * cw : L + i * cw, yy = mob ? T + i * ch : T + h * ch;
        if (!r || !isNum(r.avg_basis)) {
          var g = el("rect", { x: x, y: yy, width: cw - 1, height: ch - 1, fill: "url(#nodata)" });
          g.appendChild(el("title", {}, mlabel(k) + ", hour " + h + ": no data"));
          svg.appendChild(g);
          return;
        }
        var rect = el("rect", { x: x, y: yy, width: cw - 1, height: ch - 1, fill: color(r.avg_basis) });
        cell(rect, r, k, h);
        svg.appendChild(rect);
      });
    }
    mkeys.forEach(function (k, i) {
      var p = k.split("-");
      if (mob) {
        svg.appendChild(el("text", { x: L - 6, y: T + i * ch + 16, "text-anchor": "end", "font-size": 12 }, MON[+p[1] - 1] + " \u2019" + p[0].slice(2)));
      } else {
        var tx = L + (i + 0.5) * cw, ty = T + 24 * ch + 16;
        svg.appendChild(el("text", { x: tx, y: ty, "text-anchor": "middle", "font-size": 12 }, MON[+p[1] - 1]));
        if (i === 0 || p[1] === "01") svg.appendChild(el("text", { x: tx, y: ty + 15, "text-anchor": "middle", "font-size": 11 }, p[0]));
      }
    });
    host.appendChild(svg);
  }
  document.getElementById("heat-legend").innerHTML =
    '<div class="lgcol"><div class="lgrow">' +
    '<span class="bar" style="background:linear-gradient(90deg,' + color(-clip) + "," + color(0) + "," + color(clip) + ')"></span></div>' +
    '<div class="ticks" aria-hidden="true"><span style="left:0">' + MINUS + clip + '</span><span style="left:50%">0</span><span style="left:100%">+' + clip + '</span></div>' +
    '<div>Average basis, $/MWh. Blue: node below hub. Orange: node above hub. Beyond \u00b1$' + clip + '/MWh uses the end color (97th-percentile clip, same scale for both nodes).</div></div>' +
    '<div class="lgrow"><span class="nodata" aria-hidden="true"></span><span>No data / withheld hour</span></div>';
  var tg = document.getElementById("heat-toggle");
  NODES.forEach(function (n) {
    var bt = document.createElement("button");
    bt.type = "button"; bt.textContent = n;
    bt.setAttribute("aria-pressed", n === heatNode ? "true" : "false");
    bt.addEventListener("click", function () {
      heatNode = n;
      Array.prototype.forEach.call(tg.children, function (c) { c.setAttribute("aria-pressed", c.textContent === n ? "true" : "false"); });
      hideTip(); heatChart();
    });
    tg.appendChild(bt);
  });
  heatChart();
  document.addEventListener("scroll", hideTip, { passive: true });
  var lastMobile = isMobile();
  window.addEventListener("resize", function () {
    var m = isMobile();
    if (m !== lastMobile) { lastMobile = m; hideTip(); monthlyChart(); heatChart(); }
  });

  /* ---- comparison table ---- */
  var rows = [
    ["Solar-weighted basis ($/MWh)", function (w) { return sgn(metric(w, "solar_weighted_basis"), 2); }, "solar_weighted_basis", 2],
    ["Simple avg basis ($/MWh)", function (w) { return sgn(metric(w, "simple_avg_basis"), 2); }, "simple_avg_basis", 2],
    ["Node capture price ($/MWh)", function (w) { return usd(metric(w, "node_capture_price"), 2); }, "node_capture_price", 2],
    ["Hub capture price, HB_WEST ($/MWh)", function (w) { return usd(metric(w, "hub_capture_price"), 2); }, null, 0],
    ["Basis impact, 12 months ($)", function (w) { return sgn(metric(w, "basis_impact_usd"), 0); }, "basis_impact_usd", 0],
    ["Negative-price share of MWh", function (w) { return pct(metric(w, "negative_price_exposure"), 1); }, "negative_price_exposure", -1],
    ["Hypothetical generation (MWh)", function (w) { return num(w.generation_mwh, 0); }, null, 0],
    ["Coverage (used / expected intervals)", function (w) { return pct(w.coverage, 2) + " (" + num(w.intervals_used, 0) + " / " + num(w.intervals_expected, 0) + ")"; }, null, 0],
    ["Withheld reason", function (w) { return w.withheld_reason ? esc(w.withheld_reason) : "none"; }, null, 0]
  ];
  var th = '<caption class="note" style="text-align:left;caption-side:top">Nov 28, 2025 \u2013 Nov 27, 2026 vs HB_WEST, 100 MW hypothetical clear-sky profile. Historical, not a forecast.</caption><thead><tr><th scope="col">Metric</th>';
  NODES.forEach(function (n) { th += '<th scope="col" style="color:' + COLOR[n] + '">' + n + "</th>"; });
  th += '<th scope="col">GRYH ' + MINUS + " BUZI</th></tr></thead><tbody>";
  rows.forEach(function (r) {
    th += '<tr><th scope="row" style="font-weight:500;text-align:left">' + r[0] + "</th>";
    NODES.forEach(function (n) { th += "<td>" + (S.window[n] ? r[1](S.window[n]) : "n/a") + "</td>"; });
    var d = "";
    if (r[2]) {
      var x = metric(a, r[2]), y2 = metric(b, r[2]);
      if (x != null && y2 != null) {
        var df = y2 - x;
        d = r[3] === -1 ? (df < 0 ? MINUS : "+") + Math.abs(df * 100).toFixed(1) + " pts" : sgn(df, r[3]);
      }
    }
    th += "<td>" + d + "</td></tr>";
  });
  document.getElementById("cmp").innerHTML = th + "</tbody>";

  /* ---- footer ---- */
  document.getElementById("footer").innerHTML =
    '<p><a href="https://github.com/harrisoncho92/ercot-basis-explorer">GitHub repository</a> (placeholder link) &middot; ERCOT data terms of use apply separately from the code.</p>' +
    "<p>Data version: calc_version " + esc(META.calc_version) + " &middot; profile " + esc(META.profile_id) + " (" + META.profile_ac_mw + " MW AC) &middot; hub " + esc(META.hub) +
    " &middot; operating days " + esc(META.window_operating_days[0]) + " to " + esc(META.window_operating_days[1]) +
    " &middot; intervals used " + num(META.intervals_common, 0) + " / expected " + num(META.intervals_expected, 0) + " (common to both nodes, hub and profile)</p>" +
    "<p>Built by Harrison Cho.</p>";
})();
