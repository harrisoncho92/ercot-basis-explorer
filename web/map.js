/* ERCOT Basis Explorer - Map explorer.
   Numbers come ONLY from window.MAP_DATA (web/map_data.js, produced by the Python metrics module).
   Locations come from window.NODE_LOCATIONS (web/geo/node_locations.js, evidence in data/geo/node_locations.csv).
   No formulas are re-implemented here: this file only selects, colors, sorts and formats. */
(function () {
  'use strict';

  var MD = window.MAP_DATA || null;
  var LOC = window.NODE_LOCATIONS || {};
  var $ = function (id) { return document.getElementById(id); };
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function isNum(v) { return typeof v === 'number' && isFinite(v); }
  function fmt(v, d, signed) {
    if (!isNum(v)) return 'n/a';
    var s = Math.abs(v).toFixed(d == null ? 2 : d);
    if (v < 0 && Number(s) !== 0) return '\u2212' + s;
    return (signed && Number(s) !== 0 ? '+' : '') + s;
  }
  function usd(v) {
    if (!isNum(v)) return 'n/a';
    var s = Math.abs(Math.round(v)).toLocaleString('en-US');
    return (v < 0 && Math.round(v) !== 0 ? '\u2212$' : '$') + s;
  }
  function pct(v, d) { return isNum(v) ? (v * 100).toFixed(d == null ? 1 : d) + '%' : 'n/a'; }
  function monthLabel(k) {
    var p = k.split('-');
    return MONTHS[parseInt(p[1], 10) - 1] + ' ' + p[0];
  }
  function dayDiff(a, b) { return Math.round((Date.parse(b) - Date.parse(a)) / 86400000) + 1; }

  /* ---------- status when data is missing ---------- */
  var statusEl = $('status');
  if (!MD || !MD.nodes) {
    $('data-missing').hidden = false;
  }

  /* ---------- node table model ---------- */
  var HUBS = (MD && MD.hubs) || [];
  var META = (MD && MD.meta) || {};
  var win = META.window_operating_days || [];
  var winLabel = win.length === 2 ? win[0] + ' to ' + win[1] : 'window';
  var winDays = win.length === 2 ? dayDiff(win[0], win[1]) : 0;
  var annualLabel = winDays >= 360 ? '$/yr' : '$ over window';

  var names = {};
  Object.keys(LOC).forEach(function (k) { names[k] = 1; });
  if (MD && MD.nodes) Object.keys(MD.nodes).forEach(function (k) { names[k] = 1; });
  var NODES = Object.keys(names).sort().map(function (id) {
    var l = LOC[id] || null, m = (MD && MD.nodes && MD.nodes[id]) || null;
    if ((m && m.tech && m.tech !== 'solar') || (l && l.tech && l.tech !== 'solar')) return null;
    var type = l ? l.type : 'unmapped';
    return {
      id: id,
      loc: l,
      m: m,
      type: type,
      conf: l ? l.conf : 'low',
      lat: l && isNum(l.lat) ? l.lat : null,
      lon: l && isNum(l.lon) ? l.lon : null,
      plant: l ? l.plant : '',
      county: l ? l.county : '',
      mw: l && isNum(l.mw) ? l.mw : null,
      zone: (m && m.load_zone) || (l && l.zone) || '',
      sub: (m && m.substation) || (l && l.sub) || '',
      kv: (m && m.kv != null ? m.kv : (l && l.kv)) || ''
    };
  });
  NODES = NODES.filter(Boolean);
  var BYID = {};
  NODES.forEach(function (n) { BYID[n.id] = n; });
  var ZONES = {};
  NODES.forEach(function (n) { if (n.zone) ZONES[n.zone] = 1; });
  var MONTHKEYS = {};
  NODES.forEach(function (n) {
    if (!n.m || !n.m.metrics) return;
    Object.keys(n.m.metrics).forEach(function (h) {
      var mo = n.m.metrics[h] && n.m.metrics[h].monthly;
      if (mo) Object.keys(mo).forEach(function (k) { MONTHKEYS[k] = 1; });
    });
  });
  var MONTHLIST = Object.keys(MONTHKEYS).sort();

  /* ---------- state ---------- */
  var state = {
    hub: 'own',
    period: 'window',
    zone: 'ALL',
    showApprox: true,
    selected: null,
    A: null,
    B: null,
    sortKey: 'basis',
    sortDir: 'desc'
  };

  /* ---------- value access (read-only from MAP_DATA) ---------- */
  function homeHub(n) { return (META.hub_for_zone || {})[n.zone] || (HUBS.indexOf(n.zone.replace(/^LZ_/, 'HB_')) >= 0 ? n.zone.replace(/^LZ_/, 'HB_') : null); }
  function nodeHub(n) { return state.hub === 'own' ? homeHub(n) : state.hub; }
  function baseline() { return state.hub === 'own' ? 'each node’s own zone hub' : state.hub + ' for every node'; }
  function hubMetrics(n) { return n.m && n.m.metrics ? n.m.metrics[nodeHub(n)] || null : null; }
  // returns {v, used, exp, reason, simple, has}
  function periodVal(n, period) {
    var hm = hubMetrics(n);
    if (!hm) return { has: false, v: null, reason: 'no metrics' };
    var o = period === 'window' ? hm.window : (hm.monthly && hm.monthly[period]);
    if (!o) return { has: false, v: null, reason: 'no data for period' };
    var reason = o.withheld_reason || null;
    return {
      has: true,
      v: reason ? null : (isNum(o.solar_weighted_basis) ? o.solar_weighted_basis : null),
      simple: reason ? null : (isNum(o.simple_avg_basis) ? o.simple_avg_basis : null),
      used: o.intervals_used, exp: o.intervals_expected,
      reason: reason, raw: o
    };
  }
  function withheldText(pv) {
    if (!pv.has) return 'no data';
    return state.period === 'window' ? 'history < 95% of window' : 'history < 95% of month';
  }

  /* ---------- colors ---------- */
  var STOPS = [[-1, [31, 95, 168]], [-0.5, [146, 197, 222]], [0, [247, 247, 247]], [0.5, [253, 184, 99]], [1, [184, 71, 10]]];
  function colorFor(v, dom) {
    var t = Math.max(-1, Math.min(1, v / dom));
    for (var i = 0; i < STOPS.length - 1; i++) {
      var a = STOPS[i], b = STOPS[i + 1];
      if (t >= a[0] && t <= b[0]) {
        var f = (t - a[0]) / (b[0] - a[0]);
        var c = [0, 1, 2].map(function (k) { return Math.round(a[1][k] + (b[1][k] - a[1][k]) * f); });
        return 'rgb(' + c.join(',') + ')';
      }
    }
    return '#f7f7f7';
  }
  var GREY = '#c9ced3';
  function niceDomain(vals) {
    if (!vals.length) return 5;
    var abs = vals.map(Math.abs).sort(function (a, b) { return a - b; });
    var m = abs[Math.min(abs.length - 1, Math.floor(abs.length * 0.95))];
    if (!(m > 0)) m = 1;
    var steps = [1, 2, 3, 5, 8, 10, 15, 20, 30, 50, 80, 100, 150, 200, 300, 500];
    for (var i = 0; i < steps.length; i++) if (steps[i] >= m) return steps[i];
    return Math.ceil(m / 100) * 100;
  }

  /* ---------- map ---------- */
  var TX_BOUNDS = L.latLngBounds([[25.6, -106.8], [36.7, -93.3]]);
  var map = L.map('map', {
    zoomControl: true, zoomSnap: 0.25, minZoom: 5, maxZoom: 12, worldCopyJump: false, attributionControl: true,
    maxBounds: TX_BOUNDS.pad(0.09), maxBoundsViscosity: 0.8   // Texas plus about 1 degree
  });
  function fitTexas() { map.invalidateSize(); map.fitBounds(TX_BOUNDS, { padding: [12, 12] }); }
  fitTexas();
  window.addEventListener('load', fitTexas);
  window.addEventListener('resize', function () { map.invalidateSize(); });
  map.createPane('counties'); map.getPane('counties').style.zIndex = 380;
  map.createPane('nodes'); map.getPane('nodes').style.zIndex = 450;
  map.getPane('counties').style.pointerEvents = 'none';

  /* Basemaps (all keyless). OSM is the default when served over http(s). OSM blocks tile requests that carry no
     Referer (file:// pages, inlined previews), so those contexts default to Esri Light Gray instead.
     CARTO's public basemaps now return an "API key required" placeholder, so they are not offered. */
  var osm = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
  });
  var esri = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}', {
    maxZoom: 16,
    attribution: 'Tiles &copy; Esri &mdash; Esri, DeLorme, NAVTEQ'
  });
  var none = L.layerGroup();
  var httpOrigin = /^https?:$/.test(location.protocol);
  (httpOrigin ? osm : esri).addTo(map);
  L.control.layers({ 'OpenStreetMap': osm, 'Esri Light Gray': esri, 'No basemap (counties only)': none }, null, { position: 'topright', collapsed: true }).addTo(map);
  var tileErrors = 0;
  [osm, esri].forEach(function (tl) {
    tl.on('tileerror', function () { tileErrors++; if (tileErrors === 3) $('tile-note').hidden = false; });
    tl.on('tileload', function () { tileErrors = 0; $('tile-note').hidden = true; });
  });
  if (window.TX_COUNTIES) {
    L.geoJSON(window.TX_COUNTIES, {
      pane: 'counties', interactive: false,
      style: { color: '#6b7785', weight: 0.7, opacity: 0.75, fill: false }
    }).addTo(map);
    map.attributionControl.addAttribution('Counties: U.S. Census Bureau 2023 cartographic boundaries');
  }
  map.attributionControl.addAttribution('Plant locations: EIA-860M (Oct 2026) via ERCOT CDR / NP4-160-SG');

  var renderer = L.svg({ pane: 'nodes', padding: 0.5 });
  var maxMw = 1;
  NODES.forEach(function (n) { if (n.mw && n.mw > maxMw) maxMw = n.mw; });
  function radius(n) { return 4 + 10 * Math.sqrt((n.mw || 100) / maxMw); }

  NODES.forEach(function (n) {
    if (n.lat == null || n.lon == null || n.type === 'unmapped') return;
    var mk = L.circleMarker([n.lat, n.lon], { renderer: renderer, radius: radius(n), weight: 1.2, color: '#222', fillOpacity: 0.9, fillColor: GREY });
    mk.on('click', function () { select(n.id, 'map'); });
    mk.bindTooltip('', { sticky: true, direction: 'top', opacity: 0.97 });
    n.marker = mk;
    mk.addTo(map);
  });
  var selRing = L.circleMarker([0, 0], { renderer: renderer, radius: 10, weight: 3, color: '#000', fill: false, interactive: false });

  function locLabel(n) {
    if (n.type === 'plant_eia860m') return 'plant location (EIA-860M), confidence ' + n.conf;
    if (n.type === 'county_centroid') return 'approximate (county center), confidence low';
    return 'unmapped (no verified location)';
  }

  /* ---------- controls ---------- */
  var hubSel = $('hub'), perSel = $('period'), zoneSel = $('zone');
  hubSel.insertAdjacentHTML('beforeend', '<option value="own">Each node’s own zone hub (default)</option>');
  HUBS.forEach(function (h) { hubSel.insertAdjacentHTML('beforeend', '<option value="' + esc(h) + '"' + (h === state.hub ? ' selected' : '') + '>' + esc(h) + '</option>'); });
  perSel.insertAdjacentHTML('beforeend', '<option value="window">12-month window (' + esc(winLabel) + ')</option>');
  MONTHLIST.forEach(function (k) { perSel.insertAdjacentHTML('beforeend', '<option value="' + k + '">' + esc(monthLabel(k)) + '</option>'); });
  zoneSel.insertAdjacentHTML('beforeend', '<option value="ALL">All load zones</option>');
  Object.keys(ZONES).sort().forEach(function (z) { zoneSel.insertAdjacentHTML('beforeend', '<option value="' + esc(z) + '">' + esc(z) + '</option>'); });
  hubSel.onchange = function () { state.hub = hubSel.value; refresh(); };
  perSel.onchange = function () { state.period = perSel.value; refresh(); };
  zoneSel.onchange = function () { state.zone = zoneSel.value; refresh(); };
  $('approx').onchange = function () { state.showApprox = this.checked; refresh(); };
  $('clear').onclick = function () { state.selected = null; state.A = null; state.B = null; refresh(); };
  $('maptoggle').onclick = function () {
    var box = $('mapbox'); var hid = box.classList.toggle('collapsed');
    this.textContent = hid ? 'Show map' : 'Hide map'; this.setAttribute('aria-expanded', String(!hid));
    if (!hid) setTimeout(fitTexas, 50);
  };

  function visible(n) { return state.zone === 'ALL' || n.zone === state.zone; }

  /* ---------- refresh ---------- */
  function periodName() { return state.period === 'window' ? '12-month window ' + winLabel : monthLabel(state.period); }

  function refresh() {
    var vals = [];
    NODES.forEach(function (n) {
      n.pv = periodVal(n, state.period);
      if (visible(n) && isNum(n.pv.v)) vals.push(n.pv.v);
    });
    var dom = niceDomain(vals);
    var shown = 0, mapped = 0, grey = 0;
    NODES.forEach(function (n) {
      if (!visible(n)) { if (n.marker && map.hasLayer(n.marker)) map.removeLayer(n.marker); return; }
      shown++;
      if (!n.marker) return;
      var isApprox = n.type === 'county_centroid';
      var show = !isApprox || state.showApprox;
      if (!show) { if (map.hasLayer(n.marker)) map.removeLayer(n.marker); return; }
      if (!map.hasLayer(n.marker)) n.marker.addTo(map);
      mapped++;
      var has = isNum(n.pv.v);
      if (!has) grey++;
      n.marker.setStyle({
        fillColor: has ? colorFor(n.pv.v, dom) : GREY,
        fillOpacity: isApprox ? 0.6 : 0.92,
        dashArray: (!has || isApprox) ? '3 3' : null,
        weight: n.id === state.selected ? 3 : 1.2,
        color: n.id === state.A ? '#7a1fa2' : (n.id === state.B ? '#007a6e' : '#222'),
        radius: radius(n)
      });
      n.marker.setTooltipContent(tipHtml(n));
    });
    drawLegend(dom);
    drawHeader();
    drawTable();
    drawPanel();
    updateRing();
    var warn = $('hub-warning'), outside = NODES.some(function(n){return visible(n) && homeHub(n) && homeHub(n) !== state.hub;});
    warn.hidden = state.hub === 'own' || !outside;
    warn.textContent = warn.hidden ? '' : 'Nodes outside the zones served by ' + state.hub + ' are compared with a hub their contracts rarely settle at.';
    var missingLoc = NODES.filter(function(n){return visible(n) && n.type === 'unmapped';}).length;
    $('tbl-cap').textContent += ' ' + missingLoc + ' nodes have no verified location yet, so they appear only in the list.';
    var sub = baseline() + ', ' + periodName();
    statusEl.textContent = 'Showing ' + shown + ' of ' + NODES.length + ' nodes (' + mapped + ' drawn on the map, ' + (shown - mapped) + ' only in the table); ' + grey + ' drawn nodes greyed (no eligible data). Colored by solar-weighted basis vs ' + sub + '.';
  }

  function tipHtml(n) {
    var pv = n.pv;
    var h = '<strong>' + esc(n.plant || n.id) + '</strong><br><span class="tt-rn">' + esc(n.id) + '</span><br>' +
      esc(n.county ? n.county + ' Co. \u00b7 ' : '') + esc(n.zone) + (n.mw ? ' \u00b7 ' + fmt(n.mw, 0) + ' MW' : '') + '<br>';
    if (isNum(pv.v)) h += 'Solar-weighted basis vs ' + esc(nodeHub(n)) + ': <strong>' + fmt(pv.v, 2, true) + ' $/MWh</strong>';
    else h += '<em>' + esc(withheldText(pv)) + '</em>';
    h += '<br><span class="tt-loc">' + esc(locLabel(n)) + '</span>';
    return h;
  }

  function updateRing() {
    var n = state.selected ? BYID[state.selected] : null;
    if (n && n.marker && map.hasLayer(n.marker)) {
      selRing.setLatLng([n.lat, n.lon]); selRing.setRadius(radius(n) + 5);
      if (!map.hasLayer(selRing)) selRing.addTo(map);
    } else if (map.hasLayer(selRing)) map.removeLayer(selRing);
  }

  /* ---------- legend ---------- */
  function drawLegend(dom) {
    var grad = STOPS.map(function (s) { return 'rgb(' + s[1].join(',') + ') ' + Math.round((s[0] + 1) * 50) + '%'; }).join(',');
    var tk = [-dom, -dom / 2, 0, dom / 2, dom].map(function (v, i) {
      return '<span style="left:' + (i * 25) + '%">' + (v === 0 ? '0' : fmt(v, dom % 1 ? 1 : 0, true)) + '</span>';
    }).join('');
    var sizes = [0.25, 1].map(function (f) {
      var mw = Math.round(maxMw * f / 10) * 10 || 10, r = 4 + 10 * Math.sqrt(mw / maxMw);
      return '<span class="szi"><svg width="' + (2 * r + 2) + '" height="' + (2 * r + 2) + '" aria-hidden="true"><circle cx="' + (r + 1) + '" cy="' + (r + 1) + '" r="' + r + '" fill="#e8e8e8" stroke="#222"/></svg>' + mw + ' MW</span>';
    }).join('');
    $('legend').innerHTML =
      '<div class="lg-title"><strong>Solar-weighted basis vs ' + esc(baseline()) + '</strong>, $/MWh &middot; ' + esc(periodName()) + '</div>' +
      '<div class="lg-bar" style="background:linear-gradient(to right,' + grad + ')" role="img" aria-label="Color scale from ' + fmt(-dom, 0) + ' to ' + fmt(dom, 0) + ' dollars per megawatt-hour, centered at zero"></div>' +
      '<div class="lg-ticks">' + tk + '</div>' +
      '<div class="lg-note">Blue: node earned less than the hub. Orange: node earned more. Scale is symmetric around 0 (set to the 95th percentile of the nodes shown).</div>' +
      '<div class="lg-row"><span class="szi"><svg width="16" height="16" aria-hidden="true"><circle cx="8" cy="8" r="6" fill="' + GREY + '" stroke="#222" stroke-dasharray="3 3"/></svg>Greyed: history &lt; 95% of ' + (state.period === 'window' ? 'window' : 'month') + ' (withheld) or no data</span>' +
      '<span class="szi"><svg width="16" height="16" aria-hidden="true"><circle cx="8" cy="8" r="6" fill="#ddd" stroke="#222" stroke-dasharray="3 3" opacity=".7"/></svg>Dashed, faded: approximate (county center)</span></div>' +
      '<div class="lg-row">Size = capacity: ' + sizes + '</div>';
  }

  /* ---------- table ---------- */
  var COLS = [
    { k: 'id', t: 'Node', get: function (n) { return n.id; }, str: true },
    { k: 'plant', t: 'Plant (EIA-860M)', get: function (n) { return n.type === 'plant_eia860m' ? n.plant : ''; }, str: true },
    { k: 'county', t: 'County', get: function (n) { return n.county; }, str: true },
    { k: 'zone', t: 'Zone', get: function (n) { return n.zone; }, str: true },
    { k: 'kv', t: 'kV', get: function (n) { return parseFloat(n.kv); } },
    { k: 'mw', t: 'MW', get: function (n) { return n.mw; } },
    { k: 'loc', t: 'Location', get: function (n) { return n.type + ':' + n.conf; }, str: true },
    { k: 'basis', t: 'Solar-weighted basis ($/MWh)', tip: 'Basis weighted by when solar produces. This is the one that matters for a solar plant.', get: function (n) { return n.pv.v; } },
    { k: 'simple', t: 'Simple average (all hours)', tip: 'Average of every eligible interval, day and night, in $/MWh.', get: function (n) { return n.pv.simple; } },
    { k: 'capture', t: 'Capture $/MWh (window)', get: function (n) { var w = winObj(n); return w && !w.withheld_reason ? w.node_capture_price : null; } },
    { k: 'impact', t: 'Basis impact $ (window)', get: function (n) { var w = winObj(n); return w && !w.withheld_reason ? w.basis_impact_usd : null; } },
    { k: 'neg', t: 'MWh at < $0', tip: 'Share of this profile’s MWh made while the node price was below $0. Often when plants get curtailed; not a curtailment measure.', get: function (n) { var w = winObj(n); return w && !w.withheld_reason ? w.negative_price_exposure : null; } },
    { k: 'cov', t: 'Coverage', get: function (n) { return n.pv.has && n.pv.exp ? n.pv.used / n.pv.exp : null; } }
  ];
  var TIPS = {"id":"ERCOT resource node identifier.","plant":"Plant name from EIA-860M, where known.","county":"County of the cited location.","zone":"Grid region used to choose the default hub.","kv":"Substation voltage in kilovolts.","mw":"Plant capacity in megawatts.","loc":"Plant location, approximate county center, or unverified.","capture":"Average node price weighted by hypothetical solar output during the full window.","impact":"Difference in value vs the selected or home hub, for the hypothetical profile over the full window.","cov":"Share of expected intervals with eligible prices."};
  function winObj(n) { var hm = hubMetrics(n); return hm ? hm.window : null; }

  function cmp(a, b, col, dir) {
    var x = col.get(a), y = col.get(b);
    var xn = col.str ? (x == null || x === '') : !isNum(x), yn = col.str ? (y == null || y === '') : !isNum(y);
    if (xn && yn) return a.id < b.id ? -1 : 1;
    if (xn) return 1; if (yn) return -1;    // empties always last
    var r = col.str ? String(x).localeCompare(String(y)) : x - y;
    if (r === 0) {
      var ua = a.type === 'unmapped', ub = b.type === 'unmapped';
      if (ua !== ub) return ua ? 1 : -1;   // tie: mapped nodes first, regardless of direction
      return a.id < b.id ? -1 : 1;
    }
    return dir === 'asc' ? r : -r;
  }

  function cellHtml(n, c) {
    switch (c.k) {
      case 'id': return '<th scope="row" class="l"><button type="button" class="rowbtn" data-id="' + esc(n.id) + '">' + esc(n.id) + '</button></th>';
      case 'plant': return '<td class="l">' + esc(c.get(n) || (n.type === 'county_centroid' ? '(approx.) ' + (n.plant || '') : '')) + '</td>';
      case 'county': return '<td class="l">' + esc(n.county) + '</td>';
      case 'zone': return '<td class="l">' + esc(n.zone) + '</td>';
      case 'kv': return '<td>' + esc(n.kv) + '</td>';
      case 'mw': return '<td>' + (n.mw ? fmt(n.mw, 0) : 'n/a') + '</td>';
      case 'loc': return '<td class="l"><span class="lt lt-' + n.type + '">' + esc(n.type === 'plant_eia860m' ? 'plant ' + n.conf : (n.type === 'county_centroid' ? 'approx. county' : 'location unverified')) + '</span></td>';
      case 'basis':
        return isNum(n.pv.v) ? '<td class="' + (n.pv.v < 0 ? 'neg' : 'pos') + '">' + fmt(n.pv.v, 2, true) + '</td>' : '<td class="muted">' + (n.pv.has ? 'withheld' : 'no data') + '</td>';
      case 'simple': return '<td>' + fmt(n.pv.simple, 2, true) + '</td>';
      case 'capture': return '<td>' + fmt(c.get(n), 2) + '</td>';
      case 'impact': return '<td>' + usd(c.get(n)) + '</td>';
      case 'neg': return '<td>' + pct(c.get(n), 1) + '</td>';
      case 'cov': return '<td>' + (c.get(n) == null ? 'n/a' : pct(c.get(n), 1)) + '</td>';
    }
    return '<td></td>';
  }

  var phone = window.matchMedia('(max-width:600px)');
  var cardSort = $('card-sort');
  cardSort.innerHTML = COLS.map(function(c){return '<option value="'+c.k+'">'+esc(c.t)+'</option>';}).join('');
  cardSort.onchange = function(){state.sortKey=cardSort.value;state.sortDir=COLS.find(function(c){return c.k===state.sortKey;}).str?'asc':'desc';drawTable();};
  $('node-cards').addEventListener('click',function(e){var b=e.target.closest('button[data-id]');if(b)select(b.dataset.id,'table');});
  function cardList(rows) {
    cardSort.value=state.sortKey;
    $('node-cards').innerHTML=phone.matches ? rows.map(function(n){
      var w=winObj(n), v=n.pv.v;
      var amt=w && !w.withheld_reason && isNum(w.basis_impact_usd) && META.profile_ac_mw ? usd(w.basis_impact_usd/META.profile_ac_mw)+' per MW · '+winLabel : 'No dollar estimate';
      return '<li class="ux-card'+(state.selected===n.id?' sel':'')+'"><div class="top"><button class="nm" type="button" data-id="'+esc(n.id)+'">'+esc(n.plant||n.id)+'</button><span class="bv '+(isNum(v)?v<0?'neg':'pos':'na')+'">'+(isNum(v)?(v<0?'▼ ':v>0?'▲ ':'')+fmt(v,2,true)+' $/MWh':'No basis data')+'</span></div><p class="sub">'+esc(n.zone||'Zone unknown')+' · vs '+esc(nodeHub(n)||'no hub')+'<br>'+esc(amt)+'</p><span class="ux-pill'+(n.type==='unmapped'?' unv':'')+'">'+esc(n.type==='unmapped'?'location unverified':locLabel(n))+'</span><details><summary>More</summary><dl>'+COLS.map(function(c){var cell=cellHtml(n,c).replace(/^<td[^>]*>|<\/td>$/g,'');return '<dt>'+esc(c.t)+'</dt><dd>'+(c.k==='id'?esc(n.id):cell||'n/a')+'</dd>';}).join('')+'</dl></details></li>';
    }).join('') : '';
  }
  phone.addEventListener('change',drawTable);
  function drawTable() {
    var col = COLS.filter(function (c) { return c.k === state.sortKey; })[0] || COLS[7];
    var rows = NODES.filter(visible).sort(function (a, b) { return cmp(a, b, col, state.sortDir); });
    var head = '<tr>' + COLS.map(function (c) {
      var cur = c.k === state.sortKey;
      return '<th scope="col" class="' + (c.str ? 'l' : '') + '" aria-sort="' + (cur ? (state.sortDir === 'asc' ? 'ascending' : 'descending') : 'none') + '">' +
        '<button type="button" class="sortbtn" data-k="' + c.k + '" title="' + esc(c.tip || TIPS[c.k]) + '">' + esc(c.t) + '<span aria-hidden="true">' + (cur ? (state.sortDir === 'asc' ? ' \u25b2' : ' \u25bc') : '') + '</span></button></th>';
    }).join('') + '</tr>';
    var body = rows.map(function (n) {
      var cls = (n.id === state.selected ? 'sel ' : '') + (n.type === 'unmapped' ? 'unm ' : '') + (isNum(n.pv.v) ? '' : 'wh');
      return '<tr data-id="' + esc(n.id) + '" class="' + cls + '"' + (n.id === state.selected ? ' aria-current="true"' : '') + '>' + COLS.map(function (c) { return cellHtml(n, c); }).join('') + '</tr>';
    }).join('');
    $('tbl').innerHTML = '<thead>' + head + '</thead><tbody>' + body + '</tbody>';
    cardList(rows);
    $('tbl-cap').textContent = rows.length + ' nodes \u00b7 solar-weighted basis vs ' + baseline() + ', ' + periodName() + ' (window columns are always the full 12-month window)';
  }

  $('tbl').addEventListener('click', function (e) {
    var sb = e.target.closest('.sortbtn');
    if (sb) {
      var k = sb.getAttribute('data-k');
      if (state.sortKey === k) state.sortDir = state.sortDir === 'asc' ? 'desc' : 'asc';
      else { state.sortKey = k; state.sortDir = (k === 'id' || k === 'plant' || k === 'county' || k === 'zone' || k === 'loc') ? 'asc' : 'desc'; }
      drawTable(); var nb = document.querySelector('.sortbtn[data-k="' + k + '"]'); if (nb) nb.focus();
      return;
    }
    var tr = e.target.closest('tr[data-id]');
    if (tr) select(tr.getAttribute('data-id'), 'table');
  });

  /* ---------- selection + panel ---------- */
  function select(id, from) {
    state.selected = id;
    var n = BYID[id];
    if (from === 'table' && n && n.marker && map.hasLayer(n.marker)) map.panTo([n.lat, n.lon], { animate: true });
    refresh();
    if (from === 'map') {
      var tr = document.querySelector('#tbl tr[data-id="' + id + '"]'), wrap = $('tblwrap');
      if (tr && wrap) wrap.scrollTop = Math.max(0, tr.offsetTop - wrap.clientHeight / 2);
    }
    if (from === 'table') { var act = $('panel').querySelector('[data-act="A"]'); if (act) act.focus({preventScroll:true}); if (window.matchMedia('(max-width: 900px)').matches) $('panel').scrollIntoView({block:'start',behavior:'instant'}); }
  }

  function row(label, val, cls) { return '<tr><th scope="row">' + label + '</th><td class="' + (cls || '') + '">' + val + '</td></tr>'; }

  function monthlyChart(n) {
    var hm = hubMetrics(n);
    var mo = hm && hm.monthly ? hm.monthly : {};
    var keys = MONTHLIST.length ? MONTHLIST : Object.keys(mo).sort();
    if (!keys.length) return '<p class="muted">No monthly data.</p>';
    var vals = keys.map(function (k) { var o = mo[k]; return o && !o.withheld_reason && isNum(o.solar_weighted_basis) ? o.solar_weighted_basis : null; });
    var mx = 1; vals.forEach(function (v) { if (v != null && Math.abs(v) > mx) mx = Math.abs(v); });
    var W = 320, H = 150, pl = 30, pr = 6, pt = 8, pb = 34, ih = H - pt - pb, iw = W - pl - pr, zero = pt + ih / 2, bw = iw / keys.length;
    var s = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Monthly solar-weighted basis vs ' + esc(nodeHub(n)) + ' for ' + esc(n.id) + ', dollars per megawatt-hour">';
    s += '<line x1="' + pl + '" x2="' + (W - pr) + '" y1="' + zero + '" y2="' + zero + '" stroke="#555" stroke-width="1"/>';
    s += '<text x="' + (pl - 3) + '" y="' + (pt + 8) + '" text-anchor="end" font-size="9">' + fmt(mx, 0, true) + '</text><text x="' + (pl - 3) + '" y="' + (zero + 3) + '" text-anchor="end" font-size="9">0</text><text x="' + (pl - 3) + '" y="' + (pt + ih) + '" text-anchor="end" font-size="9">' + fmt(-mx, 0) + '</text>';
    keys.forEach(function (k, i) {
      var v = vals[i], x = pl + i * bw + bw * 0.15, w = bw * 0.7, o = mo[k];
      var sel = state.period === k;
      if (v == null) {
        s += '<g><title>' + esc(monthLabel(k)) + ': ' + (o ? 'history &lt; 95% of month (withheld)' : 'no data') + '</title><rect x="' + x + '" y="' + (zero - 3) + '" width="' + w + '" height="6" fill="#ddd" stroke="#999" stroke-dasharray="2 2"/></g>';
      } else {
        var h = Math.abs(v) / mx * (ih / 2), y = v >= 0 ? zero - h : zero;
        s += '<g><title>' + esc(monthLabel(k)) + ': ' + fmt(v, 2, true) + ' $/MWh (' + (o.intervals_used != null ? o.intervals_used + '/' + o.intervals_expected + ' intervals' : '') + ')</title><rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + Math.max(h, 0.8) + '" fill="' + (v >= 0 ? '#b8470a' : '#1f5fa8') + '"' + (sel ? ' stroke="#000" stroke-width="1.6"' : '') + '/></g>';
      }
      var p = k.split('-');
      s += '<text transform="translate(' + (x + w / 2 + 3) + ',' + (H - pb + 8) + ') rotate(60)" font-size="8">' + MONTHS[parseInt(p[1], 10) - 1] + " '" + p[0].slice(2) + '</text>';
    });
    return s + '</svg>';
  }

  function drawPanel() {
    var el = $('panel-body');
    var n = state.selected ? BYID[state.selected] : null;
    if (!n) {
      el.innerHTML = '<p class="muted">Click a point on the map or a row in the table to see the node\'s plant, location evidence, metrics and monthly bars. Use <em>Set as A</em> / <em>Set as B</em> to compare two nodes.</p>' + compareHtml();
      bindPanel(); return;
    }
    var hm = hubMetrics(n), w = hm ? hm.window : null;
    var h = '<h3 class="pn-title">' + esc(n.type === 'plant_eia860m' ? n.plant : n.id) + '</h3>';
    h += '<p class="pn-rn"><code>' + esc(n.id) + '</code> &middot; ' + esc(n.county ? n.county + ' County' : 'county unknown') + ' &middot; ' + esc(n.zone) + ' &middot; ' + esc(n.kv) + ' kV' + (n.sub ? ' (substation ' + esc(n.sub) + ')' : '') + (n.mw ? ' &middot; ' + fmt(n.mw, 0) + ' MW (ERCOT CDR)' : '') + '</p>';
    h += '<p class="pn-loc"><span class="lt lt-' + n.type + '">' + esc(locLabel(n)) + '</span></p>';
    if (n.type === 'plant_eia860m') h += '<p class="note">Point = EIA-860M plant location' + (n.loc.eia_id ? ' (plant id ' + esc(n.loc.eia_id) + ')' : '') + ', a proxy for the electrical node (which is at the ERCOT substation).</p>';
    if (n.type === 'county_centroid') h += '<p class="note">Approximate: no plant matched with enough evidence, so the point is the county center (Census). It is not the plant location.</p>';
    if (n.type === 'unmapped') h += '<p class="note">No verified location, so this node is not drawn on the map.</p>';
    h += '<div class="pn-btns"><button type="button" class="btn" data-act="A">Set as A' + (state.A === n.id ? ' \u2713' : '') + '</button><button type="button" class="btn" data-act="B">Set as B' + (state.B === n.id ? ' \u2713' : '') + '</button></div>';
    h += '<h4>Metrics vs ' + esc(nodeHub(n)) + ' <span class="tag tag-calc">Calculated</span></h4>';
    if (!w) h += '<p class="muted">No metrics for this node in map_data.js.</p>';
    else if (w.withheld_reason) h += '<p class="warn">Withheld: history &lt; 95% of window (' + esc(w.withheld_reason) + '). Intervals ' + esc(w.intervals_used) + ' / ' + esc(w.intervals_expected) + '.</p>';
    else {
      h += '<table class="kv"><tbody>' +
        row('Solar-weighted basis', fmt(w.solar_weighted_basis, 2, true) + ' $/MWh', w.solar_weighted_basis < 0 ? 'neg' : 'pos') +
        row('Simple average basis', fmt(w.simple_avg_basis, 2, true) + ' $/MWh') +
        row('Node capture price', fmt(w.node_capture_price, 2) + ' $/MWh') +
        row('Basis impact (' + (META.profile_ac_mw || 100) + ' MW profile)', usd(w.basis_impact_usd) + ' ' + (winDays >= 360 ? 'per year' : 'over window'), w.basis_impact_usd < 0 ? 'neg' : 'pos') +
        row('Negative-price exposure', pct(w.negative_price_exposure, 1) + ' of MWh') +
        row('Coverage', pct(w.coverage, 1) + ' (' + esc(w.intervals_used) + ' / ' + esc(w.intervals_expected) + ' intervals)') +
        '</tbody></table>';
    }
    if (state.period !== 'window') {
      var pv = n.pv;
      h += '<p class="note">Selected period (' + esc(monthLabel(state.period)) + '): ' + (isNum(pv.v) ? '<strong>' + fmt(pv.v, 2, true) + ' $/MWh</strong> solar-weighted' : '<em>' + esc(withheldText(pv)) + '</em>') + '</p>';
    }
    h += '<h4>Monthly solar-weighted basis, $/MWh</h4>' + monthlyChart(n);
    h += '<p class="note">Orange = node above ' + esc(nodeHub(n)) + ', blue = below. Grey dashed = withheld (history &lt; 95% of month). Limits: hypothetical clear-sky profile; not a forecast or curtailment estimate.</p>';
    h += '<details class="ev"><summary>Location evidence and sources</summary><p><strong>Evidence chain:</strong> ' + esc(n.loc ? n.loc.evidence : 'none') + '</p>' +
      (n.loc && n.loc.sources && n.loc.sources.length ? '<ul>' + n.loc.sources.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ul>' : '') +
      (n.loc ? '<p class="note">Mapped on ' + esc(n.loc.mapped_on) + '.</p>' : '') + '</details>';
    el.innerHTML = (state.A || state.B) ? compareHtml() + h : h + compareHtml();
    bindPanel();
  }

  // Snapshot audit: these NP6-905-CD series have identical delivery-day/hour/interval/DST keys.
  // This fallback expires on refresh. Matching counts alone do not establish alignment.
  var auditedBuild = '2026-11-28T20:04:43+00:00';
  var auditedNodes = ['ASCK_SLR_RN','BYNM_SLR_RN','DIVR_SLR_RN','GRYH_SLR_RN','PHOEBE_ALL'];
  var auditedHubs = ['HB_NORTH','HB_WEST'];
  function sameIntervals(A, B, ha, hb, a, b) {
    if (!a || !b || !isNum(a.intervals_used) || a.intervals_used <= 0 ||
        a.intervals_used !== b.intervals_used || a.intervals_expected !== b.intervals_expected) return false;
    return a.intervals_used === a.intervals_expected ||
      (META.generated === auditedBuild && auditedNodes.indexOf(A.id) >= 0 && auditedNodes.indexOf(B.id) >= 0 &&
       auditedHubs.indexOf(ha) >= 0 && auditedHubs.indexOf(hb) >= 0);
  }
  function comparisonName(n) { return n ? (n.type === 'plant_eia860m' && n.plant ? n.plant : n.id) : 'not set'; }
  function compareHtml() {
    var A = state.A ? BYID[state.A] : null, B = state.B ? BYID[state.B] : null;
    var nameA = esc(comparisonName(A)), nameB = esc(comparisonName(B));
    var h = (A || B ? '<p class="ux-cmpchip">Compare: A <b>' + nameA + '</b> · B <b>' + nameB + '</b></p>' : '') + '<div class="cmpbox"><h3 class="cmp-h">Compare</h3>';
    if (!(A && B)) return h + '<p class="muted">Pick a node (tap its name on a card), then use <em>Set as A</em> or <em>Set as B</em>.</p></div>';
    var ha = nodeHub(A), hb = nodeHub(B), sameHub = !!ha && ha === hb;
    var pa = A.pv, pb = B.pv, wa = winObj(A), wb = winObj(B);
    var windowAligned = sameIntervals(A, B, ha, hb, wa, wb) && isNum(wa.generation_mwh) && wa.generation_mwh > 0 && wa.generation_mwh === wb.generation_mwh;
    var aligned = state.period === 'window' ? windowAligned : sameIntervals(A, B, ha, hb, pa.raw, pb.raw);
    var basisData = isNum(pa.v) && isNum(pb.v);
    var dv = sameHub && aligned && basisData ? pa.v - pb.v : null;
    var ia = wa && !wa.withheld_reason ? wa.basis_impact_usd : null, ib = wb && !wb.withheld_reason ? wb.basis_impact_usd : null;
    var di = sameHub && windowAligned && isNum(ia) && isNum(ib) ? ia - ib : null;
    var ca = wa && !wa.withheld_reason ? wa.node_capture_price : null, cb = wb && !wb.withheld_reason ? wb.node_capture_price : null;
    var dc = windowAligned && isNum(ca) && isNum(cb) ? ca - cb : null;
    var missing = !basisData ? 'Basis missing or withheld for one or both nodes.' : 'This export cannot verify identical intervals and solar weights for both nodes.';
    if (isNum(dv)) h += '<p><strong>' + nameA + ' − ' + nameB + ': ' + usdPrice(dv) + '/MWh</strong> in solar-weighted basis, both vs ' + esc(ha) + '.</p>';
    else if (!sameHub && ha && hb) h += '<p class="warn">Different benchmarks: A uses ' + esc(ha) + ' and B uses ' + esc(hb) + '. Subtracting those basis values would not give the node-price spread. Choose one hub in the Hub control for a common-benchmark comparison.</p>';
    else if (!sameHub) h += '<p class="warn">No common benchmark. Choose one hub in the Hub control.</p>';
    else h += '<p class="warn">Both nodes use ' + esc(ha) + '. No basis difference shown: ' + esc(missing) + '</p>';
    if (state.hub !== 'own' && (A.zone !== B.zone || homeHub(A) !== ha || homeHub(B) !== hb)) h += '<div class="warn ux-cmpwarn">A is in ' + esc(A.zone) + ', B in ' + esc(B.zone) + '. One hub mixes location with zone.<br><button type="button" class="btn" data-act="own">Compare each with its own hub</button></div>';
    h += '<div class="tablewrap"><table class="kv"><thead><tr><th></th><th>A<br><small>' + esc(ha || 'No hub') + '</small></th><th>B<br><small>' + esc(hb || 'No hub') + '</small></th><th>A − B</th></tr></thead><tbody>';
    function compareRow(label, windowText, a, b, result) {
      return '<tr><th scope="row">' + label + '<br><small>' + esc(windowText) + '</small></th><td>' + a + '</td><td>' + b + '</td><td><strong>' + result + '</strong></td></tr>';
    }
    function value(x, format) { return isNum(x) ? format(x) : 'No data'; }
    h += compareRow('Solar-weighted basis, $/MWh', periodName(), value(pa.v, usdPrice), value(pb.v, usdPrice), isNum(dv) ? usdPrice(dv) : !sameHub ? 'No shared hub' : !basisData ? 'Data missing' : 'Not aligned');
    if (sameHub) h += compareRow('Basis impact, $', winLabel, value(ia, usd), value(ib, usd), isNum(di) ? usd(di) : !isNum(ia) || !isNum(ib) ? 'Data missing' : 'Not aligned');
    h += compareRow('Node capture price, $/MWh', winLabel, value(ca, usdPrice), value(cb, usdPrice), isNum(dc) ? usdPrice(dc) : !isNum(ca) || !isNum(cb) ? 'Data missing' : 'Not aligned');
    h += '</tbody></table></div>';
    if (aligned && basisData) h += '<p class="note">Selected period: same ' + pa.used.toLocaleString('en-US') + ' of ' + pa.exp.toLocaleString('en-US') + ' expected price intervals and same hypothetical solar profile. Missing intervals are excluded, never zero-filled.</p>';
    else if (pa.has && pb.has && pa.used !== pb.used) h += '<p class="note">Intervals used: A ' + esc(pa.used) + ', B ' + esc(pb.used) + '. Different counts cannot establish a paired spread.</p>';
    h += '<p class="note">Limits: historical prices and a hypothetical clear-sky profile; not a forecast or curtailment estimate.</p>';
    return h + '</div>';
  }
  function usdPrice(v) { var s = fmt(v, 2, true); return s.replace(/^([+−]?)/, '$1$'); }

  function bindPanel() {
    var bs = $('panel-body').querySelectorAll('[data-act]');
    for (var i = 0; i < bs.length; i++) bs[i].onclick = function () {
      var a = this.getAttribute('data-act');
      if (a === 'own') {state.hub = 'own'; hubSel.value = 'own'; refresh(); hubSel.focus(); return;}
      if (!state.selected) return;
      if (a === 'A') { state.A = state.selected; if (state.B === state.A) state.B = null; }
      else { state.B = state.selected; if (state.A === state.B) state.A = null; }
      refresh();
      var next = $('panel').querySelector('[data-act="'+a+'"]'); if (next) next.focus({preventScroll:true});
    };
  }

  /* ---------- header: data-driven takeaway + one-line meta ---------- */
  var LONGMON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function isoLabel(s) { var p = String(s).split('-'); return LONGMON[parseInt(p[1], 10) - 1] + ' ' + parseInt(p[2], 10) + ', ' + p[0]; }
  function sd(v) { return (v < 0 ? '\u2212' : '+') + '$' + Math.abs(v).toFixed(2); }
  function drawHeader() {
    var lo = null, hi = null;
    NODES.forEach(function (n) {
      var w = winObj(n);
      if (!w || w.withheld_reason || !isNum(w.solar_weighted_basis)) return;
      if (lo === null || w.solar_weighted_basis < lo) lo = w.solar_weighted_basis;
      if (hi === null || w.solar_weighted_basis > hi) hi = w.solar_weighted_basis;
    });
    var h = baseline();
    var counts = {below:0, above:0};
    NODES.forEach(function(n){if(!visible(n) || !isNum(n.pv.v)) return; if(n.pv.v<0)counts.below++; if(n.pv.v>0)counts.above++;});
    $('phero-stats').innerHTML = '<span><b>▼ ' + counts.below + '</b> below</span><span><b>▲ ' + counts.above + '</b> above</span><span>vs ' + esc(h) + ' · ' + esc(periodName()) + '</span>';
    var tk = 'Blue = earned less than ' + h + ', orange = earned more.';
    if (lo !== null) tk += ' Range ' + sd(lo) + ' to ' + sd(hi) + '/MWh over ' + (winDays >= 360 ? '12 months' : 'the window') + '.';
    $('takeaway').textContent = tk;
    var parts = [];
    if (win.length === 2) parts.push(esc(isoLabel(win[0])) + ' &ndash; ' + esc(isoLabel(win[1])));
    parts.push('vs ' + esc(baseline()));
    if (META.price) parts.push(esc(String(META.price).replace(/\s*\(Public API\)/, '').replace('15-minute', '15-min')));
    $('meta').innerHTML = parts.join(' &middot; ') || 'Waiting for map_data.js';
  }
  (function () {
    var bits = [];
    if (META.calc_version) bits.push('Calc ' + esc(META.calc_version));
    if (META.generated) bits.push('Generated ' + esc(META.generated));
    if (META.profile_id) bits.push('Profile <code>' + esc(META.profile_id) + '</code> (hypothetical, ' + esc(META.profile_ac_mw) + ' MW AC)');
    var c = $('calcmeta'); if (c) c.innerHTML = bits.join(' &middot; ');
  })();

  refresh();
  window.__map = { map: map, state: state, select: select };

  /* deep link from Site check: map.html#node=ID&hub=HB_X (display only) */
  (function () {
    var q = {}; location.hash.replace(/^#/, '').split('&').forEach(function (kv) { var p = kv.split('='); if (p[0]) q[p[0]] = decodeURIComponent(p[1] || ''); });
    if (q.hub && HUBS.indexOf(q.hub) >= 0) { state.hub = q.hub; hubSel.value = q.hub; refresh(); }
    if (q.node && BYID[q.node]) {
      select(q.node, 'link');
      var n = BYID[q.node];
      if (n.lat != null && n.lon != null && n.type !== 'unmapped') map.setView([n.lat, n.lon], 8);
    }
  })();
})();
