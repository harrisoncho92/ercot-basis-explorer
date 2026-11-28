/* Page heroes for the inner pages (Map explorer, Case study, What is LMP?).
   Each hero's background is drawn from that page's own subject, not stock decoration:
   - Map: Texas county mesh (Census) + every located solar node, colored by its solar-weighted basis vs its zone hub (map_data.js).
   - Case study: the BUZI vs GRYH "gap fingerprint", one square per month x hour, brightness = price gap (data.js heatmap).
   - LMP: a schematic one-line grid with one full (binding) line, the idea the page teaches. Fictional, decorative.
   Presentation only: no metric is computed here beyond subtracting two exported averages and counting nodes. */
(function () {
  "use strict";
  var NS = "http://www.w3.org/2000/svg";
  function el(tag, attrs, text) { var e = document.createElementNS(NS, tag); for (var k in attrs) e.setAttribute(k, attrs[k]); if (tag === "text" && attrs.fill) e.style.fill = attrs.fill; if (text != null) e.textContent = text; return e; } // inline style: styles.css sets svg text{fill:ink}
  function isNum(x) { return typeof x === "number" && isFinite(x); }
  var art = document.getElementById("phero-art");
  if (!art) return;
  var hero = art.closest(".phero");

  /* ---------------- Map explorer: counties + nodes ---------------- */
  if (hero.classList.contains("phero-map") && window.TX_COUNTIES) {
    var k = 40, c = Math.cos(31 * Math.PI / 180), LON0 = -106.75, LAT0 = 36.6;
    var px = function (lon) { return ((lon - LON0) * c * k).toFixed(1); }, py = function (lat) { return ((LAT0 - lat) * k).toFixed(1); };
    var W = Math.round(13.4 * c * k), H = Math.round(10.9 * k);
    var svg = el("svg", { viewBox: "0 0 " + W + " " + H, preserveAspectRatio: "xMaxYMid meet", focusable: "false" });
    var d = [];
    window.TX_COUNTIES.features.forEach(function (f) {
      var g = f.geometry, polys = g.type === "Polygon" ? [g.coordinates] : g.type === "MultiPolygon" ? g.coordinates : [];
      polys.forEach(function (poly) { poly.forEach(function (ring) { d.push("M" + ring.map(function (p) { return px(p[0]) + " " + py(p[1]); }).join("L") + "Z"); }); });
    });
    svg.appendChild(el("path", { d: d.join(""), fill: "rgba(255,255,255,.025)", stroke: "rgba(255,255,255,.16)", "stroke-width": ".6", "stroke-linejoin": "round" }));
    var MD = window.MAP_DATA || {}, LOC = window.NODE_LOCATIONS || {}, HZ = (MD.meta && MD.meta.hub_for_zone) || {};
    var pts = [];
    Object.keys(LOC).forEach(function (id) {
      var l = LOC[id]; if (!l || !isNum(l.lat) || !isNum(l.lon) || l.type === "unmapped") return;
      var n = MD.nodes && MD.nodes[id], hub = HZ[(n && n.load_zone) || l.zone] || "HB_WEST";
      var w = n && n.metrics && n.metrics[hub] && n.metrics[hub].window;
      var v = w && !w.withheld_reason && isNum(w.solar_weighted_basis) ? w.solar_weighted_basis : null;
      pts.push({ x: px(l.lon), y: py(l.lat), v: v, approx: l.type !== "plant_eia860m" });
    });
    pts.sort(function (a, b) { return Math.abs(a.v || 0) - Math.abs(b.v || 0); });
    pts.forEach(function (p) {
      var col = p.v == null ? "rgba(255,255,255,.35)" : p.v < 0 ? "#6fa8ec" : "#f08a3c";
      var r = p.v == null ? 2.4 : Math.min(7, 2.6 + Math.abs(p.v) / 2.2);
      svg.appendChild(el("circle", { cx: p.x, cy: p.y, r: r.toFixed(1), fill: col, "fill-opacity": p.approx ? .45 : .9, stroke: "#0d1620", "stroke-width": "1" }));
    });
    art.appendChild(svg);
    // hero stats (counts only)
    var st = document.getElementById("phero-stats");
    if (st && MD.nodes) {
      var total = Object.keys(MD.nodes).length, plant = 0, approx = 0;
      Object.keys(LOC).forEach(function (id) { var t = LOC[id] && LOC[id].type; if (t === "plant_eia860m") plant++; else if (t === "county_centroid") approx++; });
      var b = 0, a = 0;
      pts.forEach(function (p) { if (p.v != null) { if (p.v < 0) b++; else a++; } });
      st.innerHTML = '<span><b>' + total + '</b>ERCOT solar nodes</span>' +
        '<span><b>' + plant + ' + ' + approx + '</b>located (plant + approx.)</span>' +
        '<span><b>' + b + ' below &middot; ' + a + ' above</b>located nodes vs their zone hub</span>' +
        '<span><b>' + ((MD.hubs || []).length) + ' hubs</b>to compare against</span>';
    }
  }

  /* ---------------- Case study: gap fingerprint ---------------- */
  if (hero.classList.contains("phero-case") && window.BASIS_DATA) {
    var HM = window.BASIS_DATA.heatmap || [], by = {}, months = {};
    HM.forEach(function (r) { if (isNum(r.avg_basis)) { (by[r.month + "|" + r.hour] = by[r.month + "|" + r.hour] || {})[r.node] = r.avg_basis; months[r.month] = 1; } });
    var mk = Object.keys(months).sort(), cells = [], mx = 0;
    mk.forEach(function (m, i) {
      for (var h = 0; h < 24; h++) {
        var o = by[m + "|" + h];
        if (!o || !isNum(o.GRYH_SLR_RN) || !isNum(o.BUZI_SLR_RN)) continue;
        var g = o.GRYH_SLR_RN - o.BUZI_SLR_RN; cells.push({ i: i, h: h, g: g }); mx = Math.max(mx, Math.abs(g));
      }
    });
    var cs = 22, gp = 4, W2 = 24 * (cs + gp), H2 = mk.length * (cs + gp) + 24;
    var svg2 = el("svg", { viewBox: "0 0 " + W2 + " " + H2, preserveAspectRatio: "xMaxYMid meet", focusable: "false" });
    cells.forEach(function (o) {
      var t = Math.pow(Math.min(1, Math.abs(o.g) / (mx * 0.75)), 0.8);
      svg2.appendChild(el("rect", { x: o.h * (cs + gp), y: o.i * (cs + gp), width: cs, height: cs, rx: 4, fill: o.g >= 0 ? "#f2b33d" : "#6fa8ec", "fill-opacity": (0.08 + 0.85 * t).toFixed(2) }));
    });
    // quiet axis cue: midnight / noon / midnight
    [[0, "midnight"], [12, "noon"], [23, "11 pm"]].forEach(function (p) {
      svg2.appendChild(el("text", { x: p[0] * (cs + gp) + (p[0] === 23 ? cs : 0), y: H2 - 6, "text-anchor": p[0] === 23 ? "end" : "start", "font-size": 13, fill: "rgba(255,255,255,.62)" }, p[1]));
    });
    art.appendChild(svg2);
    var cap = document.createElement("p");
    cap.className = "phero-artcap";
    cap.textContent = "GRYH minus BUZI price gap. Rows: months, Nov 2025 at top. Columns: hours, midnight to 11 pm. Brighter = wider gap.";
    art.appendChild(cap);
  }

  /* ---------------- What is LMP?: schematic one-line ---------------- */
  if (hero.classList.contains("phero-lmp")) {
    var svg3 = el("svg", { viewBox: "0 0 560 360", preserveAspectRatio: "xMaxYMid meet", focusable: "false" });
    var B = { w1: [70, 90], w2: [60, 250], w3: [180, 170], h: [330, 170], e1: [470, 80], e2: [490, 270], n: [400, 320] };
    var L = [["w1", "w3"], ["w2", "w3"], ["w1", "w2"], ["h", "e1"], ["h", "e2"], ["e1", "e2"], ["h", "n"], ["n", "e2"]];
    L.forEach(function (p) { svg3.appendChild(el("line", { x1: B[p[0]][0], y1: B[p[0]][1], x2: B[p[1]][0], y2: B[p[1]][1], stroke: "rgba(255,255,255,.28)", "stroke-width": 2 })); });
    // the binding export line (west -> hub), the thing the page explains
    svg3.appendChild(el("line", { x1: B.w3[0], y1: B.w3[1], x2: B.h[0], y2: B.h[1], stroke: "#f08a3c", "stroke-width": 6, "stroke-linecap": "round" }));
    [0.3, 0.5, 0.7].forEach(function (t) {
      var x = B.w3[0] + (B.h[0] - B.w3[0]) * t, y = B.w3[1];
      svg3.appendChild(el("path", { d: "M" + (x - 6) + " " + (y - 7) + " L" + (x + 5) + " " + y + " L" + (x - 6) + " " + (y + 7), fill: "none", stroke: "#0d1620", "stroke-width": 2.4 }));
    });
    svg3.appendChild(el("text", { x: (B.w3[0] + B.h[0]) / 2, y: B.w3[1] - 16, "text-anchor": "middle", "font-size": 14, "font-weight": 700, fill: "#f6b27a" }, "line full"));
    // RS-11: no price labels here (they never matched the selected scenario). Two quiet side labels only; the scenario prices live in the page.
    Object.keys(B).forEach(function (id) {
      var p = B[id], west = id.charAt(0) === "w";
      svg3.appendChild(el("circle", { cx: p[0], cy: p[1], r: 15, fill: "#0d1620", stroke: west ? "#6fa8ec" : "rgba(255,255,255,.75)", "stroke-width": 3 }));
    });
    svg3.appendChild(el("text", { x: 110, y: 318, "text-anchor": "middle", "font-size": 13, "font-weight": 600, fill: "#9cc3f2" }, "cheap side"));
    svg3.appendChild(el("text", { x: 470, y: 34, "text-anchor": "middle", "font-size": 13, "font-weight": 600, fill: "rgba(255,255,255,.7)" }, "pricier side"));
    svg3.appendChild(el("text", { x: 548, y: 352, "text-anchor": "end", "font-size": 12, fill: "rgba(255,255,255,.5)" }, "Illustration, fictional grid"));
    svg3.appendChild(el("circle", { cx: 60, cy: 250, r: 6, fill: "#f2b33d" }));
    svg3.appendChild(el("circle", { cx: 70, cy: 90, r: 6, fill: "#f2b33d" }));
    art.appendChild(svg3);
  }
})();
