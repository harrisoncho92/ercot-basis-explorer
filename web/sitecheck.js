/* Site check (landing page). Reads window.MAP_DATA (metrics), window.NODE_LOCATIONS (cited plant coordinates)
   and window.TX_COUNTIES (Census outlines). All metric numbers come from map_data.js; the browser only scales by MW,
   ranks, subtracts two nodes and measures straight-line distances. No network calls besides basemap tiles. */
(function () {
  'use strict';
  var MD = window.MAP_DATA || null;
  var LOC = window.NODE_LOCATIONS || {};
  var CTY = window.TX_COUNTIES || null;
  var META = (MD && MD.meta) || {};
  var HUBS = (MD && MD.hubs) || [];
  var PMW = isNum(META.profile_ac_mw) && META.profile_ac_mw > 0 ? META.profile_ac_mw : 100;
  var SNAP_KM = 60, FAR_KM = 60;
  var $ = function (id) { return document.getElementById(id); };
  var MINUS = '\u2212';
  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  if (!MD || !MD.nodes) $('data-missing').hidden = false;

  /* ---------------- formatting ---------------- */
  function isNum(v) { return typeof v === 'number' && isFinite(v); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function n2(v, d) { return Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }); }
  function sgn(v) { return v < 0 ? MINUS : v > 0 ? '+' : ''; }
  function perMWh(v, signed) { return isNum(v) ? (signed ? sgn(v) : (v < 0 ? MINUS : '')) + '$' + n2(v, 2) : 'n/a'; }
  function money(v, signed) {
    if (!isNum(v)) return 'n/a';
    var a = Math.abs(v), s = signed ? sgn(v) : (v < 0 ? MINUS : '');
    if (a >= 1e6) return s + '$' + (a / 1e6).toFixed(a >= 1e7 ? 1 : 2) + 'M';
    if (a >= 1e4) return s + '$' + Math.round(a / 1e3).toLocaleString('en-US') + 'k';
    return s + '$' + Math.round(a).toLocaleString('en-US');
  }
  function full$(v) { return isNum(v) ? (v < 0 ? MINUS : '') + '$' + Math.round(Math.abs(v)).toLocaleString('en-US') : 'n/a'; }
  function pct(v, d) { return isNum(v) ? (v * 100).toFixed(d == null ? 1 : d) + '%' : 'n/a'; }
  function cls(v) { return !isNum(v) ? '' : v < 0 ? 'neg' : v > 0 ? 'pos' : ''; }
  function km(d) { return d < 10 ? d.toFixed(1) : Math.round(d).toString(); }
  function distTxt(d) { return km(d) + ' km (' + km(d * 0.621371) + ' mi)'; }
  function isoLabel(s) { var p = String(s).split('-'); return MON[+p[1] - 1] + ' ' + (+p[2]) + ', ' + p[0]; }
  function monShort(k) { var p = k.split('-'); return MON[+p[1] - 1]; }
  function hourLabel(h) { var hh = h % 12 === 0 ? 12 : h % 12; return hh + (h < 12 ? ' am' : ' pm'); }
  function hourShort(h) { var hh = h % 12 === 0 ? 12 : h % 12; return hh + (h < 12 ? 'a' : 'p'); }

  var WIN = META.window_operating_days || [];
  var WIN_DAYS = WIN.length === 2 ? Math.round((Date.parse(WIN[1]) - Date.parse(WIN[0])) / 864e5) + 1 : 0;
  var FULLYEAR = WIN_DAYS >= 360;
  var PERIOD = FULLYEAR ? 'over the last 12 months' : 'over the ' + WIN_DAYS + '-day window';
  var PER_YR = FULLYEAR ? '/yr' : ' (window)';

  /* ---------------- data model ---------------- */
  var NODES = []; var BYID = {};
  Object.keys(LOC).forEach(function (id) {
    var l = LOC[id];
    var n = { id: id, lat: l.lat, lon: l.lon, type: l.type, conf: l.conf, plant: l.plant, county: l.county, mw: l.mw, kv: l.kv, sub: l.sub,
      zone: l.zone || (MD && MD.nodes[id] && MD.nodes[id].load_zone) || '', m: MD && MD.nodes ? MD.nodes[id] : null };
    BYID[id] = n;
    if (isNum(n.lat) && isNum(n.lon) && n.type !== 'unmapped') NODES.push(n);
  });
  function hubFor(zone) {
    if (META.hub_for_zone && META.hub_for_zone[zone]) return META.hub_for_zone[zone];
    var guess = zone ? 'HB_' + String(zone).replace(/^LZ_/, '') : '';   // fallback when meta.hub_for_zone is absent
    return HUBS.indexOf(guess) >= 0 ? guess : (HUBS[0] || '');
  }
  function hubM(n, hub) { return n && n.m && n.m.metrics ? n.m.metrics[hub] : null; }
  function win(n, hub) { var h = hubM(n, hub); return h ? h.window : null; }
  function ok(w) { return !!(w && !w.withheld_reason && isNum(w.solar_weighted_basis)); }
  function label(n) { return n.type === 'plant_eia860m' && n.plant ? n.plant : n.id; }
  var ELIG = {};   // hub -> sorted solar-weighted basis of every node with a full window (all 95, located or not)
  HUBS.forEach(function (h) {
    var a = [];
    if (MD && MD.nodes) Object.keys(MD.nodes).forEach(function (id) { var w = MD.nodes[id].metrics && MD.nodes[id].metrics[h] && MD.nodes[id].metrics[h].window; if (ok(w)) a.push(w.solar_weighted_basis); });
    ELIG[h] = a.sort(function (x, y) { return x - y; });
  });

  /* ---------------- geometry ---------------- */
  function hav(a, b, c, d) {
    var R = 6371.0088, r = Math.PI / 180, dl = (c - a) * r, dn = (d - b) * r;
    var x = Math.sin(dl / 2) * Math.sin(dl / 2) + Math.cos(a * r) * Math.cos(c * r) * Math.sin(dn / 2) * Math.sin(dn / 2);
    return 2 * R * Math.asin(Math.sqrt(x));
  }
  var COUNTIES = [];
  if (CTY && CTY.features) CTY.features.forEach(function (f) {
    var polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.type === 'MultiPolygon' ? f.geometry.coordinates : [];
    var bb = [180, 90, -180, -90], best = null, bestA = 0;
    polys.forEach(function (p) {
      var ring = p[0], A = 0, cx = 0, cy = 0;
      for (var i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        var x0 = ring[j][0], y0 = ring[j][1], x1 = ring[i][0], y1 = ring[i][1], k = x0 * y1 - x1 * y0;
        A += k; cx += (x0 + x1) * k; cy += (y0 + y1) * k;
        if (x1 < bb[0]) bb[0] = x1; if (y1 < bb[1]) bb[1] = y1; if (x1 > bb[2]) bb[2] = x1; if (y1 > bb[3]) bb[3] = y1;
      }
      if (Math.abs(A) > bestA) { bestA = Math.abs(A); best = [cy / (3 * A), cx / (3 * A)]; }
    });
    COUNTIES.push({ name: f.properties.name, polys: polys, bb: bb, c: best });
  });
  function inRing(x, y, ring) {
    var inside = false;
    for (var i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      var xi = ring[i][0], yi = ring[i][1], xj = ring[j][0], yj = ring[j][1];
      if (((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / (yj - yi) + xi)) inside = !inside;
    }
    return inside;
  }
  function countyAt(lat, lon) {
    for (var i = 0; i < COUNTIES.length; i++) {
      var c = COUNTIES[i];
      if (lon < c.bb[0] || lon > c.bb[2] || lat < c.bb[1] || lat > c.bb[3]) continue;
      for (var k = 0; k < c.polys.length; k++) {
        var p = c.polys[k];
        if (inRing(lon, lat, p[0])) { var hole = false; for (var h = 1; h < p.length; h++) if (inRing(lon, lat, p[h])) hole = true; if (!hole) return c.name; }
      }
    }
    return null;
  }
  function snap(lat, lon) {
    var bp = null, ba = null;
    NODES.forEach(function (n) {
      var d = hav(lat, lon, n.lat, n.lon);
      if (n.type === 'plant_eia860m' && (!bp || d < bp.d)) bp = { n: n, d: d };
      if (!ba || d < ba.d) ba = { n: n, d: d };
    });
    if (bp && bp.d <= SNAP_KM) return { n: bp.n, d: bp.d, rule: 'plant' };
    if (!ba) return null;
    return { n: ba.n, d: ba.d, rule: ba.n.type === 'plant_eia860m' ? 'plant' : 'centroid' };
  }

  /* ---------------- color scale (same stops as Map explorer) ---------------- */
  var STOPS = [[-1, [31, 95, 168]], [-0.5, [146, 197, 222]], [0, [247, 247, 247]], [0.5, [253, 184, 99]], [1, [184, 71, 10]]];
  function colorFor(v, dom) {
    var t = Math.max(-1, Math.min(1, v / dom));
    for (var i = 0; i < STOPS.length - 1; i++) {
      var a = STOPS[i], b = STOPS[i + 1];
      if (t >= a[0] && t <= b[0]) { var f = (t - a[0]) / (b[0] - a[0]); return 'rgb(' + [0, 1, 2].map(function (k) { return Math.round(a[1][k] + (b[1][k] - a[1][k]) * f); }).join(',') + ')'; }
    }
    return '#f7f7f7';
  }
  function niceDom(vals) {
    if (!vals.length) return 5;
    var abs = vals.map(Math.abs).sort(function (a, b) { return a - b; }), m = abs[Math.floor((abs.length - 1) * 0.9)] || 1;
    var st = [1, 2, 3, 5, 8, 10, 15, 20, 30, 50, 80, 100];
    for (var i = 0; i < st.length; i++) if (st[i] >= m) return st[i];
    return 100;
  }

  /* ---------------- state ---------------- */
  var state = { pin: null, county: null, snap: null, hub: null, hubAuto: true, mw: 100, chosen: null };

  /* ---------------- map ---------------- */
  var TXB = L.latLngBounds([[25.6, -106.8], [36.7, -93.3]]);
  var map = L.map('sc-map', { zoomSnap: 0.25, minZoom: 5, maxZoom: 13, maxBounds: TXB.pad(0.12), maxBoundsViscosity: 0.8, keyboard: true });
  function fitTX() { map.invalidateSize(); map.fitBounds(TXB, { padding: [10, 10] }); }
  fitTX();
  window.addEventListener('load', function () { if (!state.pin) fitTX(); else map.invalidateSize(); });
  window.addEventListener('resize', function () { map.invalidateSize(); });
  map.createPane('counties'); map.getPane('counties').style.zIndex = 380; map.getPane('counties').style.pointerEvents = 'none';
  map.createPane('nodes'); map.getPane('nodes').style.zIndex = 450;
  map.createPane('link'); map.getPane('link').style.zIndex = 440; map.getPane('link').style.pointerEvents = 'none';
  var osm = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' });
  var esri = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}', { maxZoom: 16, attribution: 'Tiles &copy; Esri' });
  (/^https?:$/.test(location.protocol) ? osm : esri).addTo(map);   // OSM needs a Referer; file:// and previews use Esri
  var tileErr = 0;
  [osm, esri].forEach(function (t) { t.on('tileerror', function () { if (++tileErr === 4) $('tile-note').hidden = false; }); t.on('tileload', function () { tileErr = 0; $('tile-note').hidden = true; }); });
  if (CTY) { L.geoJSON(CTY, { pane: 'counties', interactive: false, style: { color: '#6b7785', weight: 0.6, opacity: 0.55, fill: false } }).addTo(map); map.attributionControl.addAttribution('Counties: U.S. Census Bureau'); }
  map.attributionControl.addAttribution('Plants: EIA-860M');

  var renderer = L.svg({ pane: 'nodes', padding: 0.5 });
  var defaultVals = [];
  NODES.forEach(function (n) { var w = win(n, hubFor(n.zone)); if (ok(w)) defaultVals.push(w.solar_weighted_basis); });
  var DOM = niceDom(defaultVals);
  var markers = {};
  NODES.forEach(function (n) {
    var h = hubFor(n.zone), w = win(n, h), has = ok(w), approx = n.type !== 'plant_eia860m';
    var mk = L.circleMarker([n.lat, n.lon], { renderer: renderer, radius: approx ? 5 : 6.5, weight: 1.4, color: approx ? '#5b6472' : '#ffffff', dashArray: approx ? '2 2' : null,
      fillColor: has ? colorFor(w.solar_weighted_basis, DOM) : '#c9ced3', fillOpacity: approx ? 0.6 : 0.95 });
    mk.bindTooltip('<b>' + esc(label(n)) + '</b><br><span class="muted">' + esc(n.id) + (approx ? ' &middot; approx. (county centroid)' : '') + '</span><br>' +
      (has ? '<b class="' + cls(w.solar_weighted_basis) + '">' + perMWh(w.solar_weighted_basis, true) + '/MWh</b> vs ' + esc(h) : 'Withheld: ' + esc(w ? w.withheld_reason : 'no data')),
      { className: 'nodetip', direction: 'top', offset: [0, -6], opacity: 1 });
    mk.on('click', function (e) { L.DomEvent.stopPropagation(e); setPin(n.lat, n.lon, { node: n.id }); });
    mk.addTo(map); markers[n.id] = mk;
  });
  $('maplegend').innerHTML = '<b>Solar node basis vs its zone hub</b><div class="lg-bar"></div><div class="lg-ends"><span>' + MINUS + '$' + DOM + ' below</span><span>0</span><span>+$' + DOM + ' above</span></div>' +
    '<div class="muted" style="margin-top:4px">$/MWh, solar-weighted, ' + (FULLYEAR ? '12 months' : 'window') + '. Dashed = approx. location.</div>';

  var pinIcon = L.divIcon({ className: '', iconSize: [34, 44], iconAnchor: [17, 42],
    html: '<div class="pin drop"><svg width="34" height="44" viewBox="0 0 34 44" aria-hidden="true"><path d="M17 1C8.2 1 1 8 1 16.7 1 28.5 17 43 17 43s16-14.5 16-26.3C33 8 25.8 1 17 1z" fill="#121722" stroke="#fff" stroke-width="2"/><circle cx="17" cy="16.5" r="6.5" fill="#f2b33d"/></svg></div>' });
  var pinMk = null, linkLine = null, ring = null;
  map.on('click', function (e) { setPin(e.latlng.lat, e.latlng.lng, {}); });
  $('pin-center').onclick = function () { var c = map.getCenter(); setPin(c.lat, c.lng, {}); };

  function drawPinLayers() {
    var p = state.pin, s = state.snap;
    if (!pinMk) {
      pinMk = L.marker([p.lat, p.lon], { icon: pinIcon, draggable: true, keyboard: true, title: 'Your site (drag to move)', alt: 'Your site pin', zIndexOffset: 1000 }).addTo(map);
      pinMk.on('dragend', function () { var ll = pinMk.getLatLng(); setPin(ll.lat, ll.lng, { noFly: true }); });
    } else pinMk.setLatLng([p.lat, p.lon]);
    if (linkLine) { map.removeLayer(linkLine); linkLine = null; }
    if (ring) { map.removeLayer(ring); ring = null; }
    if (!s) return;
    ring = L.circleMarker([s.n.lat, s.n.lon], { pane: 'link', radius: 13, weight: 2.5, color: '#121722', fill: false, interactive: false }).addTo(map);
    if (s.d > 0.05) {
      linkLine = L.polyline([[p.lat, p.lon], [s.n.lat, s.n.lon]], { pane: 'link', color: '#121722', weight: 2.2, dashArray: '6 6', opacity: 0.9, interactive: false }).addTo(map);
      linkLine.bindTooltip(km(s.d) + ' km \u00b7 ' + km(s.d * 0.621371) + ' mi', { permanent: true, direction: 'center', className: 'dist-label' }).openTooltip();
    }
  }

  /* ---------------- pin -> snap -> render ---------------- */
  function setPin(lat, lon, opt) {
    opt = opt || {};
    state.pin = { lat: lat, lon: lon };
    state.county = countyAt(lat, lon);
    state.chosen = opt.node || null;
    if (!state.county && !opt.node) state.snap = null;
    else if (opt.node && BYID[opt.node]) { var n = BYID[opt.node]; state.snap = { n: n, d: hav(lat, lon, n.lat, n.lon), rule: n.type === 'plant_eia860m' ? 'plant' : 'centroid', chosen: true }; }
    else state.snap = snap(lat, lon);
    if (state.hubAuto || HUBS.indexOf(state.hub) < 0) state.hub = state.snap ? hubFor(state.snap.n.zone) : (state.hub || HUBS[0]);
    $('maphint').classList.add('gone');
    drawPinLayers();
    if (!opt.noFly) {
      var pts = [[lat, lon]]; if (state.snap) pts.push([state.snap.n.lat, state.snap.n.lon]);
      var b = L.latLngBounds(pts);
      if (!map.getBounds().pad(-0.15).contains(b) || map.getZoom() < 7) map.flyToBounds(b.pad(0.6), { maxZoom: 8.5, duration: 0.6 });
    }
    renderAll();
    var narrow = window.innerWidth <= 1020;
    $('see-result').hidden = !narrow;
    if (narrow && opt.scroll) $('result').scrollIntoView({ behavior: 'smooth', block: 'start' });
    writeHash();
  }

  function renderAll() { renderCard(); renderBelow(); }

  /* ---------------- result card ---------------- */
  function verdictHtml(w) {
    if (!ok(w)) return '<span class="verdict na">Not enough history</span>';
    var v = w.solar_weighted_basis, h = esc(state.hub);
    // Neutral wording (PM-10): describes the node's past prices vs the hub; the +/-$1/MWh band is an assumption.
    var band = '<span class="vband">Band: &plusmn;$1.00/MWh <span class="tag tag-assume">Assumed</span></span>';
    if (v > 1) return '<span class="verdict up"><span aria-hidden="true">\u25B2</span> Above ' + h + ' historically</span>' + band;
    if (v < -1) return '<span class="verdict down"><span aria-hidden="true">\u25BC</span> Below ' + h + ' historically</span>' + band;
    return '<span class="verdict flat"><span aria-hidden="true">\u25CF</span> Near ' + h + ' historically</span>' + band;
  }
  function impactFor(w, mw) { return ok(w) && isNum(w.basis_impact_usd) ? w.basis_impact_usd / PMW * mw : null; }

  function renderEmpty() {
    $('rc').innerHTML = '<p class="eyebrow">How it works</p><h2 style="margin-bottom:10px">Three steps, about five seconds</h2>' +
      '<ol class="empty-steps"><li><div><b>Drop a pin where you would build</b><span class="muted">Click the map, search a county, city or plant, or paste lat, lon.</span></div></li>' +
      '<li><div><b>We snap to the nearest existing solar plant node</b><span class="muted">Straight-line, using cited plant locations (EIA-860M). It may not be the node your project would connect to.</span></div></li>' +
      '<li><div><b>See how that node compared with its hub</b><span class="muted">Solar-weighted basis in $/MWh, dollars for your MW, and when in the day it bites.</span></div></li></ol>' +
      '<div class="examples" style="color:var(--muted);margin-top:8px"><button type="button" class="chip light" data-q="Odessa">Odessa</button><button type="button" class="chip light" data-q="Hill County">Hill County</button><button type="button" class="chip light" data-q="Fayette County">Fayette County</button></div>';
    bindChips($('rc'));
  }

  function renderCard() {
    var rc = $('rc');
    rc.classList.remove('reveal'); void rc.offsetWidth; rc.classList.add('reveal');
    if (!state.pin) { renderEmpty(); return; }
    var p = state.pin, s = state.snap;
    var pinTxt = p.lat.toFixed(3) + ', ' + p.lon.toFixed(3);
    if (!s) {
      rc.innerHTML = '<p class="eyebrow">Your pin</p><p class="rc-node">' + pinTxt + '</p>' +
        '<p class="warn" style="margin-top:12px">That point is outside Texas, so there is no ERCOT solar node to compare. ERCOT runs most, but not all, of the Texas grid (El Paso and parts of the Panhandle and East Texas are outside it). Drop the pin inside Texas.</p>';
      return;
    }
    var n = s.n, hub = state.hub, w = win(n, hub), has = ok(w);
    var defHub = hubFor(n.zone);
    var h = '';
    h += '<div class="rc-head"><div style="min-width:0"><p class="eyebrow">' + (s.chosen ? 'Selected solar plant node' : 'Nearest existing solar plant node') + '</p>' +
      '<h2 class="rc-node">' + esc(label(n)) + '</h2><p class="rc-sub">' + (label(n) !== n.id ? esc(n.id) + ' &middot; ' : '') + (n.kv ? esc(n.kv) + ' kV' : '') + (n.zone ? ' &middot; ' + esc(n.zone) : '') + (n.county ? ' &middot; ' + esc(n.county) + ' County' : '') + '</p></div></div>';
    h += '<div class="verdict-row">' + verdictHtml(w) + '</div>';
    if (has) {
      h += '<div class="bignum"><span class="v ' + cls(w.solar_weighted_basis) + '">' + perMWh(w.solar_weighted_basis, true) + '</span><span class="u">per MWh vs ' + esc(hub) + ', solar-weighted</span></div>';
      h += '<p class="sentence">A <span class="mwfield"><button type="button" id="mw-dn" aria-label="Decrease plant size by 10 MW">&minus;</button><input id="mw" type="number" inputmode="numeric" min="1" max="5000" step="1" value="' + state.mw + '" aria-label="Plant size in MW AC"><span>MW</span><button type="button" id="mw-up" aria-label="Increase plant size by 10 MW">+</button></span> solar plant here would have earned <strong id="s-amt"></strong> than at ' + esc(hub) + ' ' + PERIOD + '.</p>';
    } else {
      h += '<div class="withheld"><b>Withheld for ' + esc(hub) + ':</b> ' + esc(w ? w.withheld_reason : 'no metrics in this data build') +
        (n.m && isNum(n.m.history_intervals) ? '. This node has ' + n.m.history_intervals.toLocaleString('en-US') + ' 15-minute intervals of price history in the data build' + (w && isNum(w.intervals_expected) ? ' (the window has ' + w.intervals_expected.toLocaleString('en-US') + ')' : '') + '.' : '.') +
        ' Missing intervals are never filled with zero. See nearby alternatives below.</div>';
    }
    h += '<p class="rc-where"><span>Your pin <b>' + pinTxt + '</b>' + (state.county ? ', ' + esc(state.county) + ' County' : '') + '</span><span>Node is <b>' + distTxt(s.d) + '</b> away</span>' +
      '<span>' + (n.type === 'plant_eia860m' ? 'Plant location: EIA-860M (' + esc(n.conf) + ' confidence)' : 'Approximate: county centroid') + '</span></p>';
    if (s.rule === 'centroid') h += '<p class="warn" style="margin-top:10px"><b>Approximate node location.</b> No plant-located solar node within ' + SNAP_KM + ' km, so this match uses a county centroid, not a plant coordinate.</p>';
    if (s.d > FAR_KM) h += '<p class="warn" style="margin-top:10px"><b>Far from any solar node (' + km(s.d) + ' km).</b> Prices here could differ a lot; treat this as a regional hint only.</p>';
    h += '<div class="rc-controls"><div><p class="seg-label">Technology</p><div class="seg" role="group" aria-label="Technology">' +
      '<button type="button" aria-pressed="true">Solar</button><button type="button" aria-disabled="true" id="tech-wind" title="Wind profiles are coming soon">Wind <small>soon</small></button></div></div>' +
      '<div><p class="seg-label">Compare with hub</p><div class="seg" role="group" aria-label="Hub" id="hubseg">' +
      HUBS.map(function (x) { return '<button type="button" data-hub="' + esc(x) + '" aria-pressed="' + (x === hub) + '"' + (x === defHub ? ' title="Default hub for ' + esc(n.zone) + '"' : '') + '>' + esc(x.replace(/^HB_/, '')) + (x === defHub ? '<small>zone</small>' : '') + '</button>'; }).join('') + '</div></div></div>';
    h += '<p class="note" id="wind-note" hidden>Wind is coming soon: it needs a wind generation profile so that basis is weighted by when turbines produce.</p>';
    if (has) {
      h += '<div class="stack" id="stack"></div>';
      h += rankHtml(w.solar_weighted_basis, hub);
      var hrs = isNum(w.intervals_expected) ? w.intervals_expected * 0.25 : null;
      h += '<div class="tiles">' +
        '<div class="tile"><div class="tl">Negative-price share</div><div class="tv">' + pct(w.negative_price_exposure) + '</div><div class="ts">of solar MWh made while node price &lt; $0 (a curtailment-risk proxy)</div></div>' +
        '<div class="tile"><div class="tl">Capture price, node vs hub</div><div class="tv">' + perMWh(w.node_capture_price) + '</div><div class="ts">vs ' + perMWh(w.hub_capture_price) + ' at ' + esc(hub) + ', $/MWh</div></div>' +
        '<div class="tile"><div class="tl">History used</div><div class="tv">' + pct(w.coverage, 2) + '</div><div class="ts">' + (isNum(w.intervals_used) ? w.intervals_used.toLocaleString('en-US') + ' of ' + w.intervals_expected.toLocaleString('en-US') + ' 15-min intervals' : '') + (WIN.length === 2 ? ', ' + isoLabel(WIN[0]) + ' to ' + isoLabel(WIN[1]) : '') + '</div></div></div>';
    }
    h += '<div class="disclaim"><p class="approx">Approximate. This is the straight-line nearest node, which may not be the electrically correct node for your site: real basis depends on the substation where you interconnect (your POI).</p>' +
      '<p class="approx nr">Results describe this node\'s historical prices, not the named plant\'s performance, and are not a recommendation.</p></div>';
    h += '<div class="rc-actions"><a class="btn small" href="map.html#node=' + encodeURIComponent(n.id) + '&hub=' + encodeURIComponent(hub) + '">Open in Map explorer</a><button type="button" class="btn small" id="copy-link">Copy link</button><button type="button" class="btn small ghost" id="clear-pin">Clear pin</button></div>';
    rc.innerHTML = h;

    var hs = $('hubseg'); if (hs) hs.addEventListener('click', function (e) { var b = e.target.closest('button[data-hub]'); if (!b) return; state.hub = b.getAttribute('data-hub'); state.hubAuto = state.hub === defHub; renderAll(); writeHash(); var nb = $('hubseg').querySelector('[data-hub="' + state.hub + '"]'); if (nb) nb.focus(); });
    $('tech-wind').onclick = function () { $('wind-note').hidden = false; };
    $('clear-pin').onclick = clearPin;
    $('copy-link').onclick = function () {
      var url = location.href, b = this;
      var done = function () { b.textContent = 'Link copied'; setTimeout(function () { b.textContent = 'Copy link'; }, 1600); };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(url).then(done, function () { prompt('Copy this link', url); });
      else prompt('Copy this link', url);
    };
    if (has) {
      var inp = $('mw');
      var setMw = function (v) { v = Math.max(1, Math.min(5000, Math.round(v || 0))); state.mw = v; return v; };
      inp.addEventListener('input', function () { if (inp.value === '') return; setMw(+inp.value); updateMw(); });
      inp.addEventListener('change', function () { inp.value = setMw(+inp.value || 100); updateMw(); writeHash(); });
      $('mw-dn').onclick = function () { inp.value = setMw(state.mw - 10); updateMw(); writeHash(); };
      $('mw-up').onclick = function () { inp.value = setMw(state.mw + 10); updateMw(); writeHash(); };
      updateMw();
    }
  }

  function updateMw() {
    var s = state.snap; if (!s) return;
    var w = win(s.n, state.hub);
    var imp = impactFor(w, state.mw), el = $('s-amt');
    if (el && isNum(imp)) { el.className = cls(imp); el.textContent = money(Math.abs(imp)) + (imp < 0 ? ' less' : ' more'); if (Math.abs(imp) < 0.5) el.textContent = 'about the same'; }
    renderStack(w);
    renderAlts();
  }

  function rankHtml(v, hub) {
    var a = ELIG[hub] || []; if (a.length < 2) return '';
    var lo = a[0], hi = a[a.length - 1], span = hi - lo || 1;
    var above = a.filter(function (x) { return x > v; }).length, below = a.filter(function (x) { return x < v; }).length;
    var pos = function (x) { return ((x - lo) / span * 100).toFixed(2) + '%'; };
    var ticks = a.map(function (x) { return '<span class="tk" style="left:' + pos(x) + ';background:' + (x < 0 ? '#1f5fa8' : '#b8470a') + '"></span>'; }).join('');
    var zero = lo < 0 && hi > 0 ? '<span class="zero" style="left:' + pos(0) + '"></span>' : '';
    return '<div class="rank"><div class="rank-top"><span><b>#' + (above + 1) + '</b> of ' + a.length + ' solar nodes with full-window data vs ' + esc(hub) + '</span><span class="muted">better than ' + Math.round(below / (a.length - 1) * 100) + '%</span></div>' +
      '<div class="strip" role="img" aria-label="This node ranks ' + (above + 1) + ' of ' + a.length + ', from ' + perMWh(lo, true) + ' to ' + perMWh(hi, true) + ' per MWh"><span class="axis"></span>' + zero + ticks +
      '<span class="me" style="left:' + pos(v) + ';background:' + (v < 0 ? '#1f5fa8' : '#b8470a') + '"></span></div>' +
      '<div class="strip-ends"><span>' + perMWh(lo, true) + ' worst</span><span>0</span><span>best ' + perMWh(hi, true) + '</span></div></div>';
  }

  /* revenue stack per MW-year: hub -> basis -> curtailment (when present) -> realized */
  function renderStack(w) {
    var el = $('stack'); if (!el || !ok(w)) return;
    var genMW = isNum(w.generation_mwh) ? w.generation_mwh / PMW : null;          // MWh per MW over the window
    var hrs = isNum(w.intervals_used) ? w.intervals_used * 0.25 : null;
    var cf = genMW && hrs ? genMW / hrs : null;
    var hubP = w.hub_capture_price, b = w.solar_weighted_basis, nodeP = w.node_capture_price;
    var hasC = isNum(w.curtailment_share), hasR = isNum(w.realized_price_usd_mwh);
    var delivered = genMW != null ? genMW * (hasC ? (1 - w.curtailment_share) : 1) : null;
    var rP = hasR ? w.realized_price_usd_mwh : nodeP;
    var rows = [
      { k: 'Hub price', s: 'solar-weighted ' + esc(state.hub), p: hubP, y: genMW != null ? hubP * genMW : null, bar: ['hub', 0, hubP] },
      { k: 'Basis effect', s: 'node minus hub', p: b, y: isNum(w.basis_impact_usd) ? w.basis_impact_usd / PMW : null, bar: [b < 0 ? 'dn' : 'up', Math.min(hubP, nodeP), Math.max(hubP, nodeP)], signed: true },
      hasC ? { k: 'Curtailment effect', s: pct(w.curtailment_share) + ' of MWh curtailed', p: hasR ? rP - nodeP : null, y: hasR && delivered != null ? rP * delivered - nodeP * genMW : null, bar: hasR ? [rP < nodeP ? 'dn' : 'up', Math.min(rP, nodeP), Math.max(rP, nodeP)] : null, signed: true }
           : { soon: true, k: 'Curtailment effect', s: 'ERCOT 60-day SCED estimate' },
      { total: true, k: hasR ? 'Realized' : 'Node price', s: hasR ? 'after curtailment' : 'before curtailment', p: rP, y: delivered != null ? rP * (hasR ? delivered : genMW) : null, bar: ['tot', 0, rP] }
    ];
    var vals = [0]; rows.forEach(function (r) { if (r.bar) { vals.push(r.bar[1], r.bar[2]); } });
    var lo = Math.min.apply(null, vals), hi = Math.max.apply(null, vals), sp = (hi - lo) || 1;
    var X = function (v) { return ((v - lo) / sp * 100).toFixed(2); };
    var unitY = FULLYEAR ? '$/MW-yr' : '$/MW (window)';
    var body = rows.map(function (r) {
      if (r.soon) return '<tr class="soon"><th scope="row">' + r.k + ' <span class="tag tag-soon">coming soon</span><br><small>' + r.s + '</small></th><td class="wf"><div class="wfbar"><i class="soon" style="left:' + X(Math.min(nodeP, hubP) * 0.92) + '%;width:' + Math.max(4, (Math.abs(nodeP) * 0.08) / sp * 100).toFixed(2) + '%"></i></div></td><td>&mdash;</td><td>&mdash;</td></tr>';
      var bar = r.bar ? '<i class="' + r.bar[0] + '" style="left:' + X(r.bar[1]) + '%;width:' + Math.max(0.6, (r.bar[2] - r.bar[1]) / sp * 100).toFixed(2) + '%"></i>' : '';
      return '<tr class="' + (r.total ? 'total' : '') + '"><th scope="row">' + (r.signed && r.p < 0 ? '&minus; ' : r.signed ? '+ ' : r.total ? '= ' : '') + r.k + '<br><small class="muted">' + r.s + '</small></th>' +
        '<td class="wf"><div class="wfbar">' + bar + '</div></td>' +
        '<td class="' + (r.signed ? cls(r.p) : '') + '">' + perMWh(r.p, !!r.signed) + '</td><td class="' + (r.signed ? cls(r.y) : '') + '">' + (r.signed ? (isNum(r.y) ? sgn(r.y) + full$(Math.abs(r.y)) : 'n/a') : full$(r.y)) + '</td></tr>';
    }).join('');
    var plant = isNum(rows[3].y) ? rows[3].y * state.mw : null;
    el.innerHTML = '<div class="stack-head"><h3>Revenue stack, per MW</h3><span class="muted" style="font-size:13px">energy only, ' + (FULLYEAR ? '12 months' : 'window') + '</span></div>' +
      '<table><thead><tr><th scope="col">Step</th><th scope="col"><span class="sr">Waterfall</span></th><th scope="col">$/MWh</th><th scope="col">' + unitY + '</th></tr></thead><tbody>' + body + '</tbody></table>' +
      '<p class="foot">' + (isNum(plant) ? 'For ' + state.mw.toLocaleString('en-US') + ' MW: <b>' + full$(plant) + '</b> ' + (hasR ? 'realized' : 'at node prices, before curtailment') + ' ' + PERIOD + '. ' : '') +
      (genMW != null ? 'Uses ' + Math.round(genMW).toLocaleString('en-US') + ' MWh per MW' + (cf ? ' (' + pct(cf, 1) + ' capacity factor)' : '') + ' from the hypothetical clear-sky profile, which overstates real output. ' : '') +
      '<span class="tag tag-calc">Calculated</span></p>';
  }

  /* ---------------- below the fold: monthly, hourly, alternatives ---------------- */
  function renderBelow() {
    var s = state.snap;
    $('below').hidden = !s;
    if (!s) return;
    renderMonthly(s.n); renderHourly(s.n); renderAlts();
  }

  var tip = $('tip');
  function showTip(e, html) {
    tip.innerHTML = html; tip.style.display = 'block';
    var r = e.target.getBoundingClientRect ? e.target.getBoundingClientRect() : null;
    var x = e.clientX != null && e.type.indexOf('mouse') === 0 ? e.clientX : (r ? r.left + r.width / 2 : 0);
    var y = e.clientY != null && e.type.indexOf('mouse') === 0 ? e.clientY : (r ? r.top : 0);
    var tw = tip.offsetWidth, th = tip.offsetHeight;
    tip.style.left = Math.max(8, Math.min(window.innerWidth - tw - 8, x - tw / 2)) + 'px';
    tip.style.top = Math.max(8, y - th - 12) + 'px';
  }
  function hideTip() { tip.style.display = 'none'; }
  function wireTips(host) {
    host.querySelectorAll('[data-tip]').forEach(function (el) {
      var h = el.getAttribute('data-tip');
      el.addEventListener('mousemove', function (e) { showTip(e, h); });
      el.addEventListener('mouseleave', hideTip);
      el.addEventListener('focus', function (e) { showTip(e, h); });
      el.addEventListener('blur', hideTip);
    });
  }
  function niceStep(span) { var st = [1, 2, 2.5, 5, 10, 20, 25, 50, 100, 200]; for (var i = 0; i < st.length; i++) if (span / st[i] <= 6) return st[i]; return 500; }
  function chartW(host) { var w = Math.round(host.clientWidth || 0); return w >= 260 ? Math.min(w, 760) : 600; }
  var rsT = null, lastW = window.innerWidth;
  window.addEventListener('resize', function () { if (Math.abs(window.innerWidth - lastW) < 2) return; lastW = window.innerWidth; clearTimeout(rsT); rsT = setTimeout(function () { if (state.snap) { renderMonthly(state.snap.n); renderHourly(state.snap.n); } }, 150); });
  function svgOpen(W, H, lab) { return '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(lab) + '">'; }

  function renderMonthly(n) {
    var hub = state.hub, hm = hubM(n, hub), host = $('month-chart');
    var mo = hm && hm.monthly ? hm.monthly : {};
    var keys = Object.keys(mo).sort();
    $('month-sub').textContent = n.id + ' vs ' + hub;
    if (!keys.length) { host.innerHTML = '<p class="withheld">No monthly data for this node and hub in this data build.</p>'; $('month-legend').innerHTML = ''; return; }
    var vals = keys.map(function (k) { var o = mo[k]; return o && !o.withheld_reason && isNum(o.solar_weighted_basis) ? o.solar_weighted_basis : null; });
    var mx = 1; vals.forEach(function (v) { if (v != null) mx = Math.max(mx, Math.abs(v)); });
    var step = niceStep(mx * 2); var top = Math.ceil(Math.max(0, Math.max.apply(null, vals.map(function (v) { return v == null ? 0 : v; }))) / step) * step;
    var bot = Math.floor(Math.min(0, Math.min.apply(null, vals.map(function (v) { return v == null ? 0 : v; }))) / step) * step;
    if (top === bot) { top = step; bot = -step; }
    var W = chartW(host), H = W < 480 ? 240 : 270, L0 = 46, R0 = 8, T0 = 12, B0 = 40, pw = W - L0 - R0, ph = H - T0 - B0;
    var y = function (v) { return T0 + ph * (top - v) / (top - bot); };
    var bw = pw / keys.length;
    var s = svgOpen(W, H, 'Monthly solar-weighted basis for ' + n.id + ' vs ' + hub);
    s += '<defs><pattern id="hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" fill="#f4f4f2"/><line x1="0" y1="0" x2="0" y2="6" stroke="#b9bec6" stroke-width="2"/></pattern></defs>';
    for (var t = bot; t <= top + 1e-9; t += step) s += '<line x1="' + L0 + '" x2="' + (W - R0) + '" y1="' + y(t) + '" y2="' + y(t) + '" stroke="' + (t === 0 ? '#121722' : '#e6e8ec') + '" stroke-width="' + (t === 0 ? 1.4 : 1) + '"/><text x="' + (L0 - 6) + '" y="' + (y(t) + 4) + '" text-anchor="end" font-size="11" fill="#5b6472">' + (t < 0 ? MINUS : t > 0 ? '+' : '') + '$' + Math.abs(t) + '</text>';
    keys.forEach(function (k, i) {
      var o = mo[k], v = vals[i], x = L0 + i * bw + bw * 0.16, w0 = bw * 0.68;
      var partial = o && isNum(o.intervals_expected) && o.intervals_expected < 2600;
      var p = k.split('-'), lab = MON[+p[1] - 1] + ' ' + p[0];
      if (v == null) {
        s += '<rect class="bar" tabindex="0" x="' + x + '" y="' + y(top) + '" width="' + w0 + '" height="' + (y(bot) - y(top)) + '" fill="url(#hatch)" opacity=".8" data-tip="<b>' + lab + '</b><br>Withheld: ' + esc(o && o.withheld_reason || 'no data') + '" aria-label="' + lab + ': withheld"/>';
        s += '<text x="' + (x + w0 / 2) + '" y="' + (y(0) - 4) + '" text-anchor="middle" font-size="10" fill="#5b6472">n/a</text>';
      } else {
        var yy = Math.min(y(v), y(0)), hh = Math.max(1.5, Math.abs(y(v) - y(0)));
        var tipH = '<b>' + lab + (partial ? ' (partial month)' : '') + '</b><br>' + perMWh(v, true) + '/MWh solar-weighted' + (isNum(o.simple_avg_basis) ? '<br>simple avg ' + perMWh(o.simple_avg_basis, true) : '') + (isNum(o.intervals_used) ? '<br>' + o.intervals_used.toLocaleString('en-US') + ' / ' + o.intervals_expected.toLocaleString('en-US') + ' intervals' : '');
        s += '<rect class="bar" tabindex="0" x="' + x + '" y="' + yy + '" width="' + w0 + '" height="' + hh + '" rx="2" fill="' + (v < 0 ? '#1f5fa8' : '#b8470a') + '" opacity="' + (partial ? 0.45 : 1) + '"' + (partial ? ' stroke="' + (v < 0 ? '#1f5fa8' : '#b8470a') + '" stroke-dasharray="3 2"' : '') + ' data-tip="' + esc(tipH) + '" aria-label="' + lab + ': ' + perMWh(v, true) + ' per MWh' + (partial ? ', partial month' : '') + '"/>';
      }
      var showYear = i === 0 || p[1] === '01';
      var thin = bw < 30 && i % 2 === 1 && !showYear;
      if (!thin) s += '<text x="' + (x + w0 / 2) + '" y="' + (H - B0 + 16) + '" text-anchor="middle" font-size="11" fill="#3c4554">' + monShort(k) + '</text>';
      if (showYear) s += '<text x="' + (x + w0 / 2) + '" y="' + (H - B0 + 30) + '" text-anchor="middle" font-size="10" fill="#5b6472">' + p[0] + '</text>';
    });
    s += '</svg>';
    host.innerHTML = s; wireTips(host);
    $('month-legend').innerHTML = '<span><i style="background:#b8470a"></i>Node above hub</span><span><i style="background:#1f5fa8"></i>Node below hub</span><span><i style="background:#9aa2ad;opacity:.5;outline:1px dashed #5b6472"></i>Partial month</span><span><i style="background:repeating-linear-gradient(45deg,#b9bec6 0 2px,#f4f4f2 2px 5px)"></i>Withheld (coverage &lt; 95%)</span>';
  }

  function arr24(a) { if (Array.isArray(a) && a.length === 24) return a; if (a && typeof a === 'object') { var o = []; for (var i = 0; i < 24; i++) o.push(a[i] != null ? a[i] : a[String(i)]); return o.length === 24 ? o : null; } return null; }
  function renderHourly(n) {
    var hub = state.hub, hm = hubM(n, hub), host = $('hour-chart');
    var avg = hm ? arr24(hm.hour_avg_basis) : null, sw = hm ? arr24(hm.hour_sw_basis) : null, gen = arr24(META.hour_gen_mwh);
    if (!avg && !sw) {
      host.innerHTML = '<div class="withheld">Hour-of-day basis is not in this data build yet. It will appear here automatically when <code>map_data.js</code> includes <code>hour_avg_basis</code> / <code>hour_sw_basis</code>.</div>';
      $('hour-insight').textContent = ''; $('hour-legend').innerHTML = ''; return;
    }
    var v = []; for (var i = 0; i < 24; i++) { var a = sw && isNum(sw[i]) ? sw[i] : null, b = avg && isNum(avg[i]) ? avg[i] : null; v.push({ h: i, sw: a, avg: b, val: a != null ? a : b, day: a != null, g: gen && isNum(gen[i]) ? gen[i] : null }); }
    var mx = 1; v.forEach(function (o) { if (o.val != null) mx = Math.max(mx, Math.abs(o.val)); });
    var step = niceStep(mx * 2);
    var top = Math.ceil(Math.max(0, Math.max.apply(null, v.map(function (o) { return o.val || 0; }))) / step) * step;
    var bot = Math.floor(Math.min(0, Math.min.apply(null, v.map(function (o) { return o.val || 0; }))) / step) * step;
    if (top === bot) { top = step; bot = -step; }
    var W = chartW(host), H = W < 480 ? 240 : 270, L0 = 46, R0 = 8, T0 = 12, B0 = 34, pw = W - L0 - R0, ph = H - T0 - B0;
    var y = function (x) { return T0 + ph * (top - x) / (top - bot); };
    var bw = pw / 24;
    var s = svgOpen(W, H, 'Basis by hour of day for ' + n.id + ' vs ' + hub);
    var gmax = 0; v.forEach(function (o) { if (o.g > gmax) gmax = o.g; });
    var gtot = 0; v.forEach(function (o) { if (o.g) gtot += o.g; });
    if (gmax > 0) {
      var path = 'M' + L0 + ' ' + (T0 + ph);
      v.forEach(function (o, i) { path += ' L' + (L0 + (i + 0.5) * bw) + ' ' + (T0 + ph - ph * 0.92 * (o.g || 0) / gmax); });
      path += ' L' + (W - R0) + ' ' + (T0 + ph) + ' Z';
      s += '<path d="' + path + '" fill="#f2b33d" opacity=".22"/>';
    }
    for (var t = bot; t <= top + 1e-9; t += step) s += '<line x1="' + L0 + '" x2="' + (W - R0) + '" y1="' + y(t) + '" y2="' + y(t) + '" stroke="' + (t === 0 ? '#121722' : '#e6e8ec') + '" stroke-width="' + (t === 0 ? 1.4 : 1) + '"/><text x="' + (L0 - 6) + '" y="' + (y(t) + 4) + '" text-anchor="end" font-size="11" fill="#5b6472">' + (t < 0 ? MINUS : t > 0 ? '+' : '') + '$' + Math.abs(t) + '</text>';
    v.forEach(function (o, i) {
      if (o.val == null) return;
      var x = L0 + i * bw + bw * 0.14, w0 = bw * 0.72, yy = Math.min(y(o.val), y(0)), hh = Math.max(1.5, Math.abs(y(o.val) - y(0)));
      var c = o.val < 0 ? '#1f5fa8' : '#b8470a';
      var tipH = '<b>' + hourLabel(o.h) + '&ndash;' + hourLabel((o.h + 1) % 24) + '</b> Central<br>' + (o.day ? 'solar-weighted ' + perMWh(o.sw, true) + '/MWh<br>' : '') + (o.avg != null ? 'all-interval avg ' + perMWh(o.avg, true) + '/MWh' : '') + (gtot && o.g ? '<br>' + pct(o.g / gtot, 1) + ' of daily solar energy' : o.day ? '' : '<br>no solar output');
      s += '<rect class="bar" tabindex="0" x="' + x + '" y="' + yy + '" width="' + w0 + '" height="' + hh + '" rx="1.5" fill="' + c + '" opacity="' + (o.day ? 1 : 0.28) + '" data-tip="' + esc(tipH) + '" aria-label="' + hourLabel(o.h) + ': ' + perMWh(o.val, true) + ' per MWh' + (o.day ? ' solar-weighted' : ', no solar output') + '"/>';
    });
    for (var hh2 = 0; hh2 < 24; hh2 += 3) s += '<text x="' + (L0 + (hh2 + 0.5) * bw) + '" y="' + (H - B0 + 16) + '" text-anchor="middle" font-size="11" fill="#3c4554">' + hourShort(hh2) + '</text>';
    s += '</svg>';
    host.innerHTML = s; wireTips(host);
    $('hour-legend').innerHTML = '<span><i style="background:#1f5fa8"></i>Below hub</span><span><i style="background:#b8470a"></i>Above hub</span><span><i style="background:#9aa2ad;opacity:.35"></i>Night (no solar output; all-interval average)</span>' + (gmax > 0 ? '<span><i style="background:#f2b33d;opacity:.45"></i>Solar output shape (hypothetical, own scale)</span>' : '');
    // insight: hour with the largest $ effect = |solar-weighted basis| x solar MWh in that hour
    var best = null;
    v.forEach(function (o) { if (o.day && o.g && gtot && o.g / gtot >= 0.02) { var eff = o.sw * o.g; if (!best || Math.abs(eff) > Math.abs(best.eff)) best = { o: o, eff: eff }; } });
    if (!best) v.forEach(function (o) { if (o.day && (!best || Math.abs(o.sw) > Math.abs(best.o.sw))) best = { o: o, eff: o.sw }; });
    var ins = $('hour-insight');
    if (best) {
      var o = best.o;
      ins.innerHTML = 'Biggest dollar effect at <b>' + hourLabel(o.h) + '&ndash;' + hourLabel((o.h + 1) % 24) + '</b>: basis <b class="' + cls(o.sw) + '">' + perMWh(o.sw, true) + '/MWh</b>' + (gtot && o.g ? ' while the plant makes ' + pct(o.g / gtot, 0) + ' of its daily energy.' : '.');
    } else ins.textContent = '';
  }

  function renderAlts() {
    var s = state.snap, ul = $('alts'); if (!s || !ul) return;
    var hub = state.hub, cw = win(s.n, hub), cur = impactFor(cw, state.mw), p = state.pin;
    var cand = NODES.filter(function (n) { return n.id !== s.n.id && ok(win(n, hub)); })
      .map(function (n) { return { n: n, d: hav(p.lat, p.lon, n.lat, n.lon) }; })
      .sort(function (a, b) { return a.d - b.d; }).slice(0, 5);
    $('alt-sub').textContent = 'vs ' + hub + ', ' + state.mw.toLocaleString('en-US') + ' MW';
    if (!cand.length) { ul.innerHTML = '<li class="muted">No other located nodes with full-window data for ' + esc(hub) + '.</li>'; $('alt-insight').textContent = ''; return; }
    var bestAlt = null;
    ul.innerHTML = cand.map(function (c, i) {
      var w = win(c.n, hub), imp = impactFor(w, state.mw);
      var diff = isNum(cur) ? imp - cur : null;
      var show = isNum(diff) ? diff : imp;
      if (isNum(diff) && diff > 0 && (!bestAlt || diff > bestAlt.diff)) bestAlt = { c: c, diff: diff };
      var approx = c.n.type !== 'plant_eia860m';
      return '<li><button type="button" class="alt ' + (show > 0 ? 'better' : show < 0 ? 'worse' : '') + '" data-node="' + esc(c.n.id) + '">' +
        '<span><span class="an">' + esc(label(c.n)) + '</span><br><span class="am">' + (label(c.n) !== c.n.id ? esc(c.n.id) + ' &middot; ' : '') + distTxt(c.d) + ' from pin' + (approx ? ' &middot; approx. location' : '') + ' &middot; basis <span class="' + cls(w.solar_weighted_basis) + '">' + perMWh(w.solar_weighted_basis, true) + '/MWh</span></span></span>' +
        '<span class="ad ' + cls(show) + '">' + money(show, true) + '<small>' + (isNum(diff) ? 'vs your node' : 'vs hub') + ', ' + (FULLYEAR ? 'per yr' : 'window') + '</small></span></button></li>';
    }).join('');
    ul.querySelectorAll('button[data-node]').forEach(function (b) { b.onclick = function () { var n = BYID[b.getAttribute('data-node')]; setPin(n.lat, n.lon, { node: n.id, scroll: true }); }; });
    var ins = $('alt-insight');
    if (!isNum(cur)) ins.innerHTML = 'Your node has no full-window result for ' + esc(hub) + '. Here are the nearest nodes that do.';
    else if (bestAlt) ins.innerHTML = 'The node at <b>' + esc(label(bestAlt.c.n)) + '</b> (' + km(bestAlt.c.d) + ' km from your pin) earned <b class="pos">' + money(bestAlt.diff, false) + '</b> more ' + PERIOD + ' for ' + state.mw.toLocaleString('en-US') + ' MW. <span class="muted">A historical comparison of existing plant nodes, not an available interconnection.</span>';
    else ins.innerHTML = 'Your node did at least as well as the ' + cand.length + ' nearest alternatives vs ' + esc(hub) + '.';
  }

  function clearPin() {
    state.pin = null; state.snap = null; state.chosen = null; state.hubAuto = true;
    if (pinMk) { map.removeLayer(pinMk); pinMk = null; }
    if (linkLine) { map.removeLayer(linkLine); linkLine = null; }
    if (ring) { map.removeLayer(ring); ring = null; }
    $('maphint').classList.remove('gone'); $('see-result').hidden = true;
    renderAll(); history.replaceState(null, '', location.pathname + location.search); fitTX();
  }

  /* ---------------- search ---------------- */
  // Approximate city centers (navigation convenience only; never used in any metric).
  var CITIES = [['Abilene', 32.449, -99.733], ['Alpine', 30.358, -103.661], ['Amarillo', 35.222, -101.831], ['Austin', 30.267, -97.743], ['Big Spring', 32.250, -101.479],
    ['Brownsville', 25.901, -97.497], ['Bryan', 30.674, -96.370], ['Corpus Christi', 27.800, -97.396], ['Dallas', 32.777, -96.797], ['Del Rio', 29.362, -100.897],
    ['El Paso', 31.762, -106.485], ['Fort Stockton', 30.894, -102.879], ['Fort Worth', 32.755, -97.331], ['Houston', 29.760, -95.370], ['Laredo', 27.506, -99.507],
    ['Lubbock', 33.578, -101.855], ['McCamey', 31.133, -102.224], ['Midland', 31.997, -102.078], ['Monahans', 31.594, -102.892], ['Odessa', 31.846, -102.368],
    ['Pecos', 31.423, -103.493], ['San Angelo', 31.464, -100.437], ['San Antonio', 29.424, -98.494], ['Sweetwater', 32.471, -100.406], ['Tyler', 32.351, -95.301],
    ['Victoria', 28.805, -97.004], ['Waco', 31.549, -97.146], ['Wichita Falls', 33.914, -98.494]];
  var IDX = [];
  COUNTIES.forEach(function (c) { if (c.c) IDX.push({ kind: 'County', label: c.name + ' County', key: (c.name + ' county').toLowerCase(), lat: c.c[0], lon: c.c[1] }); });
  CITIES.forEach(function (c) { IDX.push({ kind: 'City', label: c[0], sub: 'approx. city center', key: c[0].toLowerCase(), lat: c[1], lon: c[2] }); });
  NODES.forEach(function (n) {
    if (n.plant) IDX.push({ kind: 'Plant', label: n.plant, sub: n.id + (n.county ? ' \u00b7 ' + n.county + ' County' : '') + (n.type !== 'plant_eia860m' ? ' \u00b7 approx.' : ''), key: n.plant.toLowerCase(), lat: n.lat, lon: n.lon, node: n.id });
    IDX.push({ kind: 'Node', label: n.id, sub: n.plant || '', key: n.id.toLowerCase(), lat: n.lat, lon: n.lon, node: n.id });
  });
  function parseLL(q) {
    var m = String(q).trim().match(/^\(?\s*(-?\d{1,3}(?:\.\d+)?)\s*[,;\s]\s*(-?\d{1,3}(?:\.\d+)?)\s*\)?$/);
    if (!m) return null;
    var a = +m[1], b = +m[2];
    if (Math.abs(a) > 90 && Math.abs(b) <= 90) { var t = a; a = b; b = t; }   // lon, lat order
    if (a < 0 && b > 0) { var t2 = a; a = b; b = t2; }                         // Texas: lat > 0, lon < 0
    if (Math.abs(a) > 90 || Math.abs(b) > 180) return null;
    return { kind: 'Coordinates', label: a.toFixed(4) + ', ' + b.toFixed(4), sub: 'drop a pin here', lat: a, lon: b };
  }
  function query(q) {
    q = String(q || '').trim(); if (!q) return [];
    var ll = parseLL(q); if (ll) return [ll];
    var k = q.toLowerCase().replace(/\s+county$/, '');
    var hits = [];
    IDX.forEach(function (it) { var i = it.key.indexOf(k); if (i >= 0) hits.push({ it: it, sc: (i === 0 ? 0 : 1) + ({ County: 0, City: 0.1, Plant: 0.2, Node: 0.3 }[it.kind]) + it.key.length / 1000 }); });
    hits.sort(function (a, b) { return a.sc - b.sc; });
    var seen = {}, out = [];
    hits.forEach(function (h) { var key = h.it.kind + h.it.label; if (!seen[key] && out.length < 8) { seen[key] = 1; out.push(h.it); } });
    return out;
  }
  var input = $('search-input'), list = $('search-list'), results = [], active = -1;
  function openList(items) {
    results = items; active = items.length ? 0 : -1;
    if (!input.value.trim()) { closeList(); return; }
    list.innerHTML = items.length ? items.map(function (it, i) {
      return '<li role="option" id="opt-' + i + '" aria-selected="' + (i === active) + '" data-i="' + i + '"><span class="kind">' + it.kind + '</span><span class="lbl">' + esc(it.label) + (it.sub ? '<small>' + esc(it.sub) + '</small>' : '') + '</span></li>';
    }).join('') : '<li class="empty" role="option" aria-disabled="true">No Texas county, city, plant or node matches. Try "Reeves County" or "31.4, -103.5".</li>';
    list.hidden = false; input.setAttribute('aria-expanded', 'true');
    input.setAttribute('aria-activedescendant', active >= 0 ? 'opt-' + active : '');
  }
  function closeList() { list.hidden = true; input.setAttribute('aria-expanded', 'false'); input.removeAttribute('aria-activedescendant'); }
  function setActive(i) {
    if (!results.length) return; active = (i + results.length) % results.length;
    list.querySelectorAll('li[role=option]').forEach(function (li, j) { li.setAttribute('aria-selected', j === active); if (j === active) li.scrollIntoView({ block: 'nearest' }); });
    input.setAttribute('aria-activedescendant', 'opt-' + active);
  }
  function choose(it) {
    if (!it) return;
    closeList(); input.value = it.label;
    setPin(it.lat, it.lon, { node: it.node, scroll: true });
    if (it.kind === 'County' || it.kind === 'City' || it.kind === 'Coordinates') { /* fly handled in setPin */ }
  }
  input.addEventListener('input', function () { openList(query(input.value)); });
  input.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowDown') { e.preventDefault(); if (list.hidden) openList(query(input.value)); else setActive(active + 1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(active - 1); }
    else if (e.key === 'Enter') { e.preventDefault(); var r = results.length ? results : query(input.value); choose(r[Math.max(0, active)] || r[0]); }
    else if (e.key === 'Escape') { closeList(); }
  });
  list.addEventListener('mousedown', function (e) { var li = e.target.closest('li[data-i]'); if (li) { e.preventDefault(); choose(results[+li.getAttribute('data-i')]); } });
  document.addEventListener('click', function (e) { if (!e.target.closest('.search')) closeList(); });
  $('search-go').onclick = function () { var r = query(input.value); if (r.length) choose(r[0]); else { input.focus(); openList(r); } };
  function bindChips(root) {
    root.querySelectorAll('[data-q]').forEach(function (b) { b.addEventListener('click', function () { var r = query(b.getAttribute('data-q')); input.value = b.getAttribute('data-q'); if (r.length) choose(r[0]); }); });
  }
  bindChips(document.querySelector('.examples'));

  /* ---------------- hash (shareable links) ---------------- */
  function writeHash() {
    if (!state.pin) return;
    var h = 'pin=' + state.pin.lat.toFixed(4) + ',' + state.pin.lon.toFixed(4) + '&mw=' + state.mw;
    if (!state.hubAuto) h += '&hub=' + state.hub;
    if (state.chosen) h += '&node=' + state.chosen;
    history.replaceState(null, '', '#' + h);
  }
  function readHash() {
    var q = {}; location.hash.replace(/^#/, '').split('&').forEach(function (kv) { var p = kv.split('='); if (p[0]) q[p[0]] = decodeURIComponent(p[1] || ''); });
    if (q.mw && +q.mw > 0) state.mw = Math.min(5000, Math.round(+q.mw));
    if (q.hub && HUBS.indexOf(q.hub) >= 0) { state.hub = q.hub; state.hubAuto = false; }
    var ll = q.pin ? parseLL(q.pin) : null;
    if (ll) setPin(ll.lat, ll.lon, { node: q.node && BYID[q.node] ? q.node : null });
  }

  /* ---------------- hero stats + footer ---------------- */
  (function () {
    var total = MD && MD.nodes ? Object.keys(MD.nodes).length : 0;
    var plants = NODES.filter(function (n) { return n.type === 'plant_eia860m'; }).length, approx = NODES.length - plants;
    var st = [];
    if (total) st.push('<span><b>' + total + '</b>ERCOT solar nodes</span>');
    if (NODES.length) st.push('<span><b>' + plants + ' + ' + approx + '</b>mapped (plant + approx.)</span>');
    if (WIN.length === 2) st.push('<span><b>' + (FULLYEAR ? '12 months' : WIN_DAYS + ' days') + '</b>of 15-min prices to ' + isoLabel(WIN[1]) + '</span>');
    if (HUBS.length) st.push('<span><b>' + HUBS.length + ' hubs</b>' + HUBS.map(function (h) { return h.replace(/^HB_/, ''); }).join(' \u00b7 ') + '</span>');
    $('hero-stats').innerHTML = st.join('');
    if (META.profile_id) $('m-profile').textContent = META.profile_id;
    var f = [];
    if (WIN.length === 2) f.push('Window: ' + isoLabel(WIN[0]) + ' to ' + isoLabel(WIN[1]) + ' (operating days, America/Chicago). Prices: ' + esc(String(META.price || 'ERCOT NP6-905-CD 15-minute RT SPP')) + '.');
    f.push('Profile: ' + esc(META.profile_id || 'clear-sky-v1') + ' (hypothetical, ' + esc(PMW) + ' MW AC). Calc ' + esc(META.calc_version || '?') + (META.generated ? ', generated ' + esc(META.generated) : '') + '.');
    f.push('Historical basis is not a forecast and not a curtailment estimate. Plant locations (EIA-860M) are a proxy for the electrical node.');
    f.push('Results describe prices at ERCOT nodes, not the performance of any named plant, and are not investment advice or a recommendation. Not affiliated with ERCOT or any plant owner.');
    f.push('Photo credit (hero): Big Star Solar Project, Bastrop County, Texas, by <a href="https://commons.wikimedia.org/wiki/File:Big_Star_Solar_Project_Bastrop_County_Texas_2025.jpg">Nv8200p</a>, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>. <a href="assets/CREDITS.md">All image credits</a>. Basemap &copy; OpenStreetMap contributors / Esri. Counties: U.S. Census Bureau.');
    $('sc-footer').innerHTML = f.map(function (x) { return '<p>' + x + '</p>'; }).join('');
  })();

  renderAll();
  readHash();
  window.__sitecheck = { map: map, state: state, setPin: setPin, query: query };
})();
