/* Case study page (insights.html). Presentation only: every number comes from data.js
   (summary.window, summary.monthly, heatmap). The browser subtracts the two nodes, sums months,
   takes interval-weighted means of exported month x hour averages, and formats. */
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
  var INK = "#121722", INK2 = "#3c4554", MUTEDC = "#5b6472", GRID = "#e4e6ea", OTHER = "#8a929e";
  var WINTER = { "11": 1, "12": 1, "01": 1 };
  var MW = META.profile_ac_mw || 100;
  var HUB = META.hub || "HB_WEST";
  var isMobile = function () { return window.innerWidth < 600; };
  function shortN(n) { return n.replace(/_SLR_RN$/, ""); }
  var MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  var MONL = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  var NS = "http://www.w3.org/2000/svg";
  var MINUS = "\u2212", NDASH = "\u2013";

  function isNum(x) { return typeof x === "number" && isFinite(x); }
  function fmt(x, d) { return Math.abs(x).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d }); }
  function sgn(x, d) { if (!isNum(x)) return "n/a"; return (x < 0 ? MINUS + "\u2060" : x > 0 ? "+\u2060" : "") + "$" + fmt(x, d); }
  function usd(x, d) { if (!isNum(x)) return "n/a"; return (x < 0 ? MINUS + "\u2060" : "") + "$" + fmt(x, d); }
  function pct(x, d) { return isNum(x) ? (x * 100).toFixed(d) + "%" : "n/a"; }
  function num(x, d) { return isNum(x) ? x.toLocaleString("en-US", { maximumFractionDigits: d }) : "n/a"; }
  function kusd(x) { return isNum(x) ? (x < 0 ? MINUS : "") + "$" + fmt(x / 1000, Math.abs(x) < 10000 ? 1 : 0) + "K" : "n/a"; }
  function k1(x) { return isNum(x) ? (x < 0 ? MINUS + "\u2060" : "") + "$" + fmt(x / 1000, 1) + "K" : "n/a"; }
  function musd(x) { return isNum(x) ? (x < 0 ? MINUS : "") + "$" + fmt(x / 1e6, 2) + "M" : "n/a"; }
  function cls(x) { return !isNum(x) ? "" : x < 0 ? "neg" : x > 0 ? "pos" : ""; }
  function mlabel(k) { var p = k.split("-"); return MON[+p[1] - 1] + " " + p[0]; }
  function mlong(k) { var p = k.split("-"); return MONL[+p[1] - 1] + " " + p[0]; }
  function mshort(k) { var p = k.split("-"); return MON[+p[1] - 1] + " \u2019" + p[0].slice(2); }
  function hr(h) { h = ((h % 24) + 24) % 24; var a = h % 12 || 12; return a + (h < 12 ? "\u00a0am" : "\u00a0pm"); }
  function hrRange(h) { var a = hr(h), b = hr(h + 1); var sa = a.slice(-2), sb = b.slice(-2); return (sa === sb ? a.slice(0, -3) : a) + NDASH + "\u2060" + b; }
  function el(tag, attrs, text) {
    var e = document.createElementNS(NS, tag);
    for (var k in attrs) e.setAttribute(k, attrs[k]);
    if (text != null) e.textContent = text;
    return e;
  }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  // A metric is shown only if present, numeric, and not withheld. Otherwise null -> "n/a" (never zero).
  function metric(w, key) { return w && !w.withheld_reason && isNum(w[key]) ? w[key] : null; }
  function setText(id, t) { var e = document.getElementById(id); if (e) e.textContent = t; }
  function setHTML(id, t) { var e = document.getElementById(id); if (e) e.innerHTML = t; }
  function hostW(host) { return Math.max(300, Math.round(host.clientWidth || (window.innerWidth - 40))); }

  var A = NODES[0], B = NODES[1], a = S.window[A], b = S.window[B];

  /* =================== derived story numbers (display arithmetic only) =================== */
  var st = {};
  st.swa = metric(a, "solar_weighted_basis"); st.swb = metric(b, "solar_weighted_basis");
  st.ia = metric(a, "basis_impact_usd"); st.ib = metric(b, "basis_impact_usd");
  st.gapPer = st.swa != null && st.swb != null ? st.swb - st.swa : null;            // $/MWh
  st.gapUsd = st.ia != null && st.ib != null ? st.ib - st.ia : null;                // $ over window, 100 MW profile
  st.gapPerMW = st.gapUsd != null ? st.gapUsd / MW : null;                         // $ per MW over window
  st.capA = metric(a, "node_capture_price"); st.capB = metric(b, "node_capture_price"); st.capHub = metric(a, "hub_capture_price");

  // shared month list
  var seen = {};
  NODES.forEach(function (n) { Object.keys(S.monthly[n] || {}).forEach(function (k) { seen[k] = 1; }); });
  D.heatmap.forEach(function (r) { seen[r.month] = 1; });
  var mkeys = Object.keys(seen).sort();
  function isPartial(k) {
    return NODES.some(function (n) {
      var m = (S.monthly[n] || {})[k];
      if (!m) return false; var p = k.split("-"); var days = new Date(+p[0], +p[1], 0).getDate(); return m.intervals_expected < days * 96 - 8; // DST-tolerant
    });
  }
  // monthly gap rows
  var months = mkeys.map(function (k) {
    var ma = (S.monthly[A] || {})[k], mb = (S.monthly[B] || {})[k];
    var va = metric(ma, "solar_weighted_basis"), vb = metric(mb, "solar_weighted_basis");
    var da = metric(ma, "basis_impact_usd"), db = metric(mb, "basis_impact_usd");
    var g = ma && isNum(ma.generation_mwh) ? ma.generation_mwh : null;
    return { k: k, partial: isPartial(k), winter: !!WINTER[k.split("-")[1]], swa: va, swb: vb,
      gapPer: va != null && vb != null ? vb - va : null, gapUsd: da != null && db != null ? db - da : null, gen: g };
  });
  var full = months.filter(function (m) { return m.gapUsd != null && m.gen != null; });
  st.nMonths = months.filter(function (m) { return m.gapPer != null; }).length;
  st.nAhead = months.filter(function (m) { return m.gapPer != null && m.gapPer > 0; }).length;
  st.nPartial = months.filter(function (m) { return m.partial; }).length;
  var sumGap = 0, sumGen = 0, winGap = 0, winGen = 0;
  full.forEach(function (m) { sumGap += m.gapUsd; sumGen += m.gen; if (m.winter) { winGap += m.gapUsd; winGen += m.gen; } });
  st.winGapShare = full.length && sumGap ? winGap / sumGap : null;
  st.winGenShare = full.length && sumGen ? winGen / sumGen : null;
  st.winGap = full.length ? winGap : null;
  st.topMonth = full.slice().sort(function (p, q) { return q.gapUsd - p.gapUsd; })[0] || null;
  st.lowMonth = months.filter(function (m) { return m.gapPer != null; }).sort(function (p, q) { return p.gapPer - q.gapPer; })[0] || null;
  st.worstA = months.filter(function (m) { return m.swa != null; }).sort(function (p, q) { return p.swa - q.swa; })[0] || null;
  st.aBelow = months.filter(function (m) { return m.swa != null && m.swa < 0; }).length;
  st.bAbove = months.filter(function (m) { return m.swb != null && m.swb > 0; }).length;

  // hour-of-day: interval-weighted means of the exported month x hour averages
  var hours = [];
  (function () {
    var acc = {};
    D.heatmap.forEach(function (r) {
      if (!isNum(r.avg_basis) || !isNum(r.intervals)) return;
      var o = acc[r.hour] = acc[r.hour] || { s: {}, i: {}, g: {}, sw: {} };
      o.s[r.node] = (o.s[r.node] || 0) + r.avg_basis * r.intervals;
      o.i[r.node] = (o.i[r.node] || 0) + r.intervals;
      if (isNum(r.generation_mwh)) o.g[r.node] = (o.g[r.node] || 0) + r.generation_mwh;
      if (isNum(r.solar_weighted_basis) && isNum(r.generation_mwh)) o.sw[r.node] = (o.sw[r.node] || 0) + r.solar_weighted_basis * r.generation_mwh;
    });
    for (var h = 0; h < 24; h++) {
      var o = acc[h];
      if (!o || !o.i[A] || !o.i[B]) { hours.push({ h: h, gap: null }); continue; }
      var avA = o.s[A] / o.i[A], avB = o.s[B] / o.i[B], gen = o.g[A] || 0;
      var swA = gen > 0 ? o.sw[A] / gen : null, swB = gen > 0 && o.g[B] > 0 ? o.sw[B] / o.g[B] : null;
      hours.push({ h: h, avA: avA, avB: avB, gap: avB - avA, gen: gen, iv: Math.min(o.i[A], o.i[B]), swGap: swA != null && swB != null ? swB - swA : null });
    }
  })();
  var hv = hours.filter(function (o) { return o.gap != null; });
  var night = hv.filter(function (o) { return o.gen === 0; });
  var nIv = 0, nSum = 0; night.forEach(function (o) { nIv += o.iv; nSum += o.gap * o.iv; });
  st.nightGap = nIv ? nSum / nIv : null;
  st.nightHours = night.map(function (o) { return o.h; });
  st.hMax = hv.slice().sort(function (p, q) { return q.gap - p.gap; })[0] || null;
  st.hMin = hv.slice().sort(function (p, q) { return p.gap - q.gap; })[0] || null;
  st.nightRatio = st.nightGap != null && st.gapPer ? st.nightGap / st.gapPer : null;

  /* =================== lead =================== */
  var ok = st.gapPer != null && st.gapUsd != null;
  var dates = META.window_operating_days || [];
  function dayLabel(d) { return new Date(d + 'T00:00:00Z').toLocaleDateString('en-US', {month:'short', day:'numeric', year:'numeric', timeZone:'UTC'}); }
  var windowLabel = dates.length === 2 ? dates.map(dayLabel).join(' – ') : 'this price window';
  var fullMonths = months.filter(function(m){return !m.partial && m.gapPer != null;});
  var fullAhead = fullMonths.filter(function(m){return m.gapPer > 0;}).length;
  var partialMonths = months.filter(function(m){return m.partial;});
  var partialAhead = partialMonths.filter(function(m){return m.gapPer != null && m.gapPer > 0;}).length;
  var partialLabel = partialMonths.map(function(m){
    var first = m.k + '-01', next = new Date(first + 'T00:00:00Z');
    next.setUTCMonth(next.getUTCMonth()+1); next.setUTCDate(0);
    var a = Math.max(Date.parse(first),Date.parse(dates[0])), b=Math.min(+next,Date.parse(dates[1]));
    var days= Math.round((b-a)/86400000)+1;
    return mlabel(m.k) + (Number.isFinite(days) ? ': '+days+' days' : '');
  }).join(', ');
  var monthStory = fullAhead === fullMonths.length && fullAhead ? 'every full month ('+fullAhead+' of '+fullMonths.length+')' : fullAhead+' of '+fullMonths.length+' full months';
  if (partialAhead === partialMonths.length && partialAhead) monthStory += ', plus '+(partialAhead === 2 ? 'both' : partialAhead)+' partial months ('+partialLabel+')';
  setHTML('case-meta', esc(windowLabel) + ' · West hub (' + esc(HUB) + ') · <a href="#method">Method &amp; caveats</a>');
  setText('case-partial', partialLabel ? 'Partial months: '+partialLabel+'. Compare those bars with care.' : 'Compare monthly bars over their labelled windows.');

  (function lead() {
    if (!ok) {
      setText("answer", "The data file withholds at least one headline metric for this window, so no gap is computed. See the table below for the reason.");
      return;
    }
    var hi = st.gapPer >= 0 ? B : A, lo = st.gapPer >= 0 ? A : B;
    setHTML("answer", "<strong>" + shortN(hi) + " earned $" + fmt(st.gapPer, 2) + "/MWh more than " + shortN(lo) + "</strong>: " + musd(st.gapUsd) + " over " + esc(windowLabel) + " for a hypothetical " + num(MW, 0) + " MW plant.");
    setHTML('case-glance', '<li>'+shortN(hi)+' earned $'+fmt(st.gapPer,2)+'/MWh more than '+shortN(lo)+': '+musd(st.gapUsd)+' over '+esc(windowLabel)+' for the hypothetical '+num(MW,0)+' MW profile.</li><li>'+shortN(B)+' led in '+esc(monthStory)+'; winter accounted for '+pct(st.winGapShare,0)+' of the gap on '+pct(st.winGenShare,0)+' of solar output.</li><li>A hub-settled hedge leaves this price gap with the project.</li>');
    setHTML("leadstats",
      '<div><b>$' + fmt(st.gapPer, 2) + '<small>/MWh</small></b><span>gap, solar-weighted</span></div>' +
      '<div><b>' + musd(st.gapUsd) + '</b><span>over ' + esc(windowLabel) + ' · ' + num(MW, 0) + ' MW profile</span></div>' +
      '<div><b>' + k1(st.gapPerMW) + '</b><span>per MW-year</span></div>' +
      '<div><b>' + fullAhead + ' of ' + fullMonths.length + '</b><span>full months ' + shortN(hi) + ' was ahead</span></div>');
  })();

  /* lead figure: number line of solar-weighted basis vs hub */
  function leadLine() {
    var host = document.getElementById("leadline");
    if (!host || !ok) { if (host) host.innerHTML = ""; return; }
    host.innerHTML = "";
    var W = hostW(host), mob = W < 560, H = mob ? 146 : 128;
    var lo = Math.min(0, st.swa, st.swb), hi = Math.max(0, st.swa, st.swb), pad = (hi - lo) * 0.18;
    lo -= pad; hi += pad;
    var L = 14, R = 14, x = function (v) { return L + (W - L - R) * (v - lo) / (hi - lo); };
    var yAxis = mob ? 84 : 80;
    var svg = el("svg", { viewBox: "0 0 " + W + " " + H, role: "img",
      "aria-label": "Number line of solar-weighted basis versus " + HUB + ": " + shortN(A) + " " + sgn(st.swa, 2) + " per MWh, " + shortN(B) + " " + sgn(st.swb, 2) + " per MWh, a gap of $" + fmt(st.gapPer, 2) + " per MWh." });
    // axis + ticks
    svg.appendChild(el("line", { x1: L, x2: W - R, y1: yAxis, y2: yAxis, stroke: "#cdd2d9", "stroke-width": 2 }));
    var step = (hi - lo) > 8 ? 2 : 1;
    for (var t = Math.ceil(lo / step) * step; t <= hi; t += step) {
      if (t === 0) continue;
      svg.appendChild(el("line", { x1: x(t), x2: x(t), y1: yAxis - 4, y2: yAxis + 4, stroke: "#cdd2d9", "stroke-width": 1.5 }));
      if (!mob || t % (step * 2) === 0) svg.appendChild(el("text", { x: x(t), y: yAxis + 20, "text-anchor": "middle", "font-size": 12, fill: MUTEDC }, (t < 0 ? MINUS : "+") + "$" + Math.abs(t)));
    }
    // hub
    svg.appendChild(el("line", { x1: x(0), x2: x(0), y1: yAxis - 18, y2: yAxis + 10, stroke: INK, "stroke-width": 2 }));
    svg.appendChild(el("text", { x: x(0), y: yAxis + 26, "text-anchor": "middle", "font-size": 13, "font-weight": 700 }, HUB + " = $0"));
    // gap bracket
    var xa = x(st.swa), xb = x(st.swb), yb = yAxis - 34;
    svg.appendChild(el("path", { d: "M" + xa + " " + (yb + 8) + " V" + yb + " H" + xb + " V" + (yb + 8), fill: "none", stroke: INK, "stroke-width": 1.5 }));
    svg.appendChild(el("text", { x: (xa + xb) / 2, y: yb - 10, "text-anchor": "middle", "font-size": mob ? 15 : 17, "font-weight": 750 }, "$" + fmt(st.gapPer, 2) + "/MWh apart"));
    // dots + labels
    [[A, st.swa], [B, st.swb]].forEach(function (p) {
      var cx = x(p[1]), left = p[1] < 0;
      svg.appendChild(el("circle", { cx: cx, cy: yAxis, r: 9, fill: COLOR[p[0]], stroke: "#fff", "stroke-width": 3 }));
      var tx = el("text", { x: cx + (left ? -14 : 14), y: yAxis + (mob ? 46 : 5), "text-anchor": mob ? (left ? "start" : "end") : (left ? "end" : "start"), "font-size": 14, "font-weight": 700, fill: COLOR[p[0]] });
      if (mob) tx.setAttribute("x", cx + (left ? -9 : 9));
      tx.textContent = shortN(p[0]) + " " + sgn(p[1], 2);
      svg.appendChild(tx);
    });
    host.appendChild(svg);
  }
  setText("leadcap", ok ? "Solar-weighted basis vs " + HUB + ", $/MWh, " + windowLabel + ". Right of the black line = the node earned more than the hub. Solar capture price: " +
    shortN(B) + " " + usd(st.capB, 2) + ", " + HUB + " " + usd(st.capHub, 2) + ", " + shortN(A) + " " + usd(st.capA, 2) + " per MWh." : "");

  /* =================== findings =================== */
  (function insights() {
    if (!ok) { setText("txt-i1", "Insights need both nodes\u2019 full-window metrics; at least one is withheld in this data build."); return; }
    setText("big-i1", fullAhead + " of " + fullMonths.length);
    setText("h-i1", shortN(B) + " out-earned " + shortN(A) + " in " + monthStory);
    setText("txt-i1", "Both use the same hypothetical solar profile. " + shortN(A) + " sat below " + HUB + " in " + fullMonths.filter(function(m){return m.swa < 0;}).length + " of " + fullMonths.length + " full months, worst in " +
      (st.worstA ? mlong(st.worstA.k) + " at " + sgn(st.worstA.swa, 2) + "/MWh" : "n/a") + "; " + shortN(B) + " was above it in " + fullMonths.filter(function(m){return m.swb > 0;}).length + " full months.");
    if (st.winGapShare != null) {
      setText("big-i2", pct(st.winGapShare, 0));
      setText("h-i2", "Winter carried " + pct(st.winGapShare, 0) + " of the gap on " + pct(st.winGenShare, 0) + " of the MWh");
      setText("txt-i2", "November to January made " + pct(st.winGenShare, 0) + " of the plant\u2019s solar output but " + kusd(st.winGap) + " of the " + musd(sumGap) + " gap." +
        (st.topMonth ? " " + mlong(st.topMonth.k) + " alone was " + kusd(st.topMonth.gapUsd) + "." : ""));
    }
    if (st.nightGap != null && st.nightRatio != null) {
      setText("big-i3", st.nightRatio.toFixed(1) + "\u00d7");
      setText("h-i3", "After sunset the gap is " + st.nightRatio.toFixed(1) + "\u00d7 wider: it matters if you add a battery");
      setText("txt-i3", "Solar doesn’t produce then, so this matters for storage or for power bought back at night. The price gap averaged $" + fmt(st.nightGap, 2) + "/MWh versus the $" + fmt(st.gapPer, 2) + " the solar output saw. It peaked at $" +
        fmt(st.hMax.gap, 2) + " in the " + hrRange(st.hMax.h) + " hour and narrowed to $" + fmt(st.hMin.gap, 2) + " at " + hrRange(st.hMin.h) + ", around the solar peak.");
    }
    setText("big-i4", k1(st.ia / MW) + " vs " + (st.ib > 0 ? "+" : "") + k1(st.ib / MW));
    setText("txt-i4", "Per MW on this profile over " + windowLabel + ", " + shortN(A) + "\u2019s basis cost about " + k1(-st.ia / MW).replace(MINUS + "\u2060", "") + " versus " + HUB + "; " + shortN(B) + "\u2019s added about " + k1(st.ib / MW) +
      ". With a hub-settled contract, that difference stays with the project: " + k1(st.gapPerMW) + " per MW apart.");
  })();

  /* =================== chart 1: monthly basis, both nodes =================== */
  var monthlyVals = [];
  months.forEach(function (m) { if (m.swa != null) monthlyVals.push(m.swa); if (m.swb != null) monthlyVals.push(m.swb); });
  function monthlyTitle(n, k, m, v, partial) {
    return n + " " + mlabel(k) + ": " + sgn(v, 2) + "/MWh solar-weighted; coverage " + m.intervals_used + "/" + m.intervals_expected + " intervals" + (partial ? " (partial month)" : "");
  }
  function niceScale(vals) {
    var lo = Math.min(0, Math.min.apply(null, vals)), hi = Math.max(0, Math.max.apply(null, vals));
    var steps = [1, 2, 5, 10, 20, 50, 100, 200, 500];
    var step = steps.filter(function (s) { return (hi - lo) / s <= 8; })[0] || 500;
    lo = Math.floor(lo / step) * step; hi = Math.ceil(hi / step) * step;
    if (hi === lo) hi = lo + step;
    return { lo: lo, hi: hi, step: step };
  }
  function monthlyChart() {
    var host = document.getElementById("monthly");
    host.innerHTML = "";
    if (!monthlyVals.length) { host.textContent = "No monthly data available."; return; }
    var sc = niceScale(monthlyVals), lo = sc.lo, hi = sc.hi, step = sc.step;
    var label = "Bar chart of monthly solar-weighted basis in dollars per megawatt-hour for " + A + " and " + B + " versus " + HUB + ". " + (document.getElementById("h-i1").textContent || "");
    var svg;
    if (isMobile()) {
      var W = hostW(host), rowH = 34, bh = 12, T = 44, Lm = 62, Rm = 6, B0 = 26;
      var padL = 44, padR = 46, px0 = Lm + padL, pw = W - px0 - Rm - padR, H = T + rowH * mkeys.length + B0;
      var xx = function (v) { return px0 + pw * (v - lo) / (hi - lo); };
      svg = el("svg", { viewBox: "0 0 " + W + " " + H, role: "img", "aria-label": label });
      NODES.forEach(function (n, j) {
        var lx = 4 + j * 100;
        svg.appendChild(el("rect", { x: lx, y: 8, width: 14, height: 14, fill: COLOR[n] }));
        svg.appendChild(el("text", { x: lx + 19, y: 20, "font-size": 14 }, shortN(n)));
      });
      svg.appendChild(el("text", { x: 4, y: 38, "font-size": 12, fill: MUTEDC }, "$/MWh vs " + HUB + "; positive = node above hub"));
      for (var t0 = lo; t0 <= hi + 1e-9; t0 += step) {
        svg.appendChild(el("line", { x1: xx(t0), x2: xx(t0), y1: T, y2: T + rowH * mkeys.length, stroke: t0 === 0 ? INK : GRID, "stroke-width": t0 === 0 ? 1.8 : 1 }));
        svg.appendChild(el("text", { x: xx(t0), y: H - 8, "text-anchor": "middle", "font-size": 12, fill: MUTEDC }, (t0 < 0 ? MINUS : t0 > 0 ? "+" : "") + Math.abs(t0)));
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
      for (var t = lo; t <= hi + 1e-9; t += step) {
        svg.appendChild(el("line", { x1: L, x2: W2 - R, y1: y(t), y2: y(t), stroke: t === 0 ? INK : GRID, "stroke-width": t === 0 ? 1.8 : 1 }));
        svg.appendChild(el("text", { x: L - 8, y: y(t) + 4, "text-anchor": "end", "font-size": 13, fill: MUTEDC }, (t < 0 ? MINUS : t > 0 ? "+" : "") + Math.abs(t)));
      }
      svg.appendChild(el("text", { x: 14, y: T2 + ph / 2, "text-anchor": "middle", "font-size": 13, fill: MUTEDC, transform: "rotate(-90 14 " + (T2 + ph / 2) + ")" }, "Solar-weighted basis ($/MWh)"));
      var gw = pw2 / mkeys.length, bw = Math.min(26, gw * 0.38);
      mkeys.forEach(function (k, i) {
        var cx = L + gw * (i + 0.5), partial = isPartial(k);
        NODES.forEach(function (n, j) {
          var m = (S.monthly[n] || {})[k], x = cx + (j === 0 ? -bw - 1 : 1);
          var v = metric(m, "solar_weighted_basis");
          if (v == null) {
            var why = m && m.withheld_reason ? "withheld: " + m.withheld_reason : "no data";
            var na = el("text", { x: x + bw / 2, y: y(0) - 6, "text-anchor": "middle", "font-size": 12 }, "n/a");
            na.appendChild(el("title", {}, n + " " + mlabel(k) + ": " + why));
            svg.appendChild(na);
            return;
          }
          var r = el("rect", { x: x, y: Math.min(y(v), y(0)), width: bw, height: Math.max(1, Math.abs(y(v) - y(0))), fill: COLOR[n], opacity: partial ? 0.55 : 1 });
          if (partial) { r.setAttribute("stroke", COLOR[n]); r.setAttribute("stroke-dasharray", "4 2"); r.setAttribute("stroke-width", "1.5"); }
          r.appendChild(el("title", {}, monthlyTitle(n, k, m, v, partial)));
          svg.appendChild(r);
          svg.appendChild(el("text", { x: x + bw / 2, y: v >= 0 ? y(v) - 4 : y(v) + 13, "text-anchor": "middle", "font-size": 11 }, (v < 0 ? MINUS : "+") + Math.abs(v).toFixed(1)));
        });
        svg.appendChild(el("text", { x: cx, y: H2 - B2 + 20, "text-anchor": "middle", "font-size": 13 }, mshort(k) + (partial ? "*" : "")));
      });
      NODES.forEach(function (n, j) {
        var lx = L + j * 170;
        svg.appendChild(el("rect", { x: lx, y: 10, width: 14, height: 14, fill: COLOR[n] }));
        svg.appendChild(el("text", { x: lx + 20, y: 22, "font-size": 14 }, n));
      });
      svg.appendChild(el("text", { x: W2 - R, y: 22, "text-anchor": "end", "font-size": 13, fill: MUTEDC }, "vs " + HUB + ", 100 MW hypothetical profile; positive = node above hub"));
    }
    host.appendChild(svg);
  }
  setText("monthly-note", "Partial months (faded, dashed bars): " + partialLabel + ". Months with withheld or missing metrics show \u201cn/a\u201d, never zero." +
    "");

  /* =================== chart 2: monthly gap in $ =================== */
  function gapChart() {
    var host = document.getElementById("gapchart");
    host.innerHTML = "";
    var rows = months.filter(function (m) { return m.gapUsd != null; });
    if (!rows.length) { host.textContent = "No monthly gap available (metrics withheld)."; return; }
    var vals = rows.map(function (m) { return m.gapUsd / 1000; });
    var sc = niceScale(vals), lo = sc.lo, hi = sc.hi, step = sc.step;
    var label = "Bar chart of the monthly dollar gap between " + B + " and " + A + " basis impact, in thousands of dollars, winter months highlighted. " + (document.getElementById("h-i2").textContent || "");
    var W = hostW(host), mob = W < 600, svg;
    function barTitle(m) { return mlabel(m.k) + (m.partial ? " (partial month)" : "") + ": gap " + kusd(m.gapUsd) + " (" + sgn(m.gapPer, 2) + "/MWh solar-weighted)" + (m.gen != null ? ", " + num(m.gen, 0) + " MWh of solar output" : ""); }
    if (mob) {
      var rowH = 30, bh = 18, T = 8, Lm = 60, Rm = 52, B0 = 26, H = T + rowH * mkeys.length + B0, pw = W - Lm - Rm;
      var xx = function (v) { return Lm + pw * (v - lo) / (hi - lo); };
      svg = el("svg", { viewBox: "0 0 " + W + " " + H, role: "img", "aria-label": label });
      for (var t0 = lo; t0 <= hi + 1e-9; t0 += step) {
        svg.appendChild(el("line", { x1: xx(t0), x2: xx(t0), y1: T, y2: T + rowH * mkeys.length, stroke: t0 === 0 ? INK : GRID, "stroke-width": t0 === 0 ? 1.6 : 1 }));
        svg.appendChild(el("text", { x: xx(t0), y: H - 8, "text-anchor": "middle", "font-size": 12, fill: MUTEDC }, "$" + t0 + "K"));
      }
      months.forEach(function (m, i) {
        var top = T + i * rowH;
        svg.appendChild(el("text", { x: Lm - 6, y: top + rowH / 2 + 4, "text-anchor": "end", "font-size": 12, "font-weight": m.winter ? 700 : 400 }, mshort(m.k) + (m.partial ? "*" : "")));
        if (m.gapUsd == null) { svg.appendChild(el("text", { x: xx(0) + 4, y: top + rowH / 2 + 4, "font-size": 12 }, "n/a")); return; }
        var v = m.gapUsd / 1000, c = m.winter ? INK : OTHER;
        var r = el("rect", { x: Math.min(xx(v), xx(0)), y: top + (rowH - bh) / 2, width: Math.max(1, Math.abs(xx(v) - xx(0))), height: bh, rx: 2, fill: c, opacity: m.partial ? 0.6 : 1 });
        if (m.partial) { r.setAttribute("stroke", c); r.setAttribute("stroke-dasharray", "4 2"); r.setAttribute("stroke-width", "1.5"); }
        r.appendChild(el("title", {}, barTitle(m)));
        svg.appendChild(r);
        svg.appendChild(el("text", { x: xx(Math.max(v, 0)) + 4, y: top + rowH / 2 + 4, "font-size": 12, "font-weight": m.winter ? 700 : 400 }, kusd(m.gapUsd)));
      });
    } else {
      var W2 = 1000, H2 = 340, L = 64, R = 12, T2 = 24, B2 = 46, pw2 = W2 - L - R, ph = H2 - T2 - B2;
      var y = function (v) { return T2 + ph * (hi - v) / (hi - lo); };
      svg = el("svg", { viewBox: "0 0 " + W2 + " " + H2, role: "img", "aria-label": label });
      for (var t = lo; t <= hi + 1e-9; t += step) {
        svg.appendChild(el("line", { x1: L, x2: W2 - R, y1: y(t), y2: y(t), stroke: t === 0 ? INK : GRID, "stroke-width": t === 0 ? 1.6 : 1 }));
        svg.appendChild(el("text", { x: L - 8, y: y(t) + 4, "text-anchor": "end", "font-size": 13, fill: MUTEDC }, "$" + t + "K"));
      }
      var gw = pw2 / mkeys.length, bw = Math.min(46, gw * 0.62);
      months.forEach(function (m, i) {
        var cx = L + gw * (i + 0.5);
        svg.appendChild(el("text", { x: cx, y: H2 - B2 + 20, "text-anchor": "middle", "font-size": 13, "font-weight": m.winter ? 700 : 400 }, mshort(m.k) + (m.partial ? "*" : "")));
        if (m.gapUsd == null) { svg.appendChild(el("text", { x: cx, y: y(0) - 6, "text-anchor": "middle", "font-size": 12 }, "n/a")); return; }
        var v = m.gapUsd / 1000, c = m.winter ? INK : OTHER;
        var r = el("rect", { x: cx - bw / 2, y: Math.min(y(v), y(0)), width: bw, height: Math.max(1, Math.abs(y(v) - y(0))), rx: 2, fill: c, opacity: m.partial ? 0.6 : 1 });
        if (m.partial) { r.setAttribute("stroke", c); r.setAttribute("stroke-dasharray", "4 2"); r.setAttribute("stroke-width", "1.5"); }
        r.appendChild(el("title", {}, barTitle(m)));
        svg.appendChild(r);
        svg.appendChild(el("text", { x: cx, y: (v >= 0 ? y(v) - 6 : y(v) + 15), "text-anchor": "middle", "font-size": 13, "font-weight": m.winter ? 700 : 400 }, kusd(m.gapUsd)));
      });
    }
    host.appendChild(svg);
  }
  setHTML("gap-legend", '<span><i style="background:' + INK + '"></i>Winter (Nov, Dec, Jan)</span><span><i style="background:' + OTHER + '"></i>Other months</span><span><i style="background:' + OTHER + ';opacity:.6;outline:1px dashed ' + MUTEDC + '"></i>* Partial month</span>' +
    (st.winGap != null ? '<span>Winter total: <b class="num">' + kusd(st.winGap) + '</b> of <b class="num">' + musd(sumGap) + '</b></span>' : ""));
  (function gapTable() {
    var t = '<caption class="note">Monthly gap, ' + esc(B) + ' minus ' + esc(A) + ', 100 MW hypothetical profile. Historical, not a forecast.</caption><thead><tr><th scope="col">Month</th><th scope="col">Gap ($)</th><th scope="col">Gap ($/MWh, solar-weighted)</th><th scope="col">Solar output (MWh)</th></tr></thead><tbody>';
    months.forEach(function (m) {
      t += '<tr><th scope="row">' + mlabel(m.k) + (m.partial ? " (partial)" : "") + (m.winter ? " &middot; winter" : "") + '</th><td>' + sgn(m.gapUsd, 0) + '</td><td>' + sgn(m.gapPer, 2) + '</td><td>' + num(m.gen, 0) + '</td></tr>';
    });
    t += '<tr class="total"><th scope="row">All months</th><td>' + sgn(sumGap, 0) + '</td><td>' + sgn(st.gapPer, 2) + ' (window)</td><td>' + num(sumGen, 0) + '</td></tr></tbody>';
    setHTML("gap-table", t);
  })();

  /* =================== chart 3: gap by hour of day =================== */
  function hourChart() {
    var host = document.getElementById("hourchart");
    host.innerHTML = "";
    if (!hv.length) { host.textContent = "Hour-of-day data is not in this data build."; return; }
    var W = hostW(host), mob = W < 600;
    var H = mob ? 260 : 320, L = mob ? 40 : 52, R = mob ? 8 : 16, T = 28, B0 = 34, pw = W - L - R, ph = H - T - B0;
    var top = Math.ceil(Math.max.apply(null, hv.map(function (o) { return o.gap; }).concat([0])) / 5) * 5;
    var bot = Math.min(0, Math.floor(Math.min.apply(null, hv.map(function (o) { return o.gap; })) / 5) * 5);
    var y = function (v) { return T + ph * (top - v) / (top - bot); };
    var bw = pw / 24;
    var svg = el("svg", { viewBox: "0 0 " + W + " " + H, role: "img", "aria-label": "Bar chart of the average price gap between " + B + " and " + A + " by hour of day, with the hypothetical solar output shape behind it. " + (document.getElementById("h-i3").textContent || "") });
    // solar silhouette
    var gmax = Math.max.apply(null, hv.map(function (o) { return o.gen || 0; }));
    if (gmax > 0) {
      var path = "M" + L + " " + y(0);
      hours.forEach(function (o, i) { path += " L" + (L + (i + 0.5) * bw) + " " + (y(0) - (y(0) - T) * 0.95 * (o.gen || 0) / gmax); });
      path += " L" + (W - R) + " " + y(0) + " Z";
      svg.appendChild(el("path", { d: path, fill: "#f2b33d", opacity: 0.26 }));
    }
    for (var t = bot; t <= top + 1e-9; t += 5) {
      svg.appendChild(el("line", { x1: L, x2: W - R, y1: y(t), y2: y(t), stroke: t === 0 ? INK : GRID, "stroke-width": t === 0 ? 1.6 : 1 }));
      svg.appendChild(el("text", { x: L - 6, y: y(t) + 4, "text-anchor": "end", "font-size": 12, fill: MUTEDC }, "$" + t));
    }
    hours.forEach(function (o, i) {
      if (o.gap == null) return;
      var day = o.gen > 0, x = L + i * bw + bw * 0.16, w0 = bw * 0.68;
      var r = el("rect", { x: x, y: Math.min(y(o.gap), y(0)), width: w0, height: Math.max(1, Math.abs(y(o.gap) - y(0))), rx: 1.5, fill: day ? INK2 : INK, opacity: day ? 0.78 : 1 });
      r.appendChild(el("title", {}, hrRange(o.h) + " Central: gap " + sgn(o.gap, 2) + "/MWh (" + shortN(B) + " " + sgn(o.avB, 2) + ", " + shortN(A) + " " + sgn(o.avA, 2) + " vs " + HUB + ")" + (day ? "; solar-weighted gap " + sgn(o.swGap, 2) : "; no solar output")));
      svg.appendChild(r);
    });
    // reference: what the solar output saw
    if (ok) {
      svg.appendChild(el("line", { x1: L, x2: W - R, y1: y(st.gapPer), y2: y(st.gapPer), stroke: "#b8470a", "stroke-width": 2, "stroke-dasharray": "6 4" }));
      var lab = el("text", { x: L + 12.5 * bw, y: y(st.gapPer) - 10, "text-anchor": "middle", "font-size": mob ? 12 : 13, "font-weight": 700, fill: "#8a3507", stroke: "#fff", "stroke-width": 4, "paint-order": "stroke", "stroke-linejoin": "round" }, "Solar output saw $" + fmt(st.gapPer, 2) + "/MWh");
      svg.appendChild(lab);
    }
    // annotate max / min
    [st.hMax].forEach(function (o) {
      if (!o) return;
      var cx = L + (o.h + 0.5) * bw;
      svg.appendChild(el("text", { x: Math.min(Math.max(cx, L + 30), W - R - 30), y: y(o.gap) - 6, "text-anchor": "middle", "font-size": 12, "font-weight": 700 }, "$" + fmt(o.gap, 2)));
    });
    for (var h2 = 0; h2 < 24; h2 += (mob ? 6 : 3)) svg.appendChild(el("text", { x: L + (h2 + 0.5) * bw, y: H - B0 + 18, "text-anchor": "middle", "font-size": 12, fill: INK2 }, hr(h2)));
    host.appendChild(svg);
  }
  setHTML("hour-legend", '<span><i style="background:' + INK + '"></i>Night (no solar output)</span><span><i style="background:' + INK2 + ';opacity:.78"></i>Daylight hours</span><span><i style="background:#f2b33d;opacity:.45"></i>Hypothetical solar output shape (own scale)</span><span><i style="background:none;border-top:2px dashed #b8470a;border-radius:0;height:0;vertical-align:3px"></i>Solar-weighted gap, whole window</span>');
  (function hourTable() {
    var t = '<caption class="note">Average price gap by hour (hour beginning, Central time), interval-weighted over all months. Historical, not a forecast.</caption><thead><tr><th scope="col">Hour</th><th scope="col">' + esc(shortN(B)) + ' vs hub</th><th scope="col">' + esc(shortN(A)) + ' vs hub</th><th scope="col">Gap ($/MWh)</th><th scope="col">Solar output (MWh)</th></tr></thead><tbody>';
    hours.forEach(function (o) {
      t += '<tr><th scope="row">' + hrRange(o.h) + '</th><td>' + sgn(o.avB, 2) + '</td><td>' + sgn(o.avA, 2) + '</td><td>' + sgn(o.gap, 2) + '</td><td>' + num(o.gen, 0) + '</td></tr>';
    });
    setHTML("hour-table", t + "</tbody>");
  })();

  /* =================== chart 4: heatmap =================== */
  var heatByNode = {};
  D.heatmap.forEach(function (r) { (heatByNode[r.node] = heatByNode[r.node] || {})[r.month + "|" + r.hour] = r; });
  var absVals = D.heatmap.map(function (r) { return Math.abs(r.avg_basis); }).filter(isNum).sort(function (p, q) { return p - q; });
  var clip = absVals.length ? Math.max(5, Math.ceil(absVals[Math.floor(absVals.length * 0.97)] / 5) * 5) : 10; // shared by both nodes
  function mix(c1, c2, t) { return [0, 1, 2].map(function (i) { return Math.round(c1[i] + (c2[i] - c1[i]) * t); }); }
  function color(v) { // blue (#1f5fa8) - white - orange (#b8470a); colour-blind safe
    var t = Math.max(-1, Math.min(1, v / clip)), w = [255, 255, 255];
    return "rgb(" + (t < 0 ? mix(w, NEGC, -t) : mix(w, POSC, t)).join(",") + ")";
  }
  function heatTitle(n) {
    var rows = D.heatmap.filter(function (r) { return r.node === n && isNum(r.avg_basis); });
    if (!rows.length) return "Month \u00d7 hour heatmap";
    var below = rows.filter(function (r) { return r.avg_basis < 0; }).length, N = rows.length;
    var mn = rows.slice().sort(function (p, q) { return p.avg_basis - q.avg_basis; })[0];
    var mx = rows.slice().sort(function (p, q) { return q.avg_basis - p.avg_basis; })[0];
    if (below * 2 >= N) return shortN(n) + " was below " + HUB + " in " + below + " of " + N + " month-hours; deepest: " + mlabel(mn.month) + ", " + hrRange(mn.hour) + " at " + sgn(mn.avg_basis, 2) + "/MWh";
    return shortN(n) + " was above " + HUB + " in " + (N - below) + " of " + N + " month-hours; highest: " + mlabel(mx.month) + ", " + hrRange(mx.hour) + " at " + sgn(mx.avg_basis, 2) + "/MWh";
  }
  var heatNode = A;
  var tip = document.createElement("div");
  tip.className = "tip"; tip.setAttribute("role", "tooltip");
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
    setText("h-heat", heatTitle(heatNode));
    var hm = heatByNode[heatNode] || {};
    var mob = isMobile();
    var W, L, R, T, B0, cw, ch, H;
    if (mob) {
      W = hostW(host); L = 58; R = 4; T = 34; B0 = 8;
      cw = (W - L - R) / 24; ch = 24; H = T + mkeys.length * ch + B0;
    } else {
      W = 1000; L = 60; R = 10; T = 30; B0 = 44; cw = (W - L - R) / mkeys.length; ch = 20; H = T + 24 * ch + B0;
    }
    var svg = el("svg", { viewBox: "0 0 " + W + " " + H, role: "img", "aria-label": "Heatmap of average basis in dollars per megawatt-hour by month and hour of day for " + heatNode + ". " + heatTitle(heatNode) });
    var defs = el("defs", {});
    var pat = el("pattern", { id: "nodata", width: 5, height: 5, patternUnits: "userSpaceOnUse", patternTransform: "rotate(45)" });
    pat.appendChild(el("rect", { width: 5, height: 5, fill: "#fff" }));
    pat.appendChild(el("line", { x1: 0, y1: 0, x2: 0, y2: 5, stroke: "#999", "stroke-width": 1.2 }));
    defs.appendChild(pat); svg.appendChild(defs);
    if (!mob) {
      svg.appendChild(el("text", { x: 12, y: T + 12 * ch, "text-anchor": "middle", "font-size": 12, fill: MUTEDC, transform: "rotate(-90 12 " + (T + 12 * ch) + ")" }, "Hour of day, Central time"));
      svg.appendChild(el("text", { x: L, y: 18, "font-size": 13, "font-weight": "600" }, heatNode + " \u2013 average basis vs " + HUB + " ($/MWh)"));
    } else {
      svg.appendChild(el("text", { x: L, y: 12, "font-size": 12, fill: MUTEDC }, "Hour of day, Central time"));
    }
    function cell(rect, r, k, h) {
      var swt = isNum(r.solar_weighted_basis) ? sgn(r.solar_weighted_basis, 2) + "/MWh" : "n/a (no solar output)";
      rect.appendChild(el("title", {}, heatNode + ", " + mlabel(k) + ", hour " + h + ":00 CT\nAvg basis " + sgn(r.avg_basis, 2) + "/MWh\nSolar-weighted basis " + swt + "\nIntervals " + r.intervals));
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
        if (i === 0 || p[1] === "01") svg.appendChild(el("text", { x: tx, y: ty + 15, "text-anchor": "middle", "font-size": 12, fill: MUTEDC }, p[0]));
      }
    });
    host.appendChild(svg);
  }
  setHTML("heat-legend",
    '<div class="lgcol"><div class="lgrow">' +
    '<span class="bar" style="background:linear-gradient(90deg,' + color(-clip) + "," + color(0) + "," + color(clip) + ')"></span></div>' +
    '<div class="ticks" aria-hidden="true"><span style="left:0">' + MINUS + clip + '</span><span style="left:50%">0</span><span style="left:100%">+' + clip + '</span></div>' +
    '<div>Average basis, $/MWh. Blue: node below hub. Orange: node above hub. Beyond \u00b1$' + clip + '/MWh uses the end color (97th-percentile clip, same scale for both nodes).</div></div>' +
    '<div class="lgrow"><span class="nodata" aria-hidden="true"></span><span>No data / withheld hour</span></div>');
  var tg = document.getElementById("heat-toggle");
  NODES.forEach(function (n) {
    var bt = document.createElement("button");
    bt.type = "button"; bt.textContent = n; bt.setAttribute("translate", "no");
    bt.setAttribute("aria-pressed", n === heatNode ? "true" : "false");
    bt.addEventListener("click", function () {
      heatNode = n;
      Array.prototype.forEach.call(tg.children, function (c) { c.setAttribute("aria-pressed", c.textContent === n ? "true" : "false"); });
      hideTip(); heatChart();
    });
    tg.appendChild(bt);
  });

  /* =================== so what =================== */
  (function soWhat() {
    var ul = document.getElementById("sowhat");
    if (!ok) { ul.innerHTML = "<li>Metrics are withheld for this window, so no implications are drawn.</li>"; return; }
    var items = [];
    items.push(["Screen the node, not just the zone (one pair, one window).", "Zone and voltage did not predict a " + k1(st.gapPerMW) + " per MW-year difference between two LZ_WEST 345 kV nodes. The Site check shows the node-level number for any pin."]);
    if (st.worstA) items.push(["Look at the bad months, not just the average.", shortN(A) + "\u2019s annual " + sgn(st.swa, 2) + "/MWh hides " + mlabel(st.worstA.k) + " at " + sgn(st.worstA.swa, 2) + ". A downside case built on the annual mean would miss the winter swing."]);
    if (st.nightGap != null) items.push(["Output after sunset faces a wider spread.", "Storage discharging at night or a wind plant at these nodes would have met a gap closer to $" + fmt(st.nightGap, 2) + "/MWh than $" + fmt(st.gapPer, 2) + ". This page does not model those assets; it only shows the price gap."]);
    ul.innerHTML = items.map(function (x) { return "<li><strong>" + esc(x[0]) + "</strong> " + esc(x[1]) + "</li>"; }).join("") +
      '<li class="quiet">All of this is one historical window on a hypothetical profile. New transmission or new plants can shrink or flip the gap.</li>';
  })();

  /* =================== comparison table =================== */
  var rows = [
    ["Solar-weighted basis ($/MWh)", function (w) { return sgn(metric(w, "solar_weighted_basis"), 2); }, "solar_weighted_basis", 2],
    ["Simple avg basis ($/MWh)", function (w) { return sgn(metric(w, "simple_avg_basis"), 2); }, "simple_avg_basis", 2],
    ["Node capture price ($/MWh)", function (w) { return usd(metric(w, "node_capture_price"), 2); }, "node_capture_price", 2],
    ["Hub capture price, " + HUB + " ($/MWh)", function (w) { return usd(metric(w, "hub_capture_price"), 2); }, null, 0],
    ["Basis impact, 12 months ($)", function (w) { return sgn(metric(w, "basis_impact_usd"), 0); }, "basis_impact_usd", 0],
    ["Basis impact per MW, 12 months ($/MW)", function (w) { var v = metric(w, "basis_impact_usd"); return sgn(v != null ? v / MW : null, 0); }, null, 0],
    ["Negative-price share of MWh", function (w) { return pct(metric(w, "negative_price_exposure"), 1); }, "negative_price_exposure", -1],
    ["Hypothetical generation (MWh)", function (w) { return num(w.generation_mwh, 0); }, null, 0],
    ["Coverage (used / expected intervals)", function (w) { return pct(w.coverage, 2) + " (" + num(w.intervals_used, 0) + " / " + num(w.intervals_expected, 0) + ")"; }, null, 0],
    ["Withheld reason", function (w) { return w.withheld_reason ? esc(w.withheld_reason) : "none"; }, null, 0]
  ];
  var th = '<caption class="note">Nov 28, 2025 \u2013 Nov 27, 2026 vs ' + esc(HUB) + ', 100 MW hypothetical clear-sky profile. Historical, not a forecast.</caption><thead><tr><th scope="col">Metric</th>';
  NODES.forEach(function (n) { th += '<th scope="col" translate="no" style="color:' + COLOR[n] + '">' + n + "</th>"; });
  th += '<th scope="col">GRYH ' + MINUS + " BUZI</th></tr></thead><tbody>";
  rows.forEach(function (r) {
    th += '<tr><th scope="row">' + r[0] + "</th>";
    NODES.forEach(function (n) { th += "<td>" + (S.window[n] ? r[1](S.window[n]) : "n/a") + "</td>"; });
    var d = "";
    if (r[2]) {
      var x = metric(a, r[2]), y2 = metric(b, r[2]);
      if (x != null && y2 != null) {
        var df = y2 - x;
        d = r[3] === -1 ? (df < 0 ? MINUS : "+") + Math.abs(df * 100).toFixed(1) + " pts" : sgn(df, r[3]);
      }
    } else if (/per MW/.test(r[0]) && st.gapPerMW != null) d = sgn(st.gapPerMW, 0);
    th += "<td>" + d + "</td></tr>";
  });
  setHTML("cmp", th + "</tbody>");

  /* =================== render + resize =================== */
  /* =================== chart 5: basis per MW-year (hedge insight) =================== */
  function hedgeChart() {
    var host = document.getElementById("hedgechart");
    host.innerHTML = "";
    if (!ok) { host.textContent = "Metrics withheld."; return; }
    var W = hostW(host), mob = W < 600, rowH = 62, T = 6, B0 = 30, L = 12, R = mob ? 70 : 110, H = T + rowH * 2 + B0;
    var va = st.ia / MW, vb = st.ib / MW, lo = Math.min(0, va, vb) * 1.45, hi = Math.max(0, va, vb) * 1.15;
    var x = function (v) { return L + (W - L - R) * (v - lo) / (hi - lo); };
    var svg = el("svg", { viewBox: "0 0 " + W + " " + H, role: "img", "aria-label": "Bar chart of basis impact per MW-year versus " + HUB + ": " + shortN(A) + " " + k1(va) + ", " + shortN(B) + " " + k1(vb) + "." });
    var step = 2500; for (var t = Math.ceil(lo / step) * step; t <= hi; t += step) {
      svg.appendChild(el("line", { x1: x(t), x2: x(t), y1: T, y2: T + rowH * 2, stroke: t === 0 ? INK : GRID, "stroke-width": t === 0 ? 1.8 : 1 }));
      if (!mob || t % 5000 === 0) svg.appendChild(el("text", { x: x(t), y: H - 8, "text-anchor": "middle", "font-size": 12, fill: MUTEDC }, (t < 0 ? MINUS : t > 0 ? "+" : "") + "$" + Math.abs(t / 1000) + "K"));
    }
    [[A, va], [B, vb]].forEach(function (p, i) {
      var y0 = T + i * rowH + 24, bh = rowH - 32, v = p[1];
      svg.appendChild(el("text", { x: x(0) + (v < 0 ? -6 : 6), y: y0 - 7, "text-anchor": v < 0 ? "end" : "start", "font-size": 13, "font-weight": 700, fill: COLOR[p[0]] }, p[0] + (v < 0 ? " (below hub)" : " (above hub)")));
      var r = el("rect", { x: Math.min(x(v), x(0)), y: y0, width: Math.max(1, Math.abs(x(v) - x(0))), height: bh, rx: 3, fill: v < 0 ? "#1f5fa8" : "#b8470a" });
      r.appendChild(el("title", {}, p[0] + ": " + sgn(v, 0) + " per MW over the window vs " + HUB));
      svg.appendChild(r);
      svg.appendChild(el("text", { x: v < 0 ? x(v) - 8 : x(v) + 8, y: y0 + bh / 2 + 5, "text-anchor": v < 0 ? "end" : "start", "font-size": 14, "font-weight": 700 }, (v > 0 ? "+" : "") + k1(v)));
    });
    host.appendChild(svg);
  }
  function renderCharts() { leadLine(); monthlyChart(); gapChart(); hourChart(); heatChart(); hedgeChart(); }
  renderCharts();
  document.addEventListener("scroll", hideTip, { passive: true });
  var lastW = window.innerWidth, rt = null;
  window.addEventListener("resize", function () {
    clearTimeout(rt);
    rt = setTimeout(function () { if (Math.abs(window.innerWidth - lastW) < 8) return; lastW = window.innerWidth; hideTip(); renderCharts(); }, 150);
  });

})();