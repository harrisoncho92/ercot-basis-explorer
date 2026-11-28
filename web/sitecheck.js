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
  var SNAP_KM = 60;
  /* Display rules [A] (docs/REVIEW_SYNTHESIS.md RS-04 / RS-21 / RS-31; the modeller's DATA_CONTRACT "Site check display rules" (D6) overrides these). */
  var CONF = { HIGH_KM: 15, MED_KM: 50, NEIGHBOURS: 3 };   // match confidence: High <= 15 km + high-confidence plant + neighbours agree; Low > 50 km or county center
  var SEVERE = { BASIS: -5, CAPTURE: 0.8 };                  // severity cue: basis < -$5/MWh or capture ratio < 80%
  var CF_MIN = 0.12;                                          // hide $/MW when potential MWh / (cap_mw x hours) < 12% (bad capacity proxy, modeller fixing)
  var WIND_MIN = 20;                                          // enable the Wind toggle at >= 20 located wind nodes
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
  var WIN_LBL = WIN.length === 2 ? isoLabel(WIN[0]) + ' to ' + isoLabel(WIN[1]) : '12-month window';
  var WIN_FROM_TO = WIN_LBL;
  /* SCED (actual-output) window label, from meta.sced only */
  var SCED = (function () {
    var m = META.sced || {}, d = m.window_central_days || [];
    if (d.length !== 2) return { label: 'window not in this data build', short: 'SCED window' };
    var ex = [], e = new Date(d[1] + 'T12:00:00Z'), end = WIN.length === 2 ? new Date(WIN[1] + 'T12:00:00Z') : e;
    var cur = new Date(Date.UTC(e.getUTCFullYear(), e.getUTCMonth() + 1, 1));
    while (cur <= end && ex.length < 12) { ex.push(MON[cur.getUTCMonth()]); cur = new Date(Date.UTC(cur.getUTCFullYear(), cur.getUTCMonth() + 1, 1)); }
    var shortL = function (s) { var p = s.split('-'); return MON[+p[1] - 1] + ' ' + (+p[2]) + ', ' + p[0]; };
    var lab = shortL(d[0]) + ' \u2013 ' + shortL(d[1]);
    var days = isNum(m.days_available) && isNum(m.calendar_days) ? m.days_available + ' of ' + m.calendar_days + ' days with data' : '';
    return { dates: lab, label: lab + (days ? ', ' + days : '') + (ex.length ? ', excludes ' + (ex.length > 1 ? ex[0] + '\u2013' + ex[ex.length - 1] : ex[0]) : ''),
      short: shortL(d[0]).replace(/, \d{4}$/, '') + ' \u2013 ' + shortL(d[1]) };
  })();

  /* ---------------- data model ---------------- */
  var NODES = []; var BYID = {};
  function buildNodes() {
    NODES = []; BYID = {};
    Object.keys(LOC).forEach(function (id) {
      var l = LOC[id], md = MD && MD.nodes ? MD.nodes[id] : null;
      var n = { id: id, lat: l.lat, lon: l.lon, type: l.type, conf: l.conf, plant: l.plant, county: l.county, mw: l.mw, kv: l.kv || (md && md.kv), sub: l.sub || (md && md.substation),
        zone: l.zone || (md && md.load_zone) || '', m: md, tech: (md && md.tech) || l.tech || 'solar' };
      BYID[id] = n;
      // located nodes that are in the price data; located-but-missing IDs are left out of snapping (never shown as zero)
      if (isNum(n.lat) && isNum(n.lon) && n.type !== 'unmapped' && (!MD || md)) NODES.push(n);
    });
  }
  buildNodes();
  function techOf(n) { return n.tech === 'solar' ? 'solar' : 'wind'; }      // tech "both" (solar + wind on one RN) has no clear-sky metrics, so it is treated as wind
  function pool() { return NODES.filter(function (n) { return techOf(n) === state.tech; }); }
  var WIND_LOCATED = Object.keys(LOC).filter(function (id) { var l = LOC[id]; return (l.tech === 'wind' || l.tech === 'both') && l.type === 'plant_eia860m' && l.location_verified !== false && isNum(l.lat) && isNum(l.lon); }).length;
  var WIND_ON = WIND_LOCATED >= WIND_MIN;
  var WIND_DATA_NODES = META.sced_system_by_tech ? ((META.sced_system_by_tech.wind || {}).nodes || 0) + ((META.sced_system_by_tech.both || {}).nodes || 0) : 0;
  /* capacity proxy sanity: potential MWh / (cap_mw x hours used); a flag from the modeller wins when present */
  function capOk(n) {
    var sc = n && n.m && n.m.sced; if (!sc) return false;
    if (('cap_flag' in sc) && (Array.isArray(sc.cap_flag) ? sc.cap_flag.length : sc.cap_flag)) return false;
    if (sc.cap_suspect || sc.cap_ok === false) return false;
    if ('potential_cf' in sc) return isNum(sc.potential_cf) && sc.potential_cf >= CF_MIN;
    if (!isNum(sc.potential_mwh) || !isNum(sc.cap_mw) || !isNum(sc.days_used) || sc.cap_mw <= 0 || sc.days_used <= 0) return false;
    return sc.potential_mwh / (sc.cap_mw * sc.days_used * 24) >= CF_MIN;
  }
  function hubFor(zone) {
    if (META.hub_for_zone && META.hub_for_zone[zone]) return META.hub_for_zone[zone];
    var guess = zone ? 'HB_' + String(zone).replace(/^LZ_/, '') : '';   // fallback when meta.hub_for_zone is absent
    return HUBS.indexOf(guess) >= 0 ? guess : (HUBS[0] || '');
  }
  function hubM(n, hub) { return n && n.m && n.m.metrics ? n.m.metrics[hub] : null; }
  function win(n, hub) { var h = hubM(n, hub); return h ? h.window : null; }
  function ok(w) { return !!(w && !w.withheld_reason && isNum(w.solar_weighted_basis)); }
  function label(n) { return n.type === 'plant_eia860m' && n.plant ? n.plant : n.id; }
  /* Headline metric. Solar: 12-month clear-sky solar-weighted basis. Wind (and "both"): actual-output basis over the SCED window
     (clear-sky is n/a for wind, DATA_CONTRACT v0.2). impact(mw) is display arithmetic only (MW scaling). */
  function head(n, hub) {
    var hm = hubM(n, hub);
    if (techOf(n) === 'solar') {
      var w = hm ? hm.window : null, g = ok(w);
      return { kind: 'clear', ok: g, v: g ? w.solar_weighted_basis : null, w: w, withheld: w ? w.withheld_reason : 'no metrics in this data build',
        impact: function (mw) { return impactFor(w, mw); } };
    }
    var s = hm ? hm.sced : null, sc = n.m && n.m.sced, good = !!(s && !s.withheld_reason && isNum(s.basis_actual));
    return { kind: 'actual', ok: good, v: good ? s.basis_actual : null, s: s,
      withheld: !sc ? 'no plant-level output data for this node' : (s && s.withheld_reason) || sc.withheld_reason || 'no data',
      impact: function (mw) { return good && capOk(n) && s.stack_usd_per_mw_window && isNum(s.stack_usd_per_mw_window.basis_effect) ? s.stack_usd_per_mw_window.basis_effect * mw : null; } };
  }
  var ELIG = {}, ELIGW = {};   // hub -> sorted headline basis of every node with a full window (located or not), solar and wind separately
  function buildElig() {
    HUBS.forEach(function (h) {
      var a = [], b = [];
      if (MD && MD.nodes) Object.keys(MD.nodes).forEach(function (id) {
        var H = head({ id: id, m: MD.nodes[id], tech: MD.nodes[id].tech || 'solar' }, h);
        if (H.ok) (H.kind === 'clear' ? a : b).push(H.v);
      });
      ELIG[h] = a.sort(function (x, y) { return x - y; }); ELIGW[h] = b.sort(function (x, y) { return x - y; });
    });
  }
  buildElig();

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
    pool().forEach(function (n) {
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
  var state = { pin: null, county: null, snap: null, hub: null, hubAuto: true, mw: 100, chosen: null, pinKind: null, tech: 'solar', annual: false, hubsOpen: false, sameOnly: false };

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
  function drawMarkers() {
    Object.keys(markers).forEach(function (k) { map.removeLayer(markers[k]); }); markers = {};
    pool().forEach(function (n) {
      var h = hubFor(n.zone), H = head(n, h), has = H.ok, approx = n.type !== 'plant_eia860m';
      var mk = L.circleMarker([n.lat, n.lon], { renderer: renderer, radius: approx ? 5 : 6.5, weight: 1.4, color: approx ? '#5b6472' : '#ffffff', dashArray: approx ? '2 2' : null,
        fillColor: has ? colorFor(H.v, DOM) : '#c9ced3', fillOpacity: approx ? 0.6 : 0.95 });
      mk.bindTooltip('<b>' + esc(label(n)) + '</b><br><span class="muted">' + esc(n.id) + (approx ? ' &middot; approx. (county center)' : '') + '</span><br>' +
        (has ? '<b class="' + cls(H.v) + '">' + perMWh(H.v, true) + '/MWh</b> vs ' + esc(h) : 'Withheld: ' + esc(H.withheld)),
        { className: 'nodetip', direction: 'top', offset: [0, -6], opacity: 1 });
      mk.on('click', function (e) { L.DomEvent.stopPropagation(e); setPin(n.lat, n.lon, { node: n.id, from: 'map' }); });
      mk.addTo(map); markers[n.id] = mk;
    });
    $('maplegend').innerHTML = '<b>' + (state.tech === 'wind' ? 'Wind actual-output basis' : 'Solar node basis') + ' vs each node\'s own zone hub</b><div class="lg-bar"></div><div class="lg-ends"><span>' + MINUS + '$' + DOM + ' below</span><span>0</span><span>+$' + DOM + ' above</span></div>' +
    '<div class="muted" style="margin-top:4px">$/MWh, ' + (state.tech === 'wind' ? 'actual output, SCED window' : 'solar-weighted, ' + (FULLYEAR ? '12 months' : 'window')) + '. Dashed = approx. location.</div>';
  }
  drawMarkers();

  var pinIcon = L.divIcon({ className: '', iconSize: [34, 44], iconAnchor: [17, 42],
    html: '<div class="pin drop"><svg width="34" height="44" viewBox="0 0 34 44" aria-hidden="true"><path d="M17 1C8.2 1 1 8 1 16.7 1 28.5 17 43 17 43s16-14.5 16-26.3C33 8 25.8 1 17 1z" fill="#121722" stroke="#fff" stroke-width="2"/><circle cx="17" cy="16.5" r="6.5" fill="#f2b33d"/></svg></div>' });
  var pinMk = null, linkLine = null, ring = null;
  map.on('click', function (e) { setPin(e.latlng.lat, e.latlng.lng, { from: 'map' }); });
  $('pin-center').onclick = function () { var c = map.getCenter(); setPin(c.lat, c.lng, { from: 'map' }); };

  function drawPinLayers() {
    var p = state.pin, s = state.snap;
    if (!pinMk) {
      pinMk = L.marker([p.lat, p.lon], { icon: pinIcon, draggable: true, keyboard: true, title: 'Search pin (drag to move). Project grid connection not verified.', alt: 'Search pin; project grid connection not verified', zIndexOffset: 1000 }).addTo(map);
      pinMk.on('dragend', function () { var ll = pinMk.getLatLng(); setPin(ll.lat, ll.lng, { noFly: true, from: 'map' }); });
    } else pinMk.setLatLng([p.lat, p.lon]);
    if (linkLine) { map.removeLayer(linkLine); linkLine = null; }
    if (ring) { map.removeLayer(ring); ring = null; }
    if (!s) return;
    ring = L.circleMarker([s.n.lat, s.n.lon], { pane: 'link', radius: 13, weight: 2.5, color: '#121722', fill: false, interactive: false }).addTo(map);
    if (s.d > 0.05 && !(state.pinKind === 'County' && s.n.type !== 'plant_eia860m' && s.d < 1)) {
      linkLine = L.polyline([[p.lat, p.lon], [s.n.lat, s.n.lon]], { pane: 'link', color: '#121722', weight: 2.2, dashArray: '6 6', opacity: 0.9, interactive: false }).addTo(map);
      linkLine.bindTooltip((s.n.type === 'plant_eia860m' ? km(s.d) + ' km straight-line' : 'County-center proxy') + '<br>Not a grid connection', { permanent: true, direction: 'center', className: 'dist-label' }).openTooltip();
    }
  }

  /* ---------------- pin -> snap -> render ---------------- */
  function setPin(lat, lon, opt) {
    opt = opt || {};
    state.pin = { lat: lat, lon: lon };
    state.county = countyAt(lat, lon);
    state.chosen = opt.node || null;
    state.pinKind = opt.kind || null;
    if (opt.node && BYID[opt.node] && techOf(BYID[opt.node]) !== state.tech) state.tech = techOf(BYID[opt.node]);
    if (!state.county && !opt.node) state.snap = null;
    else if (opt.node && BYID[opt.node]) { var n = BYID[opt.node]; state.snap = { n: n, d: hav(lat, lon, n.lat, n.lon), rule: n.type === 'plant_eia860m' ? 'plant' : 'centroid', chosen: true }; }
    else state.snap = snap(lat, lon);
    // RS-05: every new pin starts on the node's own load-zone hub; only a #hub= on page load (opt.keepHub) keeps another hub
    if (!opt.keepHub || HUBS.indexOf(state.hub) < 0) { state.hub = state.snap ? hubFor(state.snap.n.zone) : (state.hub || HUBS[0]); state.hubAuto = true; }
    $('maphint').classList.add('gone');
    drawPinLayers();
    if (!opt.noFly) {
      var pts = [[lat, lon]]; if (state.snap) pts.push([state.snap.n.lat, state.snap.n.lon]);
      var b = L.latLngBounds(pts);
      if (!map.getBounds().pad(-0.15).contains(b) || map.getZoom() < 7) map.flyToBounds(b.pad(0.6), { maxZoom: 8.5, duration: 0.6 });
    }
    renderAll();
    // RS-08: on narrow screens the result sits below the map. Search, chips and list picks scroll to the verdict;
    // map taps/drags keep the map in view and show a floating "See result" chip for 4 s.
    var narrow = window.innerWidth <= 900;
    if (narrow && !opt.noScroll) {
      if (opt.from === 'map') showSeeChip(); else hideSeeChip();
      { var rm = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches; $('rc').scrollIntoView({ behavior: rm ? 'auto' : 'smooth', block: 'start' }); }
    }
    writeHash();
  }
  var seeT = null;
  function showSeeChip() { var c = $('see-result'); c.hidden = false; c.classList.add('on'); clearTimeout(seeT); seeT = setTimeout(hideSeeChip, 4000); }
  function hideSeeChip() { var c = $('see-result'); clearTimeout(seeT); c.classList.remove('on'); c.hidden = true; }
  $('see-result').addEventListener('click', function (e) { e.preventDefault(); hideSeeChip(); $('rc').scrollIntoView({ behavior: 'smooth', block: 'start' }); });
  function setTech(t) {
    if (t === state.tech) return;
    var go = function () { buildNodes(); buildElig(); if (t === 'wind' && NODES.filter(function(n){return n.tech === 'wind' && n.type === 'plant_eia860m' && n.m && n.m.sced && !n.m.sced.withheld_reason;}).length < WIND_MIN) { var msg = $('wind-note'); msg.hidden = false; msg.textContent = 'Not enough located wind nodes have usable actual-output data in this build.'; return; } state.tech = t; drawMarkers(); if (state.pin) setPin(state.pin.lat, state.pin.lon, { noFly: true, noScroll: true }); else renderAll(); var b = $('rc').querySelector('[data-tech="' + t + '"]'); if (b) b.focus({preventScroll:true}); };
    if (t === 'wind' && window.MapDataLoader && !window.MapDataLoader.hasWind()) { var loading = $('wind-note'); loading.hidden = false; loading.textContent = 'Loading wind data…'; window.MapDataLoader.loadWind().then(function () { go(); }, function () { var wn = $('wind-note'); if (wn) { wn.hidden = false; wn.textContent = 'Wind data failed to load. Try again.'; } }); }
    else go();
  }

  function renderAll() { renderCard(); renderBelow(); }

  /* ---------------- result card ---------------- */
  // Verdict band (PM-10): +/-$1.00/MWh, an assumption shown next to the chip.
  function verdictHtml(H, hub) {
    if (!H.ok) return '<span class="verdict na">Not enough history</span>';
    var v = H.v, h = esc(hub);
    var band = '<span class="vband">Band: &plusmn;$1.00/MWh <span class="tag tag-assume">Assumed</span></span>';
    if (v > 1) return '<span class="verdict up"><span aria-hidden="true">\u25B2</span> Above ' + h + ' historically</span>' + band;
    if (v < -1) return '<span class="verdict down"><span aria-hidden="true">\u25BC</span> Below ' + h + ' historically</span>' + band;
    return '<span class="verdict flat"><span aria-hidden="true">\u25CF</span> Near ' + h + ' historically</span>' + band;
  }
  function impactFor(w, mw) { return ok(w) && isNum(w.basis_impact_usd) ? w.basis_impact_usd / PMW * mw : null; }

  /* RS-04 match confidence. Thresholds are [A] (REVIEW_SYNTHESIS RS-04) until the modeller's D6 display rules land. */
  function neighbours(hub, maxKm, k) {
    var p = state.pin; if (!p) return [];
    return pool().map(function (n) { return { n: n, d: hav(p.lat, p.lon, n.lat, n.lon), H: head(n, hub) }; })
      .filter(function (c) { return c.H.ok && (maxKm == null || c.d <= maxKm); })
      .sort(function (a, b) { return a.d - b.d; }).slice(0, k);
  }
  function confidence(s, hub) {
    var n = s.n;
    if (state.pinKind === 'County' && n.type !== 'plant_eia860m' && s.d < 1)
      return { lvl: 'low', c2c: true, why: 'Your search and this node both sit at the county center, so the real distance between them is unknown.' };
    if (n.type !== 'plant_eia860m') return { lvl: 'low', why: 'This node\'s location is approximate (a county center), not a plant coordinate.' };
    if (s.d > CONF.MED_KM) return { lvl: 'low', why: 'The nearest plant-located node is ' + km(s.d) + ' km from your pin (more than ' + CONF.MED_KM + ' km).' };
    var nb = neighbours(hub, CONF.MED_KM, CONF.NEIGHBOURS);
    var signs = nb.map(function (c) { return c.H.v > 0 ? 1 : c.H.v < 0 ? -1 : 0; });
    var agree = nb.length === CONF.NEIGHBOURS && signs.every(function (x) { return x === signs[0] && x !== 0; });
    if (s.d <= CONF.HIGH_KM && n.conf === 'high' && agree)
      return { lvl: 'high', why: 'Plant-located node ' + km(s.d) + ' km away (EIA-860M, high confidence), and the ' + nb.length + ' nearest located nodes within ' + CONF.MED_KM + ' km all priced ' + (signs[0] > 0 ? 'above' : 'below') + ' ' + hub + '.' };
    var r = [];
    if (s.d > CONF.HIGH_KM) r.push('the node is ' + km(s.d) + ' km away');
    if (n.conf !== 'high') r.push('its plant location has ' + (n.conf || 'unknown') + ' confidence');
    if (nb.length < CONF.NEIGHBOURS) r.push('fewer than ' + CONF.NEIGHBOURS + ' usable located nodes within ' + CONF.MED_KM + ' km to cross-check');
    else if (!agree) r.push('nearby nodes disagree on above or below ' + hub);
    return { lvl: 'medium', why: 'Within ' + CONF.MED_KM + ' km, but ' + r.join(', and ') + '.' };
  }
  var CONF_LBL = { high: 'High', medium: 'Medium', low: 'Low' };
  function confBadge(c) {
    var dots = { high: '\u25CF\u25CF\u25CF', medium: '\u25CF\u25CF\u25CB', low: '\u25CF\u25CB\u25CB' }[c.lvl];
    return '<button type="button" class="conf conf-' + c.lvl + '" id="conf-btn" aria-expanded="' + (c.lvl === 'low') + '" aria-controls="conf-panel">' +
      '<span class="conf-dots" aria-hidden="true">' + dots + '</span>Plant-location match: ' + CONF_LBL[c.lvl] + '</button>';
  }
  function confPanel(c) {
    return '<div class="conf-panel" id="conf-panel"' + (c.lvl === 'low' ? '' : ' hidden') + '><p><b>' + CONF_LBL[c.lvl] + ' geographic match confidence.</b> ' + esc(c.why) + '</p>' +
      '<p>Your real price depends on the substation where your project connects (its POI). We match by straight-line distance to an existing plant, not by electrical connection.</p></div>';
  }
  function rangeTxt(hub) {
    var nb = neighbours(hub, null, CONF.NEIGHBOURS); if (nb.length < 2) return '';
    var v = nb.map(function (c) { return c.H.v; }), lo = Math.min.apply(null, v), hi = Math.max.apply(null, v);
    return ' Nearby nodes range from <b class="' + cls(lo) + '">' + perMWh(lo, true) + '</b> to <b class="' + cls(hi) + '">' + perMWh(hi, true) + '</b> per MWh vs ' + esc(hub) + ' (the ' + nb.length + ' nearest with data).';
  }

  function renderEmpty() {
    $('rc').innerHTML = '<p class="eyebrow">How it works</p><h2 style="margin-bottom:10px">Three steps, about five seconds</h2>' +
      '<ol class="empty-steps"><li><div><b>Drop a pin where you would build</b><span class="muted">Click the map, search a county, city, plant or substation, or paste lat, lon.</span></div></li>' +
      '<li><div><b>We match it to the nearest existing solar plant node</b><span class="muted">Straight-line, using cited plant locations (EIA-860M), with a match-confidence label. It may not be the node your project would connect to.</span></div></li>' +
      '<li><div><b>See how that node compared with its hub</b><span class="muted">Basis in $/MWh, dollars for your MW, the plant\'s actual revenue stack, and when in the day it bites.</span></div></li></ol>' +
      '<div class="examples" style="color:var(--muted);margin-top:8px"><button type="button" class="chip light" data-q="Odessa">Odessa</button><button type="button" class="chip light" data-q="Hill County">Hill County</button><button type="button" class="chip light" data-q="Fayette County">Fayette County</button></div>';
    bindChips($('rc'));
    $('keeps').innerHTML = '';
  }

  function detailsHtml(s, c) {
    var n = s.n, md = n.m || {}, l = LOC[n.id] || {}, p = state.pin;
    var rows = [
      ['Node', esc(n.id)],
      ['Voltage', n.kv || md.kv ? esc(n.kv || md.kv) + ' kV' : 'n/a'],
      ['Load zone', esc(n.zone || md.load_zone || 'n/a') + (n.zone ? ' (home hub ' + esc(hubFor(n.zone)) + ')' : '')],
      ['Substation', esc(md.substation || n.sub || 'n/a') + ' <span class="muted">(ERCOT NP4-160-SG)</span>'],
      ['Location', n.type === 'plant_eia860m' ? 'EIA-860M plant coordinate, ' + esc(n.conf) + ' confidence' : 'Approximate: county center'],
      ['Your pin', p.lat.toFixed(3) + ', ' + p.lon.toFixed(3) + (state.county ? ', ' + esc(state.county) + ' County' : '')],
      ['Match confidence', CONF_LBL[c.lvl] + ': ' + esc(c.why)]
    ];
    if (l.evidence) rows.push(['Location evidence', '<span class="ev">' + esc(l.evidence) + '</span>']);
    return '<details class="rc-details"><summary>Details <span class="muted">voltage, zone, substation, location evidence</span></summary><dl>' +
      rows.map(function (r) { return '<dt>' + r[0] + '</dt><dd>' + r[1] + '</dd>'; }).join('') + '</dl></details>';
  }

  function actualLine(n) {
    var sc = n.m && n.m.sced;
    if (!sc) return '<p class="actual muted">No plant-level output data for this node yet.</p>';
    if (sc.withheld_reason || !isNum(sc.realized_price_usd_mwh)) return '<p class="actual muted">Actual output (SCED): withheld, ' + esc(sc.withheld_reason || 'no data') + '.</p>';
    return '<p class="actual"><strong>Existing plant only.</strong> ERCOT operating data (SCED), ' + esc(SCED.dates || SCED.label) + ': average energy price <b>' + perMWh(sc.realized_price_usd_mwh) + ' per delivered MWh</b>; <b>' + pct(sc.curtailment_share) + '</b> of potential output curtailed. These figures are not for your pin. <a href="#stack">See the revenue stack</a></p>';
  }

  function renderCard() {
    var rc = $('rc');
    rc.classList.remove('reveal'); void rc.offsetWidth; rc.classList.add('reveal');
    rc.classList.remove('severe');
    if (!state.pin) { renderEmpty(); return; }
    var p = state.pin, s = state.snap;
    var pinTxt = p.lat.toFixed(3) + ', ' + p.lon.toFixed(3);
    if (!s) {
      rc.innerHTML = '<p class="eyebrow">Your pin</p><p class="rc-node">' + pinTxt + '</p>' +
        '<p class="warn" style="margin-top:12px">That point is outside Texas, so there is no ERCOT node to compare. ERCOT runs most, but not all, of the Texas grid (El Paso and parts of the Panhandle and East Texas are outside it). Drop the pin inside Texas.</p>';
      $('keeps').innerHTML = '';
      return;
    }
    var n = s.n, hub = state.hub, H = head(n, hub), wind = H.kind === 'actual';
    var defHub = hubFor(n.zone), c = confidence(s, hub), low = c.lvl === 'low';
    var tname = wind ? 'wind' : 'solar';
    var h = '';
    h += '<p class="eyebrow">Historical price check</p>';
    h += '<div class="verdict-row" id="verdict">' + verdictHtml(H, hub) + confBadge(c) + '</div><p class="note" style="margin:6px 0 0"><strong>Project grid connection (POI) not verified.</strong> The match is geographic only.</p>' + confPanel(c);
    var sub = (n.m && n.m.substation) || n.sub, kv = n.kv || (n.m && n.m.kv);
    var dist = c.c2c ? 'Both locations use the county center; actual distance unknown' : n.type !== 'plant_eia860m' ? 'County-center proxy; actual plant distance unknown' : distTxt(s.d) + ' straight-line from pin';
    h += '<p class="rc-match">Plant proxy: <b>' + esc(label(n)) + '</b>' + (label(n) !== n.id ? ' <span class="muted">(' + esc(n.id) + ')</span>' : '') + ' &middot; ' + dist + (sub ? ' &middot; Proxy substation: ' + esc(sub) : '') + (kv ? ' &middot; ' + esc(kv) + ' kV' : '') + '</p>';
    if (H.ok) {
      h += '<div class="bignum' + (low ? ' low' : '') + '"><span class="v ' + (low ? '' : cls(H.v)) + '">' + perMWh(H.v, true) + '</span><span class="u">basis per MWh vs ' + esc(hub) + ', ' +
        (wind ? (n.tech === 'both' ? 'weighted by combined solar and wind output' : 'weighted by actual output') : 'solar-weighted') + ' <a class="whats" href="#what-basis">What\'s this?</a></span></div>';
      h += '<p class="profile-lbl">' + (wind ? 'This plant\'s actual output, SCED window (' + esc(SCED.label) + ')' : 'Hypothetical clear-sky profile, 12 months (' + esc(WIN_LBL) + ')') + '</p>';
      var mwField = '<span class="mwfield"><button type="button" id="mw-dn" aria-label="Decrease plant size by 10 MW">&minus;</button><input id="mw" type="number" inputmode="numeric" min="1" max="5000" step="1" value="' + state.mw + '" aria-label="Plant size in MW AC"><span>MW</span><button type="button" id="mw-up" aria-label="Increase plant size by 10 MW">+</button></span>';
      h += '<p class="sentence">' + (low ? '<b class="indic">Indicative only:</b> ' : '') + 'Using this plant as a stand-in, the ' + mwField + ' ' + tname + ' example shows <strong id="s-amt"></strong> in energy revenue than at ' + esc(hub) + ' ' +
        (wind ? 'over the SCED window (' + esc(SCED.label) + ')' : 'from ' + esc(WIN_FROM_TO)) + '.' + (low ? rangeTxt(hub) : '') + '</p>';
      h += '<p class="screen">Use this as a screening signal, not a number to quote: one historical window at the proxy node.</p>';
    } else {
      h += '<div class="withheld"><b>Withheld for ' + esc(hub) + ':</b> ' + esc(H.withheld) +
        (!wind && n.m && isNum(n.m.history_intervals) ? '. This node has ' + n.m.history_intervals.toLocaleString('en-US') + ' 15-minute intervals of price history in the data build' + (H.w && isNum(H.w.intervals_expected) ? ' (the window has ' + H.w.intervals_expected.toLocaleString('en-US') + ')' : '') + '.' : '.') +
        ' Missing intervals are never filled with zero. See nearby alternatives below.</div>';
    }
    h += detailsHtml(s, c);
    if (!wind) h += actualLine(n);
    h += '<p class="limits"><b>Limits:</b> not included: future congestion or new transmission, hedge costs. ' + (META.sced ? 'Actual-output figures cover ' + esc(SCED.dates || SCED.short) + ' only. ' : 'Actual output and curtailment are not available in this build. ') + (wind ? '' : 'Headline uses a hypothetical clear-sky profile; ') + 'historical, not a forecast. <a href="#method">Method &amp; caveats</a></p>';
    if (!wind && H.ok && (H.v < SEVERE.BASIS || (isNum(dn(hubM(n,hub), 'capture_ratio')) && dn(hubM(n,hub), 'capture_ratio') < SEVERE.CAPTURE))) { rc.classList.add('severe'); h += '<p class="severe-line">Large historical discount to the hub.</p>'; }
    h += downsideHtml(n, hub);
    h += '<div class="rc-controls"><div><p class="seg-label">Technology</p><div class="seg" role="group" aria-label="Technology">' +
      '<button type="button" data-tech="solar" aria-pressed="' + (state.tech === 'solar') + '">Solar</button>' +
      (WIND_ON ? '<button type="button" data-tech="wind" aria-pressed="' + (state.tech === 'wind') + '">Wind</button>'
               : '<button type="button" aria-disabled="true" id="tech-wind" aria-describedby="wind-note">Wind <small>soon</small></button>') + '</div></div>' +
      '<div><p class="seg-label">Compare with hub</p><div class="seg" role="group" aria-label="Hub" id="hubseg">' +
      HUBS.map(function (x) { return '<button type="button" data-hub="' + esc(x) + '" aria-pressed="' + (x === hub) + '"' + (x === defHub ? ' title="Default: the hub for ' + esc(n.zone) + '"' : '') + '>' + esc(x.replace(/^HB_/, '')) + (x === defHub ? '<small>zone hub</small>' : '') + '</button>'; }).join('') + '</div></div></div>';
    h += '<p class="note hubnote">Compare with the hub your offtake or hedge settles at. Default: this node\'s own load-zone hub.</p>';
    if (hub !== defHub && n.zone) h += '<p class="warn crosszone">You\'re comparing an ' + esc(n.zone) + ' node with ' + esc(hub) + '. That\'s only meaningful if your contract settles at ' + esc(hub) + '.</p>';
    h += '<p class="note" id="wind-note"' + (WIND_ON ? ' hidden' : '') + ' role="status">Wind needs verified wind plant locations before a pin can be matched to a wind node. ' +
      (WIND_DATA_NODES ? 'Price and actual-output data for ' + WIND_DATA_NODES + ' wind nodes is already in the data build.' : '') + '</p>';
    h += '<div class="stack" id="stack"></div>';
    h += '<div id="hubs5"></div>';
    if (H.ok) h += rankHtml(H.v, hub, wind);
    if (H.ok && !wind) {
      var w = H.w;
      h += '<div class="tiles">' +
        '<div class="tile"><div class="tl">Solar output at negative prices</div><div class="tv">' + pct(w.negative_price_exposure) + '</div><div class="ts">share of this profile\'s MWh made while the node price was below $0. Often when plants get curtailed; not a curtailment measure.</div></div>' +
        '<div class="tile"><div class="tl">Capture price, node vs hub</div><div class="tv">' + perMWh(w.node_capture_price) + '</div><div class="ts">average price paid, weighted by when solar produces. ' + esc(hub) + ': ' + perMWh(w.hub_capture_price) + ', $/MWh</div></div>' +
        '<div class="tile"><div class="tl">History used</div><div class="tv">' + pct(w.coverage, 2) + '</div><div class="ts">' + (isNum(w.intervals_used) ? w.intervals_used.toLocaleString('en-US') + ' of ' + w.intervals_expected.toLocaleString('en-US') + ' 15-min intervals, ' : '') + esc(WIN_LBL) + '</div></div></div>';
    }
    h += '<div class="disclaim"><p class="approx nr">Results describe this node\'s historical prices, not the named plant\'s performance, and are not a recommendation.</p></div>';
    h += '<div class="rc-actions"><a class="btn small" href="map.html#node=' + encodeURIComponent(n.id) + '&hub=' + encodeURIComponent(hub) + '">Open in Map explorer</a><button type="button" class="btn small" id="copy-link">Copy link</button><button type="button" class="btn small ghost" id="clear-pin">Clear pin</button></div>';
    rc.innerHTML = h;

    var hs = $('hubseg'); if (hs) hs.addEventListener('click', function (e) { var b = e.target.closest('button[data-hub]'); if (!b) return; state.hub = b.getAttribute('data-hub'); state.hubAuto = state.hub === defHub; renderAll(); writeHash(); var nb = $('hubseg').querySelector('[data-hub="' + state.hub + '"]'); if (nb) nb.focus(); });
    rc.querySelectorAll('button[data-tech]').forEach(function (b) { b.onclick = function () { setTech(b.getAttribute('data-tech')); }; });
    if ($('tech-wind')) $('tech-wind').onclick = function () { $('wind-note').hidden = false; $('wind-note').classList.add('flash'); };
    var cb = $('conf-btn'); if (cb) cb.onclick = function () { var open = cb.getAttribute('aria-expanded') !== 'true'; cb.setAttribute('aria-expanded', open); $('conf-panel').hidden = !open; };
    $('clear-pin').onclick = clearPin;
    $('copy-link').onclick = function () {
      var url = location.href, b = this;
      var done = function () { b.textContent = 'Link copied'; setTimeout(function () { b.textContent = 'Copy link'; }, 1600); };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(url).then(done, function () { prompt('Copy this link', url); });
      else prompt('Copy this link', url);
    };
    if (H.ok) {
      var inp = $('mw');
      var setMw = function (v) { v = Math.max(1, Math.min(5000, Math.round(v || 0))); state.mw = v; return v; };
      inp.addEventListener('input', function () { if (inp.value === '') return; setMw(+inp.value); updateMw(); });
      inp.addEventListener('change', function () { inp.value = setMw(+inp.value || 100); updateMw(); writeHash(); });
      $('mw-dn').onclick = function () { inp.value = setMw(state.mw - 10); updateMw(); writeHash(); };
      $('mw-up').onclick = function () { inp.value = setMw(state.mw + 10); updateMw(); writeHash(); };
    }
    updateMw();
  }

  function updateMw() {
    var s = state.snap; if (!s) return;
    var H = head(s.n, state.hub);
    var imp = H.impact(state.mw), el = $('s-amt');
    if (el) {
      if (isNum(imp)) { el.className = cls(imp); el.textContent = money(Math.abs(imp)) + (imp < 0 ? ' less' : ' more'); if (Math.abs(imp) < 0.5) el.textContent = 'about the same revenue'; }
      else { el.className = ''; el.textContent = 'an amount we can\'t show (capacity estimate unreliable)'; }
    }
    renderStack(s.n); renderHubs(s.n); renderKeeps(s.n); renderAlts();
  }

  function rankHtml(v, hub, wind) {
    var a = (wind ? ELIGW : ELIG)[hub] || []; if (a.length < 2) return '';
    var lo = a[0], hi = a[a.length - 1], span = hi - lo || 1;
    var above = a.filter(function (x) { return x > v; }).length, below = a.filter(function (x) { return x < v; }).length;
    var pos = function (x) { return ((x - lo) / span * 100).toFixed(2) + '%'; };
    var ticks = a.map(function (x) { return '<span class="tk" style="left:' + pos(x) + ';background:' + (x < 0 ? '#1f5fa8' : '#b8470a') + '"></span>'; }).join('');
    var zero = lo < 0 && hi > 0 ? '<span class="zero" style="left:' + pos(0) + '"></span>' : '';
    var t = wind ? 'wind' : 'solar';
    return '<div class="rank"><div class="rank-top"><span><b>#' + (above + 1) + '</b> of ' + a.length + ' ' + t + ' nodes with full-window data vs ' + esc(hub) + '</span><span class="muted">better than ' + Math.round(below / (a.length - 1) * 100) + '%</span></div>' +
      '<div class="strip" role="img" aria-label="This node ranks ' + (above + 1) + ' of ' + a.length + ', from ' + perMWh(lo, true) + ' to ' + perMWh(hi, true) + ' per MWh"><span class="axis"></span>' + zero + ticks +
      '<span class="me" style="left:' + pos(v) + ';background:' + (v < 0 ? '#1f5fa8' : '#b8470a') + '"></span></div>' +
      '<div class="strip-ends"><span>' + perMWh(lo, true) + ' worst</span><span>0</span><span>best ' + perMWh(hi, true) + '</span></div>' +
      '<p class="strip-cap">Each tick is one ' + t + ' node; yours is highlighted. Further right = earned more vs the hub.</p></div>';
  }

  /* RS-21 downside + recency. Renders only the fields the modeller's D1 build provides; nothing is computed here. */
  function dn(hm, k) { if (!hm) return null; var o = hm.downside || hm.window || {}; return o[k] != null ? o[k] : (hm[k] != null ? hm[k] : null); }
  function downsideHtml(n, hub) {
    var hm = hubM(n, hub); if (!hm || head(n, hub).kind !== 'clear') return '';
    var parts = [], wm = dn(hm, 'worst_month'), w3 = dn(hm, 'worst_3mo_rolling'), p10 = dn(hm, 'daily_sw_basis_p10'), p90 = dn(hm, 'daily_sw_basis_p90'), cr = dn(hm, 'capture_ratio'), t90 = dn(hm, 'trailing_90d');
    var mlab = function (k) { var q = String(k || '').split('-'); return q.length >= 2 ? MON[+q[1] - 1] + ' ' + q[0] : esc(k); };
    if (wm && isNum(wm.solar_weighted_basis)) parts.push('Worst month: <b>' + mlab(wm.month) + ' <span class="' + cls(wm.solar_weighted_basis) + '">' + perMWh(wm.solar_weighted_basis, true) + '</span></b>');
    if (w3 && isNum(w3.solar_weighted_basis)) parts.push('Worst 3 months in a row: <b>from ' + mlab(w3.start_month) + ' <span class="' + cls(w3.solar_weighted_basis) + '">' + perMWh(w3.solar_weighted_basis, true) + '</span></b>');
    if (isNum(p10) && isNum(p90)) parts.push('Daily P10 / P90: <b>' + perMWh(p10, true) + ' / ' + perMWh(p90, true) + '</b>');
    if (isNum(cr)) parts.push('Capture ratio: <b>' + pct(cr, 0) + '</b> of hub');
    if (t90 && isNum(t90.solar_weighted_basis)) parts.push('Last 90 days: <b class="' + cls(t90.solar_weighted_basis) + '">' + perMWh(t90.solar_weighted_basis, true) + '</b> vs 12 months <b>' + perMWh(head(n, hub).v, true) + '</b>');
    if (isNum(cr) && cr < SEVERE.CAPTURE) $('rc').classList.add('severe');
    if (!parts.length) return '';
    return '<div class="downside"><p class="seg-label">Downside and recency</p><p>' + parts.join(' <span aria-hidden="true">&middot;</span> ') + ' <span class="muted">$/MWh, solar-weighted</span></p></div>';
  }

  /* RS-20 revenue stack on actual output (SCED window). Reads metrics[hub].sced only; never mixes clear-sky generation_mwh. */
  function renderStack(n) {
    var el = $('stack'); if (!el) return;
    var sc = n.m && n.m.sced, hm = hubM(n, state.hub), s = hm && hm.sced;
    var head1 = '<div class="stack-head"><h3>Revenue stack for the existing plant</h3><span class="win-chip">SCED window: ' + esc(SCED.label) + '</span></div><p class="note" style="margin:6px 0 0">Calculated from the matched node’s operating data and prices, not from your pin or project. Curtailment does not identify the cause.</p>';
    if (!sc) { el.innerHTML = head1 + '<p class="note">No plant-level output data for this node yet.</p>'; return; }
    if (sc.withheld_reason || !s || s.withheld_reason || !s.stack_usd_per_mwh_potential || !['hub_on_potential','basis_effect','curtailment_effect','other_shortfall_effect','realized'].every(function(k){ return isNum(s.stack_usd_per_mwh_potential[k]); })) { el.innerHTML = head1 + '<div class="withheld"><b>Withheld:</b> ' + esc(sc.withheld_reason || (s && s.withheld_reason) || 'no stack in this data build') + '. Missing hours are never filled with zero.</div>'; return; }
    var capok = capOk(n), ann = state.annual;
    var pm = s.stack_usd_per_mwh_potential, pw = ann ? s.stack_usd_per_mw_yr_annualized_x365_over_days : s.stack_usd_per_mw_window;
    var rows = [
      { key: 'hub_on_potential', k: 'Hub price on potential output', sub: 'what ' + esc(state.hub) + ' would pay for everything the plant could have made' },
      { key: 'basis_effect', k: 'Basis effect', sub: 'node minus hub, on potential output', signed: true },
      { key: 'curtailment_effect', k: 'Curtailment effect', sub: pct(sc.curtailment_share) + ' of potential output curtailed', signed: true, tip: 'Curtailment during negative prices can raise revenue: the plant avoided paying to generate.' },
      { key: 'other_shortfall_effect', k: 'Other shortfall', sub: 'outages, telemetry, ramping', signed: true, tip: 'Output below available capacity not explained by dispatch (outages, telemetry, ramping).' },
      { key: 'realized', k: 'Net spot energy revenue', sub: 'at the node price, before contract effects', total: true }
    ];
    var cum = 0, bars = [];
    rows.forEach(function (r) {
      var v = pm[r.key];
      if (r.key === 'hub_on_potential') { bars.push(['hub', Math.min(0,v), Math.max(0,v)]); cum = v; }
      else if (r.total) bars.push(['tot', Math.min(0,v), Math.max(0,v)]);
      else { bars.push([v < 0 ? 'dn' : 'up', Math.min(cum, cum + v), Math.max(cum, cum + v)]); cum += v; }
    });
    var vals = [0]; bars.forEach(function (b) { vals.push(b[1], b[2]); });
    var lo = Math.min.apply(null, vals), hi = Math.max.apply(null, vals), sp = (hi - lo) || 1;
    var X = function (v) { return ((v - lo) / sp * 100).toFixed(2); };
    var body = rows.map(function (r, i) {
      var b = bars[i], v = pm[r.key], y = pw ? pw[r.key] : null;
      var bar = '<i class="' + b[0] + '" style="left:' + X(b[1]) + '%;width:' + Math.max(0.6, (b[2] - b[1]) / sp * 100).toFixed(2) + '%"></i>';
      var label = (r.signed ? (v < 0 ? '&minus; ' : '+ ') : r.total ? '= ' : '') + r.k + (r.tip ? ' <button type="button" class="qtip" data-tip="' + esc(r.tip) + '" aria-label="' + esc(r.tip) + '">?</button>' : '');
      var yTxt = !capok ? '<span class="muted">hidden</span>' : r.signed ? (isNum(y) ? sgn(y) + full$(Math.abs(y)) : 'n/a') : full$(y);
      return '<tr class="' + (r.total ? 'total' : '') + '"><th scope="row">' + label + '<br><small class="muted">' + r.sub + '</small></th>' +
        '<td class="wf"><div class="wfbar">' + bar + '</div></td>' +
        '<td class="' + (r.signed ? cls(v) : '') + '">' + perMWh(v, !!r.signed) + (r.total ? '<br><small class="muted">per potential MWh</small>' : '') + '</td><td class="' + (r.signed && capok ? cls(y) : '') + '">' + yTxt + '</td></tr>';
    }).join('');
    var colY = ann ? '$/MW-yr <span class="tag tag-assume">Assumed</span>' : '$/MW, window';
    var plant = capok && pw && isNum(pw.realized) ? pw.realized * state.mw : null;
    el.innerHTML = head1 +
      '<div class="stack-tiles"><div><span class="tl">Curtailed</span><b>' + pct(sc.curtailment_share) + '</b><span class="ts">of potential output</span></div>' +
      '<div><span class="tl">Average delivered energy price</span><b>' + perMWh(sc.realized_price_usd_mwh) + '</b><span class="ts">per MWh delivered</span></div>' +
      (s && isNum(s.basis_actual) ? '<div><span class="tl">Basis on delivered MWh</span><b class="' + cls(s.basis_actual) + '">' + perMWh(s.basis_actual, true) + '</b><span class="ts">vs ' + esc(state.hub) + ', $/MWh</span></div>' : '') + '</div>' +
      '<table><thead><tr><th scope="col">Step</th><th scope="col"><span class="sr">Waterfall</span></th><th scope="col">$/potential MWh</th><th scope="col">' + colY + '</th></tr></thead><tbody>' + body + '</tbody></table>' +
      (capok ? '<div class="ann"><button type="button" class="btn small ghost" id="ann-btn" aria-pressed="' + ann + '">Annualized &times;365/' + (isNum(sc.days_used) ? n2(sc.days_used, 0) : '?') + ' days</button> <span class="tag tag-assume">Assumed</span> <span class="muted">scales the ' + (isNum(sc.days_used) ? n2(sc.days_used, 0) : '') + ' days with data to a year; curtailment is seasonal and Oct&ndash;Nov are missing, so this is biased.</span></div>'
             : '<p class="warn capwarn">Per-MW figures are hidden: the capacity or operating history does not support this comparison. The $/MWh column is unaffected.</p>') +
      '<p class="foot">' + (isNum(plant) ? 'For ' + state.mw.toLocaleString('en-US') + ' MW: <b>' + full$(plant) + '</b> realized ' + (ann ? 'per year (annualized, assumed)' : 'over the SCED window') + ', scaled linearly from this plant\'s per-MW result. ' : '') +
      'The average delivered energy price divides net spot energy revenue by MWh actually delivered. The stack divides by potential MWh, including output not delivered. The rows add up to net energy revenue within rounding. <span class="tag tag-calc">Calculated</span></p>';
    var ab = $('ann-btn'); if (ab) ab.onclick = function () { state.annual = !state.annual; renderStack(n); var nb = $('ann-btn'); if (nb) nb.focus(); };
    wireTips(el);
  }

  /* RS-29 basis vs all 5 hubs, home hub first */
  function renderHubs(n) {
    var el = $('hubs5'); if (!el) return;
    var home = hubFor(n.zone), list = HUBS.slice().sort(function (a, b) { return (a === home ? -1 : 0) - (b === home ? -1 : 0); });
    var wind = head(n, home).kind === 'actual';
    var rows = list.map(function (hb) {
      var H = head(n, hb), imp = H.impact(state.mw);
      return '<tr' + (hb === state.hub ? ' class="cur"' : '') + '><th scope="row"><button type="button" class="linkbtn" data-hub="' + esc(hb) + '">' + esc(hb) + '</button>' + (hb === home ? ' <small class="muted">zone hub</small>' : '') + '</th>' +
        '<td class="' + cls(H.v) + '">' + (H.ok ? perMWh(H.v, true) : 'withheld') + '</td><td class="' + cls(imp) + '">' + (isNum(imp) ? money(imp, true) : 'n/a') + '</td></tr>';
    }).join('');
    el.innerHTML = '<details class="hubs5"' + (state.hubsOpen ? ' open' : '') + '><summary>Basis vs all ' + HUBS.length + ' hubs <span class="muted">the sign can flip with the hub</span></summary>' +
      '<table><thead><tr><th scope="col">Hub</th><th scope="col">' + (wind ? 'Basis, actual output' : 'Solar-weighted basis') + ', $/MWh</th><th scope="col">$ for ' + state.mw.toLocaleString('en-US') + ' MW, ' + (wind ? 'SCED window' : '12 months') + '</th></tr></thead><tbody>' + rows + '</tbody></table></details>';
    var d = el.querySelector('details'); d.addEventListener('toggle', function () { state.hubsOpen = d.open; });
    el.querySelectorAll('button[data-hub]').forEach(function (b) { b.onclick = function () { state.hub = b.getAttribute('data-hub'); state.hubAuto = state.hub === home; renderAll(); writeHash(); }; });
  }

  /* RS-22 who keeps the basis */
  function renderKeeps(n) {
    var el = $('keeps'); if (!el) return;
    var hub = state.hub, H = head(n, hub), hm = hubM(n, hub), s = hm && hm.sced;
    var perMW12 = H.kind === 'clear' && H.ok && isNum(H.w.basis_impact_usd) ? H.w.basis_impact_usd / PMW : null;
    var perMWs = s && !s.withheld_reason && s.stack_usd_per_mw_window && capOk(n) ? s.stack_usd_per_mw_window.basis_effect : null;
    var amt = [];
    if (isNum(perMW12)) amt.push('<b class="' + cls(perMW12) + '">' + money(perMW12, true) + ' per MW</b> from ' + esc(WIN_FROM_TO) + ' (hypothetical clear-sky profile)');
    if (isNum(perMWs)) amt.push('<b class="' + cls(perMWs) + '">' + money(perMWs, true) + ' per MW</b> over the SCED window, ' + esc(SCED.short) + ' (this plant\'s actual output)');
    el.innerHTML = '<div class="panel-h"><h2 id="h-keeps">Who keeps the basis?</h2><span class="muted" style="font-size:13px">vs ' + esc(hub) + '</span></div>' +
      '<div class="keeps-grid"><div><h3>Hub-settled PPA or hedge</h3><p>You settle the contract at the hub but sell your power at this node, so the gap stays with you' + (amt.length ? ': about ' + amt.join(', and ') + '.' : '.') + '</p></div>' +
      '<div><h3>Node-settled (busbar) PPA</h3><p>The buyer takes the gap; your price is fixed at the node.</p></div>' +
      '<div><h3>Basis hedge</h3><p>A basis hedge (e.g. a basis swap) can lock the gap, at a cost this tool does not estimate.</p></div></div>' +
      '<p class="note caveat">Historical basis is not the price of hedging it. Positive = the node earned more than the hub.</p>';
  }

  /* ---------------- below the fold: monthly, hourly, alternatives ---------------- */
  function renderBelow() {
    var s = state.snap;
    $('below').hidden = !s;
    if (!s) return;
    $('solar-charts').hidden = techOf(s.n) !== 'solar';
    if (techOf(s.n) === 'solar') { renderMonthly(s.n); renderHourly(s.n); }
    $('alt-caveat').textContent = techOf(s.n) === 'solar' ? 'Straight-line distance from your pin. Each node uses its own common intervals, so small gaps can reflect missing intervals. Historical clear-sky solar basis, not a forecast or curtailment estimate.' : 'Straight-line distance from your pin. Actual-output basis over the SCED window (' + SCED.label + '). Historical, not a forecast or curtailment estimate.';
    renderAlts();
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
    if (techOf(n) !== 'solar') {   // wind: actual-output basis by month (SCED window)
      mo = {}; var mb = hm && hm.sced && hm.sced.monthly_basis_actual || {};
      Object.keys(mb).forEach(function (k) { mo[k] = isNum(mb[k]) ? { solar_weighted_basis: mb[k] } : { withheld_reason: 'withheld' }; });
    }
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
    if (techOf(n) !== 'solar') { sw = hm && hm.sced ? arr24(hm.sced.hour_basis_actual) : null; gen = n.m && n.m.sced ? arr24(n.m.sced.hour_delivered_mwh) : null; }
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
      ins.innerHTML = 'Biggest dollar effect: <b>' + hourLabel(o.h) + '&ndash;' + hourLabel((o.h + 1) % 24) + '</b>. In that hour the node was <b class="' + cls(o.sw) + '">' + perMWh(o.sw, true) + '/MWh</b> vs the hub' + (gtot && o.g ? ', and the plant makes ' + pct(o.g / gtot, 0) + ' of its daily energy then.' : '.');
    } else ins.textContent = '';
  }


  function renderAlts() {
    var s = state.snap, ul = $('alts'); if (!s || !ul) return;
    var hub = state.hub, cur = head(s.n, hub).impact(state.mw), p = state.pin, same = state.sameOnly, wind = techOf(s.n) !== 'solar';
    var cand = pool().filter(function (n) { return n.id !== s.n.id && head(n, hub).ok && (!same || (String(n.kv) === String(s.n.kv) && n.zone === s.n.zone)); })
      .map(function (n) { return { n: n, d: hav(p.lat, p.lon, n.lat, n.lon) }; })
      .sort(function (a, b) { return a.d - b.d; }).slice(0, 5);
    $('alt-sub').textContent = 'vs ' + hub + ', ' + state.mw.toLocaleString('en-US') + ' MW' + (wind ? ', SCED window' : '');
    var sb = $('alt-same'); if (sb) { sb.checked = same; sb.onchange = function () { state.sameOnly = sb.checked; renderAlts(); }; }
    if (!cand.length) { ul.innerHTML = '<li class="muted">No other located nodes with data for ' + esc(hub) + (same ? ' at the same kV and zone' : '') + '.</li>'; $('alt-insight').textContent = ''; return; }
    var bestAlt = null;
    ul.innerHTML = cand.map(function (c) {
      var H = head(c.n, hub), imp = H.impact(state.mw);
      var diff = isNum(cur) && isNum(imp) ? imp - cur : null;
      var show = isNum(diff) ? diff : imp;
      if (isNum(diff) && diff > 0 && (!bestAlt || diff > bestAlt.diff)) bestAlt = { c: c, diff: diff };
      var approx = c.n.type !== 'plant_eia860m';
      var meta = [esc(c.n.id), c.n.kv ? esc(c.n.kv) + ' kV' : null, esc(c.n.zone || ''), approx ? 'County-center proxy; plant distance unknown' : distTxt(c.d) + ' straight-line from pin'].filter(Boolean).join(' &middot; ');
      return '<li><button type="button" class="alt ' + (show > 0 ? 'better' : show < 0 ? 'worse' : '') + '" data-node="' + esc(c.n.id) + '">' +
        '<span><span class="an">' + esc(c.n.plant || c.n.id) + '</span><br><span class="am">' + meta + '<br>basis <span class="' + cls(H.v) + '">' + perMWh(H.v, true) + '/MWh</span></span></span>' +
        '<span class="ad ' + cls(show) + '">' + (isNum(show) ? money(show, true) : 'n/a') + '<small>' + (isNum(diff) ? 'vs your node' : 'vs hub') + ', ' + (wind ? 'window' : FULLYEAR ? 'per yr' : 'window') + '</small></span></button></li>';
    }).join('');
    ul.querySelectorAll('button[data-node]').forEach(function (b) { b.onclick = function () { var n = BYID[b.getAttribute('data-node')]; setPin(n.lat, n.lon, { node: n.id }); }; });
    var ins = $('alt-insight');
    if (!isNum(cur)) ins.innerHTML = 'Your node has no dollar result for ' + esc(hub) + '. Here are the nearest nodes that do.';
    else if (bestAlt) ins.innerHTML = 'The node at <b>' + esc(label(bestAlt.c.n)) + '</b> (' + km(bestAlt.c.d) + ' km from your pin) earned <b class="pos">' + money(bestAlt.diff, false) + '</b> more ' + (wind ? 'over the SCED window' : 'from ' + esc(WIN_FROM_TO)) + ' for ' + state.mw.toLocaleString('en-US') + ' MW. <span class="muted">A historical comparison of existing plant nodes, not an available interconnection.</span>';
    else ins.innerHTML = 'Your node did at least as well as the ' + cand.length + ' nearest alternatives vs ' + esc(hub) + '.';
  }


  function clearPin() {
    state.pin = null; state.snap = null; state.chosen = null; state.hubAuto = true;
    if (pinMk) { map.removeLayer(pinMk); pinMk = null; }
    if (linkLine) { map.removeLayer(linkLine); linkLine = null; }
    if (ring) { map.removeLayer(ring); ring = null; }
    $('maphint').classList.remove('gone'); hideSeeChip();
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
  var SUBS = {};
  Object.keys(LOC).forEach(function (id) {
    var l = LOC[id]; if (l.type === 'unmapped' || !isNum(l.lat)) return;
    if (MD && MD.nodes && !MD.nodes[id] && !(l.tech === 'wind' || l.tech === 'both')) return;   // located but not in the price data
    var t = l.tech === 'solar' || !l.tech ? '' : ' \u00b7 ' + (l.tech === 'both' ? 'solar + wind' : l.tech);
    if (l.plant) IDX.push({ kind: 'Plant', label: l.plant, sub: id + (l.county ? ' \u00b7 ' + l.county + ' County' : '') + (l.type !== 'plant_eia860m' ? ' \u00b7 approx.' : '') + t, key: l.plant.toLowerCase(), lat: l.lat, lon: l.lon, node: id });
    IDX.push({ kind: 'Node', label: id, sub: (l.plant || '') + t, key: id.toLowerCase(), lat: l.lat, lon: l.lon, node: id });
    var sub = l.sub || (MD && MD.nodes && MD.nodes[id] && MD.nodes[id].substation);
    if (sub) (SUBS[sub] = SUBS[sub] || []).push({ id: id, l: l });
  });
  // RS-30: ERCOT substation names (NP4-160-SG). Choosing one selects its first located node.
  Object.keys(SUBS).forEach(function (sub) {
    var a = SUBS[sub], f = a[0].l;
    IDX.push({ kind: 'Substation', label: sub, sub: a.length + ' node' + (a.length > 1 ? 's' : '') + (f.kv ? ' \u00b7 ' + f.kv + ' kV' : '') + (f.zone ? ' \u00b7 ' + f.zone : '') + ' \u00b7 ERCOT substation name', key: sub.toLowerCase(), lat: f.lat, lon: f.lon, node: a[0].id });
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
    IDX.forEach(function (it) { var i = it.key.indexOf(k); if (i >= 0) hits.push({ it: it, sc: (i === 0 ? 0 : 1) + ({ County: 0, City: 0.1, Plant: 0.2, Substation: 0.25, Node: 0.3 }[it.kind]) + it.key.length / 1000 }); });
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
    }).join('') : '<li class="empty" role="option" aria-disabled="true">No Texas county, city, plant, node or substation matches. Try "Reeves County" or "31.4, -103.5".</li>';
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
    var go = function () { setPin(it.lat, it.lon, { node: it.node && BYID[it.node] ? it.node : null, kind: it.kind }); };
    var t = it.node && LOC[it.node] && (LOC[it.node].tech === 'wind' || LOC[it.node].tech === 'both') ? 'wind' : null;
    if (t && window.MapDataLoader && !window.MapDataLoader.hasWind()) window.MapDataLoader.loadWind().then(function () { buildNodes(); buildElig(); state.tech = 'wind'; drawMarkers(); go(); }, go);
    else { if (t && state.tech !== 'wind') { state.tech = 'wind'; drawMarkers(); } else if (!t && it.node && state.tech !== 'solar') { state.tech = 'solar'; drawMarkers(); } go(); }
  }
  input.addEventListener('input', function () { openList(query(input.value)); });
  input.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowDown') { e.preventDefault(); if (list.hidden) openList(query(input.value)); else setActive(active + 1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(active - 1); }
    else if (e.key === 'Enter') { e.preventDefault(); var r = !list.hidden && results.length ? results : query(input.value); choose(r[Math.max(0, active)] || r[0]); }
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
    if (state.tech !== 'solar') h += '&tech=' + state.tech;
    history.replaceState(null, '', '#' + h);
  }
  function readHash() {
    var q = {}; location.hash.replace(/^#/, '').split('&').forEach(function (kv) { var p = kv.split('='); if (p[0]) q[p[0]] = decodeURIComponent(p[1] || ''); });
    if (q.mw && +q.mw > 0) state.mw = Math.min(5000, Math.round(+q.mw));
    var keep = false;
    if (q.hub && HUBS.indexOf(q.hub) >= 0) { state.hub = q.hub; keep = true; }
    var ll = q.pin ? parseLL(q.pin) : (q.node && LOC[q.node] && isNum(LOC[q.node].lat) ? LOC[q.node] : null);
    var go = function () {
      if (ll) setPin(ll.lat, ll.lon, { node: q.node && BYID[q.node] ? q.node : null, keepHub: keep, noScroll: true });
      if (keep && state.snap) { state.hubAuto = state.hub === hubFor(state.snap.n.zone); writeHash(); }
    };
    if ((q.tech === 'wind' || (q.node && LOC[q.node] && LOC[q.node].tech === 'wind')) && WIND_ON && window.MapDataLoader) window.MapDataLoader.loadWind().then(function () { buildNodes(); buildElig(); state.tech = 'wind'; drawMarkers(); go(); }, go);
    else go();
  }

  /* ---------------- hero stats (RS-02) + data build line ---------------- */
  (function () {
    var solar = MD && MD.nodes ? Object.keys(MD.nodes).filter(function (id) { return (MD.nodes[id].tech || 'solar') === 'solar'; }).length : 0;
    var loc = NODES.filter(function (n) { return techOf(n) === 'solar'; });
    var plants = loc.filter(function (n) { return n.type === 'plant_eia860m'; }).length, approx = loc.length - plants;
    var st = [];
    if (solar) st.push('<span><b>' + solar + '</b>solar price points (nodes)</span>');
    if (loc.length) st.push('<span><b>' + loc.length + '</b>on the map: ' + plants + ' at plant locations, ' + approx + ' approximate</span>');
    if (HUBS.length) st.push('<span><b>' + HUBS.length + ' hubs</b>benchmarks to compare against</span>');
    if (WIN.length === 2) st.push('<span><b>' + esc(WIN_LBL) + '</b>15-minute prices</span>');
    $('hero-stats').innerHTML = st.join('');
    if (META.profile_id) $('m-profile').textContent = META.profile_id;
    if ($('m-win12')) $('m-win12').textContent = WIN_LBL;
    if ($('m-winsced')) $('m-winsced').textContent = SCED.label;
    document.querySelectorAll('.m-hi').forEach(function (e) { e.textContent = CONF.HIGH_KM; });
    document.querySelectorAll('.m-med').forEach(function (e) { e.textContent = CONF.MED_KM; });
    var f = [];
    if (WIN.length === 2) f.push('Price window: ' + esc(WIN_LBL) + ' (operating days, America/Chicago). Prices: ' + esc(String(META.price || 'ERCOT NP6-905-CD 15-minute RT SPP')) + '.');
    if (META.sced) f.push('Actual-output (SCED) window: ' + esc(SCED.label) + '. Source: ' + esc(String(META.sced.source || 'ERCOT NP3-965-ER')) + '.');
    f.push('Profile: ' + esc(META.profile_id || 'clear-sky-v1') + ' (hypothetical, ' + esc(PMW) + ' MW AC). Calc ' + esc(META.calc_version || '?') + (META.generated ? ', generated ' + esc(META.generated) : '') + '.');
    f.push('Hero photo: Big Star Solar Project, Bastrop County, Texas, by <a href="https://commons.wikimedia.org/wiki/File:Big_Star_Solar_Project_Bastrop_County_Texas_2025.jpg">Nv8200p</a>, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>. Basemap &copy; OpenStreetMap contributors / Esri. Counties: U.S. Census Bureau.');
    $('sc-build').innerHTML = '<p class="eyebrow" style="margin-top:14px">Data build and credits</p>' + f.map(function (x) { return '<p class="note">' + x + '</p>'; }).join('');
  })();
  if (window.GL) document.querySelectorAll('.defs a[data-term]').forEach(function(a){ var b = document.createElement('button'); b.type = 'button'; b.className = 'gl'; b.dataset.term = a.dataset.term; b.textContent = a.textContent; a.replaceWith(b); });
  // "What's this?" / term links open the Basis box (glossary popovers replace this when glossary.js ships, RS-23)
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href="#what-basis"], a[href="#method"]'); if (!a) return;
    var d = $(a.getAttribute('href').slice(1)); if (!d) return;
    e.preventDefault(); d.open = true; d.scrollIntoView({ behavior: 'smooth', block: 'start' }); var sm = d.querySelector('summary'); if (sm) sm.focus({ preventScroll: true });
  });

  renderAll();
  readHash();
  window.__sitecheck = { map: map, state: state, setPin: setPin, query: query };
})();
