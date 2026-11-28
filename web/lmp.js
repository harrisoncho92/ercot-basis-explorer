/* lmp.js - page code for "What is LMP?" (lmp.html). All math lives in lmp_model.js (window.LMPModel);
   this file only builds scenarios, draws the one-line diagram, and writes the explanations. */
(function () {
  'use strict';
  var M = window.LMPModel;
  if (!M) return;

  /* ---------------- helpers ---------------- */
  var MINUS = '\u2212\u2060';   // minus + word joiner: never break between the sign and the number
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function r2(v) { var r = Math.round(v * 100) / 100; return Math.abs(r) < 0.005 ? 0 : r; }
  function num(v, d) {
    var r = r2(v); d = d === undefined ? (r % 1 === 0 ? 0 : 2) : d;
    return Math.abs(r).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
  }
  function money(v) { if (!isFinite(v)) return 'n/a'; var r = r2(v); return (r < 0 ? MINUS : '') + '$' + num(r); }          // -$20
  function smoney(v) { if (!isFinite(v)) return 'n/a'; var r = r2(v); return (r > 0 ? '+' : r < 0 ? MINUS : '') + '$' + num(r); } // +$5 / -$65 / $0
  function mw(v) { var r = Math.round(v * 10) / 10; return (r < 0 ? MINUS : '') + Math.abs(r).toLocaleString('en-US', { maximumFractionDigits: 1 }); }
  function smw(v) { var r = Math.round(v * 10) / 10; return (r > 0 ? '+' : r < 0 ? MINUS : '') + Math.abs(r).toLocaleString('en-US', { maximumFractionDigits: 1 }); }
  function dollars(v) { var r = Math.round(v); return (r < 0 ? MINUS : '') + '$' + Math.abs(r).toLocaleString('en-US'); }
  var TYPE_LABEL = { solar: 'Solar', wind: 'Wind', gas: 'Gas', baseload: 'Coal/nuclear' };
  function isRen(t) { return t === 'solar' || t === 'wind'; }

  /* ---------------- scenarios ---------------- */
  var uid = 0; function nid(p) { uid++; return p + uid; }

  function westNet(o) {
    o = o || {};
    var net = {
      buses: [
        { id: 'W', name: 'West', load: o.lW, nx: 0.04, ny: 0.62, gside: 'up', lside: 'down', m: [0.25, 0.0, 'up', 'right'] },
        { id: 'H', name: 'Hub', load: o.lH, nx: 0.42, ny: 0.62, gside: 'up', lside: 'down', m: [0.45, 0.6, 'down', 'left'] },
        { id: 'N', name: 'North', load: o.lN, nx: 0.94, ny: 0.0, gside: 'up', lside: 'left', m: [0.95, 0.15, 'up', 'left'] },
        { id: 'S', name: 'South', load: o.lS, nx: 0.94, ny: 1.0, gside: 'down', lside: 'left', m: [0.95, 0.95, 'down', 'left'] }],
      lines: [
        { id: 'WH', from: 'W', to: 'H', x: 0.1, limit: o.lim === undefined ? 300 : o.lim },
        { id: 'HN', from: 'H', to: 'N', x: 0.1, limit: 1000 },
        { id: 'HS', from: 'H', to: 'S', x: 0.1, limit: 1000 },
        { id: 'NS', from: 'N', to: 'S', x: 0.1, limit: 1000 }],
      gens: [
        { id: 'ws', name: 'West solar', type: 'solar', bus: 'W', cap: 600, avail: o.solar, offer: -20 },
        { id: 'hg', name: 'Hub gas', type: 'gas', bus: 'H', cap: 1400, offer: 45 },
        { id: 'nn', name: 'North nuclear', type: 'baseload', bus: 'N', cap: 1000, offer: o.nukeOffer === undefined ? 15 : o.nukeOffer },
        { id: 'sp', name: 'South peaker', type: 'gas', bus: 'S', cap: 600, offer: 80 }]
    };
    return net;
  }

  var SCENARIOS = {
    uncongested: { label: '1. Uncongested: one price everywhere', short: 'Uncongested',
      take: 'No line is full, so every bus pays the same price. Basis = $0.',
      desc: 'Morning. West solar makes 300 MW; West uses 150 MW and exports 150 MW on a 300 MW line. Nothing is full, so every bus pays the same price and basis is $0.',
      make: function () { return { net: westNet({ lW: 150, lH: 500, lN: 900, lS: 700, solar: 300 }), hub: { mode: 'bus', bus: 'H' } }; } },
    westNoon: { label: '2. West Texas solar at noon', short: 'West solar at noon',
      take: 'The West\u2192Hub line is full, so cheap West solar can\u2019t get out. West\u2019s price falls to its own solar offer; the gap is the basis, and its size equals the line\u2019s shadow price.',
      desc: 'Noon. West solar could make 600 MW, but West uses only 150 MW and the export line to the Hub carries at most 300 MW. The line binds, the West price collapses to the solar offer, basis goes negative, and solar is curtailed.',
      make: function () { return { net: westNet({ lW: 150, lH: 500, lN: 900, lS: 700, solar: 600 }), hub: { mode: 'bus', bus: 'H' } }; } },
    evening: { label: '3. Evening ramp: solar gone', short: 'Evening ramp',
      take: 'Prices are high everywhere, but no line is full, so basis is still $0. High prices don\u2019t create basis; a full line does.',
      desc: 'Early evening. The sun is down and load is higher. The West imports power instead of exporting, no line is full, and a gas peaker sets one high price everywhere. No basis.',
      make: function () { return { net: westNet({ lW: 250, lH: 650, lN: 1050, lS: 850, solar: 0 }), hub: { mode: 'bus', bus: 'H' } }; } },
    loop: { label: '4. Loop flow surprise', short: 'Loop flow',
      take: 'Power splits over parallel paths, so one full line can change prices at a bus it doesn\u2019t even touch.',
      desc: 'Three buses in a triangle. Power from the cheap plant splits over both paths (2/3 direct, 1/3 the long way). When the direct A\u2013City line fills, serving 1 more MW in the City means backing the cheap plant off and running the dear one up by 2 MW. The City price ends up above every offer.',
      make: function () {
        return { net: {
          buses: [{ id: 'A', name: 'A', load: 0, nx: 0.06, ny: 0.92, gside: 'down', lside: 'up' },
                  { id: 'B', name: 'B', load: 0, nx: 0.94, ny: 0.92, gside: 'down', lside: 'up' },
                  { id: 'C', name: 'City', load: 300, nx: 0.5, ny: 0.0, gside: 'up', lside: 'right' }],
          lines: [{ id: 'AB', from: 'A', to: 'B', x: 0.1, limit: 1000 }, { id: 'BC', from: 'B', to: 'C', x: 0.1, limit: 1000 }, { id: 'AC', from: 'A', to: 'C', x: 0.1, limit: 180 }],
          gens: [{ id: 'ga', name: 'A cheap gas', type: 'gas', bus: 'A', cap: 500, offer: 20 }, { id: 'gb', name: 'B dear gas', type: 'gas', bus: 'B', cap: 500, offer: 50 }] },
          hub: { mode: 'bus', bus: 'C' }, focus: 'C' };
      } },
    basisOnly: { label: 'Example: basis, no curtailment', short: 'Basis only', extra: true,
      take: 'A full line creates basis even when no solar is curtailed: here a West gas plant is the one that backs off.',
      desc: 'Cloudy noon: West solar has only 250 MW, so a West gas unit ($28) fills the full export line. Basis is negative, but no solar is curtailed.',
      make: function () {
        var net = westNet({ lW: 150, lH: 500, lN: 900, lS: 700, solar: 250 });
        net.gens.splice(1, 0, { id: 'wg', name: 'West gas', type: 'gas', bus: 'W', cap: 400, offer: 28 });
        return { net: net, hub: { mode: 'bus', bus: 'H' } };
      } },
    curtOnly: { label: 'Example: curtailment, no basis', short: 'Curtailment only', extra: true,
      take: 'Too much solar everywhere and no full line: solar is curtailed, but every bus has the same price, so basis is $0.',
      desc: 'Mild spring noon with low load and solar at both West and Hub. The West line was upgraded to 1,000 MW, so nothing is full. Nuclear bids \u2212$30 to stay online. Too much solar everywhere: one negative price, basis $0, solar curtailed.',
      make: function () {
        var net = westNet({ lW: 150, lH: 500, lN: 800, lS: 600, solar: 600, lim: 1000, nukeOffer: -30 });
        net.gens.splice(2, 0, { id: 'hs', name: 'Hub solar', type: 'solar', bus: 'H', cap: 800, avail: 800, offer: -15 });
        return { net: net, hub: { mode: 'bus', bus: 'H' } };
      } }
  };
  var MAIN_SCEN = ['uncongested', 'westNoon', 'evening'];
  var ADV_SCEN = ['loop'];   // RS-10b: loop flow lives behind "Advanced"
  function gl(key, label) { return window.GL ? window.GL.term(key, label) : esc(label); }

  /* ---------------- state ---------------- */
  var S = { net: null, hub: null, focus: null, scen: 'westNoon', edited: false, an: null };

  function loadScenario(key) {
    var sc = SCENARIOS[key]; if (!sc) return;
    var m = sc.make();
    S.net = m.net; S.hub = m.hub; S.focus = m.focus || null; S.scen = key; S.edited = false;
    renderScenarioButtons(); renderControls(); recompute();
  }

  /* ---------------- compute ---------------- */
  var pending = false;
  function recompute() {
    if (pending) return; pending = true;
    setTimeout(function () {   // coalesce slider bursts; not rAF, which pauses in background tabs
      pending = false;
      try { S.an = M.analyze(S.net, S.hub); } catch (e) { S.an = { status: 'error', error: String(e && e.message || e) }; }
      if (S.an.status === 'optimal') S.hub = S.an.hub;
      renderDiagram(); renderPanel(); renderLP();
    }, 16);
  }
  function markEdited() { if (!S.edited) { S.edited = true; renderScenarioButtons(); } }

  /* ---------------- explanations ---------------- */
  function busIdx(id) { for (var i = 0; i < S.net.buses.length; i++) if (S.net.buses[i].id === id) return i; return -1; }

  // what supplies the next MW at bus k (from the +1 MW re-solve)
  function recipe(an, k) {
    var r = an.recipe[k] || [], lmp = an.lmp[k];
    var shed = r.filter(function (x) { return x.kind === 'shed'; });
    var gens = r.filter(function (x) { return x.kind === 'gen'; });
    if (!r.length) return { text: 'nothing extra (it costs $0)', simple: true };
    if (shed.length && shed.some(function (x) { return x.delta > 0.5; })) return { text: 'no plant that can reach it, so load is shed at the $5,000/MWh value of lost load', simple: true, shed: true };
    var tot = 0; r.forEach(function (x) { tot += Math.abs(x.delta); });
    if (gens.length === 1 && Math.abs(gens[0].delta - 1) < 1e-6) return { text: gens[0].gen.name + ' at ' + money(gens[0].gen.offer), simple: true, gen: gens[0].gen };
    if (tot > 25 || shed.length) return { text: 'a re-dispatch of several plants', simple: false };
    var parts = gens.map(function (x) { return x.gen.name + ' ' + smw(x.delta) + ' MW'; });
    var calc = gens.map(function (x, i) { var t = mw(Math.abs(x.delta)) + ' \u00d7 ' + money(x.gen.offer); return (i === 0 ? (x.delta < 0 ? MINUS : '') : (x.delta < 0 ? ' ' + MINUS + ' ' : ' + ')) + t; }).join('');
    return { text: parts.join(' and ') + ' (' + calc + ' = ' + money(lmp) + ')', simple: false, mixed: gens.some(function (x) { return x.delta < 0; }) };
  }

  function lineName(L) { return L.fromName + '\u2013' + L.toName; }

  function pickFocus(an) {
    var k = S.focus ? busIdx(S.focus) : -1;
    if (k >= 0) return k;
    var hubK = an.hub.mode === 'bus' ? busIdx(an.hub.bus) : -1, best = -1, bv = -1;
    an.basis.forEach(function (b, i) { if (i === hubK) return; if (Math.abs(b) > bv + 1e-9) { bv = Math.abs(b); best = i; } });
    return best >= 0 ? best : 0;
  }

  function explainHTML(an) {
    var k = pickFocus(an), bus = S.net.buses[k], hubK = an.hub.mode === 'bus' ? busIdx(an.hub.bus) : -1;
    var binding = an.lines.filter(function (L) { return L.binding; });
    var rf = recipe(an, k), html = '';
    var hubName = an.hub.mode === 'bus' ? S.net.buses[hubK].name : 'hub';
    var basisCls = an.basis[k] < -0.005 ? 'lmp-below' : an.basis[k] > 0.005 ? 'lmp-above' : '';
    if (!binding.length) {
      var allSame = an.lmp.every(function (v) { return Math.abs(v - an.lmp[0]) < 0.005; });
      if (allSame) {
        html += '<p class="lmp-headline">No line is full, so the cheapest available power can reach every bus. The next MW anywhere comes from <strong>' + esc(rf.text) + '</strong> &rarr; every bus pays <strong>' + money(an.lmp[k]) + '/MWh</strong> and basis is <strong>$0/MWh</strong>.</p>';
      } else {
        html += '<p class="lmp-headline">No line is full, but the buses are not connected to each other, so each island has its own price. ' + esc(bus.name) + ' LMP = <strong>' + money(an.lmp[k]) + '</strong>; basis vs ' + esc(hubName) + ' = <strong class="' + basisCls + '">' + smoney(an.basis[k]) + '/MWh</strong>.</p>';
      }
    } else {
      var full = binding.map(function (L) { return 'the <strong>' + esc(lineName(L)) + '</strong> line is full (' + mw(Math.abs(L.flow)) + ' of ' + mw(L.limit) + ' MW)'; }).join(' and ');
      full = full.charAt(0).toUpperCase() + full.slice(1);
      html += '<p class="lmp-headline">' + full + ', so the next MW in <strong>' + esc(bus.name) + '</strong> can only come from <strong>' + esc(rf.text) + '</strong> &rarr; ' + esc(bus.name) + ' LMP = <strong>' + money(an.lmp[k]) + '</strong>; ';
      if (an.hub.mode === 'bus' && hubK !== k) {
        var rh = recipe(an, hubK);
        html += 'at the <strong>' + esc(hubName) + '</strong> the next MW comes from <strong>' + esc(rh.text) + '</strong> &rarr; ' + esc(hubName) + ' LMP = <strong>' + money(an.lmp[hubK]) + '</strong>; ';
      } else if (an.hub.mode === 'avg') {
        html += 'the hub (' + esc(an.hubLabel) + ') = <strong>' + money(an.hubPrice) + '</strong>; ';
      }
      if (an.hub.mode === 'bus' && hubK === k) {
        var others = S.net.buses.map(function (b2, i2) { return i2 === k ? '' : esc(b2.name) + ' <strong class="' + (an.basis[i2] < -0.005 ? 'lmp-below' : an.basis[i2] > 0.005 ? 'lmp-above' : '') + '">' + smoney(an.basis[i2]) + '</strong>'; }).filter(Boolean).join(', ');
        html += 'this bus is the hub, so its basis is $0. Basis elsewhere ($/MWh): ' + others + '.</p>';
      } else {
        html += 'basis = <strong class="' + basisCls + '">' + smoney(an.basis[k]) + '/MWh</strong>.</p>';
      }
      if (rf.mixed) html += '<p class="lmp-why">Why does one plant go <em>down</em>? Power splits across every parallel path. To keep the full line at its limit, serving 1 more MW here means ramping one plant up by more than 1 MW and another down. That is how an LMP can land above (or below) every offer.</p>';
    }
    if (an.shedMW > 0.05) html += '<p class="lmp-why lmp-warn">' + mw(an.shedMW) + ' MW of load cannot be served and is shed. Its price is the assumed $5,000/MWh value of lost load.</p>';
    // curtailment sentence
    var curt = an.gens.filter(function (g) { return g.curtailed > 0.05; });
    if (curt.length) {
      var c = curt.map(function (g) { return esc(g.gen.name) + ' could make ' + mw(g.avail) + ' MW but runs ' + mw(g.p) + ' MW (<strong>' + mw(g.curtailed) + ' MW curtailed</strong>)'; }).join('; ');
      html += '<p class="lmp-why">' + c + '. ' + (binding.length ? 'Curtailment and basis come from the same full line, but basis is a price gap ($/MWh) and curtailment is lost volume (MW).' : 'No line is full, so this is system-wide oversupply, not a location problem: basis stays $0.') + '</p>';
    }
    var vsHub = an.hub.mode === 'bus' ? 'compared with the hub bus' + (hubName && hubName !== 'Hub' ? ' (' + esc(hubName) + ')' : '') : 'compared with the hub (' + esc(an.hubLabel) + ')';
    html += '<p class="lmp-focusnote">Explaining <strong>' + esc(bus.name) + '</strong> ' + vsHub + '. Tap another bus to switch.</p>';
    return html;
  }

  /* ---------------- side panel ---------------- */
  function renderPanel() {
    var an = S.an;
    if (!an || an.status !== 'optimal') {
      $('lmp-explain').innerHTML = '<p class="banner">The model could not be solved (' + esc(an ? (an.error || an.status) : 'no data') + '). Try another scenario.</p>';
      ['lmp-bus-table', 'lmp-line-table'].forEach(function (id) { $(id).innerHTML = ''; });
      $('lmp-curt').innerHTML = ''; $('lmp-totals').innerHTML = '';
      return;
    }
    $('lmp-explain').innerHTML = explainHTML(an);
    var hubK = an.hub.mode === 'bus' ? busIdx(an.hub.bus) : -1, fk = pickFocus(an);
    var h = '<caption class="sr">LMP and basis at each bus</caption><thead><tr><th scope="col">Bus</th><th scope="col">Load<br><span class="lmp-unit">MW</span></th><th scope="col">LMP<br><span class="lmp-unit">$/MWh</span></th><th scope="col">Basis vs hub<br><span class="lmp-unit">$/MWh</span></th></tr></thead><tbody>';
    S.net.buses.forEach(function (b, i) {
      var cls = an.basis[i] < -0.005 ? 'lmp-below' : an.basis[i] > 0.005 ? 'lmp-above' : '';
      var tag = (i === hubK || (an.hub.mode === 'avg' && an.hub.buses.indexOf(b.id) >= 0)) ? ' <span class="lmp-hubtag">hub</span>' : '';
      h += '<tr' + (i === fk ? ' class="lmp-focusrow"' : '') + '><th scope="row"><button type="button" class="lmp-linkbtn" data-focus="' + esc(b.id) + '">' + esc(b.name) + '</button>' + tag + '</th><td>' + mw(an.base.load[i]) + '</td><td><strong>' + money(an.lmp[i]) + '</strong></td><td class="' + cls + '">' + smoney(an.basis[i]) + '</td></tr>';
    });
    if (an.hub.mode === 'avg') h += '<tr class="lmp-hubrow"><th scope="row">Hub price</th><td></td><td><strong>' + money(an.hubPrice) + '</strong></td><td>$0</td></tr>';
    $('lmp-bus-table').innerHTML = h + '</tbody>';
    h = '<caption class="sr">Line flows, limits and shadow prices</caption><thead><tr><th scope="col">Line</th><th scope="col">Flow / limit<br><span class="lmp-unit">MW</span></th><th scope="col">' + gl('shadow-price', 'Shadow price') + '<br><span class="lmp-unit">$/MWh</span></th></tr></thead><tbody>';
    an.lines.forEach(function (L) {
      var dir = L.flow >= 0 ? L.fromName + ' \u2192 ' + L.toName : L.toName + ' \u2192 ' + L.fromName;
      var st = L.binding ? '<span class="lmp-full">FULL</span>' : L.atLimit ? '<span class="lmp-atlim">at limit</span>' : '';
      h += '<tr' + (L.binding ? ' class="lmp-bindrow"' : '') + '><th scope="row">' + esc(dir) + ' ' + st + '</th><td>' + mw(Math.abs(L.flow)) + ' / ' + mw(L.limit) + '</td><td>' + money(L.shadow) + '</td></tr>';
    });
    if (!an.lines.length) h += '<tr><td colspan="3">No lines: every bus is its own island.</td></tr>';
    $('lmp-line-table').innerHTML = h + '</tbody>';
    var ren = an.gens.filter(function (g) { return g.renewable; });
    if (!ren.length) $('lmp-curt').innerHTML = '<p class="hint">No solar or wind in this grid.</p>';
    else {
      h = '<ul class="lmp-curtlist">';
      ren.forEach(function (g) {
        h += '<li><strong>' + esc(g.gen.name) + '</strong>: ' + mw(g.p) + ' of ' + mw(g.avail) + ' MW available dispatched' + (g.curtailed > 0.05 ? ', <span class="lmp-curtnum">' + mw(g.curtailed) + ' MW curtailed</span>' : ', none curtailed') + '</li>';
      });
      $('lmp-curt').innerHTML = h + '</ul>';
    }
    var rows = [
      ['Total cost (objective)', dollars(an.totalCost), 'Sum of offer \u00d7 MW, plus $5,000 \u00d7 any shed MW'],
      ['Load payments', dollars(an.loadPayments), 'Each bus\u2019s served load \u00d7 its LMP'],
      ['Generator revenue', dollars(an.genRevenue), 'Each plant\u2019s MW \u00d7 its bus LMP'],
      ['Congestion rent', dollars(an.congestionRent), 'Load payments \u2212 generator revenue = \u03a3 shadow price \u00d7 line limit'],
      ['Curtailed renewables', mw(an.curtailedMW) + ' MW', 'Available minus dispatched solar and wind'],
      ['Load shed', mw(an.shedMW) + ' MW', 'Load the grid could not serve']];
    $('lmp-totals').innerHTML = rows.map(function (r) { return '<dt title="' + esc(r[2]) + '">' + esc(r[0]) + '</dt><dd>' + r[1] + '</dd>'; }).join('');
  }

  /* ---------------- diagram ---------------- */
  var BELOW = [31, 95, 168], ABOVE = [184, 71, 10], SCALE = 100;
  function busColor(b) {
    var t = Math.min(1, Math.abs(b) / SCALE), c = b < 0 ? BELOW : ABOVE;
    var mix = function (i) { return Math.round(255 + (c[i] - 255) * t); };
    return { fill: 'rgb(' + mix(0) + ',' + mix(1) + ',' + mix(2) + ')', dark: t > 0.45 };
  }
  function dims() {
    var w = $('lmp-svgbox').clientWidth || 800, compact = w < 560;
    return compact
      ? { W: 560, H: 800, x0: 70, xs: 420, y0: 190, ys: 440, R: 42, fs: 19, fb: 24, iw: 96, ih: 46, gap: 8, lf: 18, compact: true }
      : { W: 940, H: 620, x0: 80, xs: 780, y0: 150, ys: 320, R: 34, fs: 13, fb: 17, iw: 76, ih: 42, gap: 10, lf: 13, compact: false };
  }
  // phone widths use an optional portrait layout b.m = [nx, ny, gside, lside]
  function lay(b, d) { return d.compact && b.m ? { nx: b.m[0], ny: b.m[1], g: b.m[2], l: b.m[3] } : { nx: b.nx, ny: b.ny, g: b.gside, l: b.lside }; }
  function pos(b, d) { var q = lay(b, d); return { x: d.x0 + q.nx * d.xs, y: d.y0 + q.ny * d.ys }; }

  function icon(type, cx, cy, s) {
    var g = '';
    if (type === 'solar') {
      g += '<circle cx="' + cx + '" cy="' + cy + '" r="' + 5 * s + '" fill="#f2b33d" stroke="#8a5a00" stroke-width="1"/>';
      for (var a = 0; a < 8; a++) { var an = a * Math.PI / 4, x1 = cx + Math.cos(an) * 7.5 * s, y1 = cy + Math.sin(an) * 7.5 * s, x2 = cx + Math.cos(an) * 10.5 * s, y2 = cy + Math.sin(an) * 10.5 * s; g += '<line x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '" stroke="#c98a10" stroke-width="' + 1.6 * s + '" stroke-linecap="round"/>'; }
    } else if (type === 'wind') {
      g += '<line x1="' + cx + '" y1="' + cy + '" x2="' + cx + '" y2="' + (cy + 11 * s) + '" stroke="#3c4554" stroke-width="' + 1.6 * s + '"/>';
      for (var b = 0; b < 3; b++) { var ang = -Math.PI / 2 + b * 2 * Math.PI / 3; g += '<line x1="' + cx + '" y1="' + cy + '" x2="' + (cx + Math.cos(ang) * 10 * s) + '" y2="' + (cy + Math.sin(ang) * 10 * s) + '" stroke="#3c4554" stroke-width="' + 2.2 * s + '" stroke-linecap="round"/>'; }
      g += '<circle cx="' + cx + '" cy="' + cy + '" r="' + 1.8 * s + '" fill="#3c4554"/>';
    } else if (type === 'gas') {
      g += '<path transform="translate(' + cx + ',' + cy + ') scale(' + s + ')" d="M0,-10 C5,-4 8,1 6,5 C4.5,9 -4.5,9 -6,5 C-7.5,1 -3,-3 -1,-6 C-1,-2 1,0 2,-1 C2,-4 1,-7 0,-10Z" fill="#e07b39" stroke="#8a3507" stroke-width="0.8"/>';
    } else {
      g += '<path transform="translate(' + cx + ',' + cy + ') scale(' + s + ')" d="M-8,10 C-5,4 -5,-4 -7,-10 L7,-10 C5,-4 5,4 8,10 Z" fill="#9aa3ad" stroke="#3c4554" stroke-width="0.8"/>';
    }
    return g;
  }

  function renderDiagram() {
    var svg = $('lmp-svg'), d = dims(), an = S.an, net = S.net;
    svg.setAttribute('viewBox', '0 0 ' + d.W + ' ' + d.H);
    var out = '<title id="lmp-svg-title">One-line diagram of the teaching grid</title><desc id="lmp-svg-desc">' + esc(svgDesc()) + '</desc>';
    out += '<defs><pattern id="lmp-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" fill="#fff"/><line x1="0" y1="0" x2="0" y2="6" stroke="#c98a10" stroke-width="3"/></pattern></defs>';
    if (!an || an.status !== 'optimal') { svg.innerHTML = out + '<text x="20" y="40">Model not solved.</text>'; return; }
    var P = {}; net.buses.forEach(function (b) { P[b.id] = pos(b, d); });
    var maxLim = 1; an.lines.forEach(function (L) { maxLim = Math.max(maxLim, L.limit, Math.abs(L.flow)); });
    // lines
    var lineLayer = '', labelLayer = '';
    var pairCount = {};
    an.lines.forEach(function (L) {
      var a = P[L.line.from], b = P[L.line.to];
      var key = [L.line.from, L.line.to].sort().join('|'); var nth = pairCount[key] = (pairCount[key] || 0) + 1;
      var off = (nth - 1) * (d.compact ? 22 : 14) * (nth % 2 ? 1 : -1);
      var dx = b.x - a.x, dy = b.y - a.y, len = Math.sqrt(dx * dx + dy * dy) || 1, nx = -dy / len, ny = dx / len;
      var ax = a.x + nx * off, ay = a.y + ny * off, bx = b.x + nx * off, by = b.y + ny * off;
      var f = Math.abs(L.flow), w = 3 + 13 * Math.min(1, f / maxLim) * (d.compact ? 1.3 : 1);
      var col = L.binding ? '#c62828' : L.atLimit ? '#6b4f00' : '#8f99a6';
      var src = L.flow >= 0 ? [ax, ay, bx, by] : [bx, by, ax, ay];
      lineLayer += '<g class="lmp-line' + (L.binding ? ' is-binding' : '') + '"><line x1="' + ax + '" y1="' + ay + '" x2="' + bx + '" y2="' + by + '" stroke="' + col + '" stroke-width="' + w.toFixed(1) + '" stroke-linecap="round"/>';
      if (f > 0.5) {
        var ratio = L.limit > 0 ? Math.min(1, f / L.limit) : 1, dur = (2.6 - 1.9 * ratio).toFixed(2);
        lineLayer += '<path class="lmp-flowdash" d="M' + src[0] + ',' + src[1] + ' L' + src[2] + ',' + src[3] + '" stroke-width="' + Math.max(2, w * 0.38).toFixed(1) + '" style="animation-duration:' + dur + 's"/>';
        // static chevron at 30% along the flow, for direction without motion
        var cx = src[0] + (src[2] - src[0]) * 0.3, cy = src[1] + (src[3] - src[1]) * 0.3, ang = Math.atan2(src[3] - src[1], src[2] - src[0]) * 180 / Math.PI, s = d.compact ? 1.5 : 1.1;
        lineLayer += '<path d="M-7,-7 L5,0 L-7,7" transform="translate(' + cx.toFixed(1) + ',' + cy.toFixed(1) + ') rotate(' + ang.toFixed(1) + ') scale(' + s + ')" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>';
      }
      lineLayer += '</g>';
      // label
      var t1 = d.compact ? mw(f) + '/' + mw(L.limit) + ' MW' : 'limit ' + mw(L.limit) + ' MW, flow ' + mw(f) + ' MW';
      var t2 = L.binding ? (d.compact ? 'FULL \u00b7 ' : 'FULL \u00b7 shadow ') + money(L.shadow) + '/MWh' : L.atLimit ? (d.compact ? 'at limit \u00b7 $0' : 'at limit \u00b7 shadow $0') : '';
      var lw = Math.max(t1.length, t2.length) * d.lf * 0.56 + 14, lh = t2 ? d.lf * 2.5 : d.lf * 1.55;
      // put the label beside the line (above it, or left of near-vertical lines) so the line stays visible
      var ux = nx, uy = ny;
      if (Math.abs(uy) >= Math.abs(ux)) { if (uy > 0) { ux = -ux; uy = -uy; } } else if (ux > 0) { ux = -ux; uy = -uy; }
      var dist = Math.abs(ux) * lw / 2 + Math.abs(uy) * lh / 2 + w / 2 + 4;
      var mx = (ax + bx) / 2 + ux * dist, my = (ay + by) / 2 + uy * dist;
      labelLayer += '<g class="lmp-linelabel' + (L.binding ? ' is-binding' : '') + '"><rect x="' + (mx - lw / 2).toFixed(1) + '" y="' + (my - lh / 2).toFixed(1) + '" width="' + lw.toFixed(1) + '" height="' + lh.toFixed(1) + '" rx="6"/>' +
        '<text x="' + mx.toFixed(1) + '" y="' + (my + (t2 ? -d.lf * 0.25 : d.lf * 0.35)).toFixed(1) + '" text-anchor="middle" font-size="' + d.lf + '">' + esc(t1) + '</text>' +
        (t2 ? '<text x="' + mx.toFixed(1) + '" y="' + (my + d.lf * 0.95).toFixed(1) + '" text-anchor="middle" font-size="' + d.lf + '" font-weight="700">' + esc(t2) + '</text>' : '') + '</g>';
    });
    // gens and loads
    var gl = '';
    var gensBy = {}; an.gens.forEach(function (g) { (gensBy[g.gen.bus] = gensBy[g.gen.bus] || []).push(g); });
    net.buses.forEach(function (b, i) {
      var p = P[b.id], list = gensBy[b.id] || [];
      var dirY = lay(b, d).g === 'down' ? 1 : -1, n = list.length, totalW = n * d.iw + (n - 1) * d.gap;
      var blockH = d.ih + 8 + 8 + (d.compact ? 0 : d.lf + 2);
      var top = dirY < 0 ? p.y - d.R - 22 - blockH : p.y + d.R + 22;
      list.forEach(function (g, j) {
        var x = p.x - totalW / 2 + j * (d.iw + d.gap), cxm = x + d.iw / 2;
        var ty = dirY < 0 ? top + blockH : top;
        gl += '<line x1="' + p.x + '" y1="' + (p.y + dirY * d.R) + '" x2="' + cxm + '" y2="' + ty + '" stroke="#5b6472" stroke-width="1.5"/>';
        gl += '<g class="lmp-gen"><title>' + esc(g.gen.name + ': ' + mw(g.p) + ' MW dispatched of ' + mw(g.avail) + ' MW available (' + mw(g.cap) + ' MW capacity), offer ' + money(g.gen.offer) + '/MWh' + (g.curtailed > 0.05 ? ', ' + mw(g.curtailed) + ' MW curtailed' : '')) + '</title>';
        gl += '<rect x="' + x + '" y="' + top + '" width="' + d.iw + '" height="' + d.ih + '" rx="8" fill="#fff" stroke="' + (g.marginal ? '#121722' : '#cdd2d9') + '" stroke-width="' + (g.marginal ? 2 : 1) + '"/>';
        var s = d.compact ? 1.35 : 1.05;
        gl += icon(g.gen.type, x + 15 * s, top + d.ih / 2, s);
        gl += '<text x="' + (x + d.iw - 6) + '" y="' + (top + d.ih / 2 + d.fs * 0.35) + '" text-anchor="end" font-size="' + d.fs + '" font-weight="700">' + esc(money(g.gen.offer)) + '</text>';
        // bar: dispatched | curtailed (hatched) | unavailable
        var by = top + d.ih + 6, bw = d.iw, cap = Math.max(1e-9, g.cap);
        var wd = bw * Math.min(1, g.p / cap), wc = bw * Math.min(1, g.curtailed / cap);
        gl += '<rect x="' + x + '" y="' + by + '" width="' + bw + '" height="9" rx="2" fill="#f0efe9" stroke="#cdd2d9"/>';
        if (wd > 0) gl += '<rect x="' + x + '" y="' + by + '" width="' + wd.toFixed(1) + '" height="9" rx="2" fill="' + (isRen(g.gen.type) ? '#f2b33d' : '#3c4554') + '"/>';
        if (wc > 0) gl += '<rect x="' + (x + wd).toFixed(1) + '" y="' + by + '" width="' + wc.toFixed(1) + '" height="9" fill="url(#lmp-hatch)" stroke="#c98a10" stroke-width="1"/>';
        if (!d.compact) gl += '<text x="' + cxm + '" y="' + (by + 9 + d.lf + 1) + '" text-anchor="middle" font-size="' + (d.lf - 1) + '" style="fill:#3c4554">' + mw(g.p) + '/' + mw(g.avail) + ' MW</text>';
        gl += '</g>';
      });
      var L = an.base.load[i];
      if (L > 0.05) {
        var ls = lay(b, d).l || 'down', v = { down: [0, 1], up: [0, -1], left: [-1, 0], right: [1, 0] }[ls] || [0, 1];
        var sx = p.x + v[0] * d.R, sy = p.y + v[1] * d.R, ex = p.x + v[0] * (d.R + 38), ey = p.y + v[1] * (d.R + 38);
        gl += '<g class="lmp-load"><line x1="' + sx + '" y1="' + sy + '" x2="' + ex + '" y2="' + ey + '" stroke="#121722" stroke-width="2.5"/>';
        var hx = ex + v[0] * 10, hy = ey + v[1] * 10, px = -v[1] * 8, py = v[0] * 8;
        gl += '<polygon points="' + hx + ',' + hy + ' ' + (ex + px) + ',' + (ey + py) + ' ' + (ex - px) + ',' + (ey - py) + '" fill="#121722"/>';
        var tx = hx + v[0] * 6 + (v[0] === 0 ? 0 : 0), ty = hy + v[1] * (d.lf + 2) + (v[1] === 0 ? d.lf * 0.35 : 0) + (v[1] < 0 ? 0 : 0);
        var anchor = v[0] < 0 ? 'end' : v[0] > 0 ? 'start' : 'middle';
        if (v[1] < 0) ty = hy - 6;
        gl += '<text x="' + tx + '" y="' + ty + '" text-anchor="' + anchor + '" font-size="' + d.lf + '">' + (d.compact ? '' : 'Load ') + mw(L) + ' MW</text></g>';
      }
    });
    // buses
    var bl = '', hubK = an.hub.mode === 'bus' ? busIdx(an.hub.bus) : -1, fk = pickFocus(an);
    net.buses.forEach(function (b, i) {
      var p = P[b.id], c = busColor(an.basis[i]), isHub = i === hubK || (an.hub.mode === 'avg' && an.hub.buses.indexOf(b.id) >= 0);
      var txt = c.dark ? '#fff' : '#121722';
      bl += '<g class="lmp-bus' + (i === fk ? ' is-focus' : '') + '" data-bus="' + esc(b.id) + '" tabindex="0" role="button" aria-label="' + esc(b.name + ': LMP ' + money(an.lmp[i]) + ' per MWh, basis ' + smoney(an.basis[i]) + '. Explain this bus.') + '">';
      if (i === fk) bl += '<circle cx="' + p.x + '" cy="' + p.y + '" r="' + (d.R + 9) + '" fill="none" stroke="#f2b33d" stroke-width="6"/>';
      if (isHub) bl += '<circle cx="' + p.x + '" cy="' + p.y + '" r="' + (d.R + 5) + '" fill="none" stroke="#121722" stroke-width="2" stroke-dasharray="5 4"/>';
      bl += '<circle cx="' + p.x + '" cy="' + p.y + '" r="' + d.R + '" fill="' + c.fill + '" stroke="#121722" stroke-width="2"/>';
      var nm = b.name.length > 9 ? b.name.slice(0, 8) + '\u2026' : b.name;
      bl += '<text x="' + p.x + '" y="' + (p.y - d.fs * 0.35) + '" text-anchor="middle" font-size="' + d.fs + '" style="fill:' + txt + '">' + esc(nm) + '</text>';
      bl += '<text x="' + p.x + '" y="' + (p.y + d.fb * 0.95) + '" text-anchor="middle" font-size="' + d.fb + '" font-weight="800" style="fill:' + txt + '">' + esc(money(an.lmp[i])) + '</text>';
      if (isHub) { var tw = d.fs * 2.8, th = d.fs + 6, ty0 = p.y + d.R - th / 2 + 2; bl += '<g><rect x="' + (p.x - tw / 2) + '" y="' + ty0 + '" width="' + tw + '" height="' + th + '" rx="' + (th / 2) + '" fill="#121722" stroke="#fff" stroke-width="1.5"/><text x="' + p.x + '" y="' + (ty0 + th / 2 + d.fs * 0.32) + '" text-anchor="middle" font-size="' + (d.fs * 0.85) + '" font-weight="700" style="fill:#fff">HUB</text></g>'; }
      bl += '<title>' + esc(b.name + ': LMP ' + money(an.lmp[i]) + '/MWh, basis vs hub ' + smoney(an.basis[i]) + '/MWh') + '</title></g>';
    });
    svg.innerHTML = out + lineLayer + gl + labelLayer + bl;
    renderLegend();
  }

  function svgDesc() {
    var an = S.an; if (!an || an.status !== 'optimal') return '';
    var parts = S.net.buses.map(function (b, i) { return b.name + ' LMP ' + money(an.lmp[i]) + ' per MWh'; });
    an.lines.forEach(function (L) { parts.push(lineName(L) + ' line flow ' + mw(Math.abs(L.flow)) + ' of ' + mw(L.limit) + ' MW' + (L.binding ? ', full' : '')); });
    return parts.join('. ');
  }

  function renderLegend() {
    $('lmp-legend').innerHTML =
      '<div class="lmp-lg-item"><span class="lmp-lg-scale" aria-hidden="true"><span class="lmp-lg-grad"></span><span class="lmp-lg-ticks"><span>' + MINUS + '$' + SCALE + '</span><span>hub</span><span>+$' + SCALE + '</span></span></span><span class="lmp-lg-cap">Bus color = LMP minus hub price, $/MWh (blue = below hub, orange = above)</span></div>' +
      '<div class="lmp-lg-item"><span class="lmp-lg-line" aria-hidden="true"></span>Line: thicker = more MW; dashes move with the flow</div>' +
      '<div class="lmp-lg-item"><span class="lmp-lg-line is-binding" aria-hidden="true"></span>Full (binding) line</div>' +
      '<div class="lmp-lg-item"><span class="lmp-lg-bar" aria-hidden="true"><i class="d"></i><i class="c"></i><i class="u"></i></span>Plant bar: dispatched | curtailed (hatched) | not available</div>' +
      '<div class="lmp-lg-item"><span class="lmp-lg-marg" aria-hidden="true"></span>Dark outline = ' + gl('marginal-plant', 'marginal plant') + ' (partly loaded, sets a price)</div>' +
      '<div class="lmp-lg-item"><span aria-hidden="true">&#8595;</span>Black arrow = ' + gl('load', 'load') + ' (demand, MW)</div>';
  }

  /* ---------------- LP box ---------------- */
  function renderLP() {
    var an = S.an, el = $('lmp-lp');
    if (!an || an.status !== 'optimal') { el.innerHTML = '<p>Model not solved.</p>'; return; }
    var net = S.net, pt = an.pt, h = '';
    var vname = function (g) { return 'p[' + g.gen.name + ']'; };
    h += '<h3>1. Decision variables <span class="lmp-sub">(the primal: what the operator chooses)</span></h3><div class="tablewrap"><table class="lmp-table lmp-lptable"><thead><tr><th scope="col">Variable</th><th scope="col">Meaning</th><th scope="col">Bounds (MW)</th><th scope="col">Optimal value (MW)</th></tr></thead><tbody>';
    an.gens.forEach(function (g) {
      h += '<tr><td><code>' + esc(vname(g)) + '</code></td><td>' + esc(TYPE_LABEL[g.gen.type] || g.gen.type) + ' output' + (g.renewable ? '; curtailment = available \u2212 this' : '') + '</td><td>0 \u2264 p \u2264 ' + mw(g.avail) + (g.renewable ? ' (available)' : ' (capacity)') + '</td><td>' + mw(g.p) + (g.curtailed > 0.05 ? ' <span class="lmp-curtnum">(' + mw(g.curtailed) + ' curtailed)</span>' : '') + '</td></tr>';
    });
    net.buses.forEach(function (b, i) {
      h += '<tr><td><code>s[' + esc(b.name) + ']</code></td><td>Load shed at ' + esc(b.name) + '</td><td>0 \u2264 s \u2264 ' + mw(an.base.load[i]) + '</td><td>' + mw(an.base.shed[i]) + '</td></tr>';
    });
    h += '</tbody></table></div>';
    var obj = an.gens.map(function (g) { var o = +g.gen.offer || 0; return (o < 0 ? MINUS + ' ' : '+ ') + num(Math.abs(o)) + '\u00b7' + vname(g); }).join(' ');
    obj = obj.replace(/^\+ /, '');
    h += '<h3>2. Objective</h3><p class="lmp-math">minimize&nbsp; ' + esc(obj) + ' + 5,000\u00b7(' + net.buses.map(function (b) { return 's[' + esc(b.name) + ']'; }).join(' + ') + ')</p><p>= <strong>' + dollars(an.totalCost) + '</strong> for this hour at the optimum. (Offers in $/MWh, outputs in MW held for 1 hour.)</p>';
    h += '<h3>3. Constraints</h3><ol class="lmp-cons">';
    pt.islands.forEach(function (isl) {
      var ids = []; net.buses.forEach(function (b, i) { if (pt.island[i] === isl) ids.push(i); });
      var gv = an.gens.filter(function (g) { return pt.island[pt.busIndex[g.gen.bus]] === isl; });
      var tot = 0; ids.forEach(function (i) { tot += an.base.load[i]; });
      h += '<li><strong>Power balance' + (pt.islands.length > 1 ? ' (island of ' + esc(ids.map(function (i) { return net.buses[i].name; }).join(', ')) + ')' : '') + ':</strong> <span class="lmp-math">' + esc(gv.map(vname).concat(ids.map(function (i) { return 's[' + net.buses[i].name + ']'; })).join(' + ') || '0') + ' = ' + mw(tot) + ' MW</span> (total load).</li>';
    });
    an.lines.forEach(function (L) {
      var terms = [];
      net.buses.forEach(function (b, k) { var v = pt.ptdf[L.index][k]; if (Math.abs(v) > 1e-9) terms.push((v < 0 ? MINUS : '+') + Math.abs(v).toFixed(2) + '\u00b7inj[' + b.name + ']'); });
      var expr = terms.join(' ').replace(/^\+/, '') || '0';
      h += '<li><strong>Line ' + esc(L.fromName) + '\u2192' + esc(L.toName) + ':</strong> <span class="lmp-math">' + MINUS + mw(L.limit) + ' \u2264 ' + esc(expr) + ' \u2264 ' + mw(L.limit) + '</span>. Now <strong>' + mw(L.flow) + ' MW</strong>' + (L.binding ? ' <span class="lmp-full">BINDING</span>, shadow price <strong>' + money(L.shadow) + '/MWh</strong>' : L.atLimit ? ' (at limit, shadow price $0)' : ', slack ' + mw(L.limit - Math.abs(L.flow)) + ' MW, shadow price $0') + '.</li>';
    });
    h += '<li><strong>Bounds</strong> on every variable, as in the table above.</li></ol>';
    h += '<p class="hint">inj[bus] = generation + shed \u2212 load at that bus. The numbers in front of inj[...] are <strong>PTDFs</strong> (power transfer distribution factors): the share of 1 MW injected at that bus, and taken out at the reference bus <strong>' + esc(pt.islands.map(function (isl) { return net.buses[pt.slackOf[isl]].name; }).join(', ')) + '</strong>, that flows on the line. They come from the line reactances (DC power flow), which is why power cannot be steered onto one path.</p>';
    // DMD link
    var refName = function (k) { return net.buses[pt.slackOf[pt.island[k]]].name; };
    h += '<h3>4. From DMD to this page: primal = dispatch, dual = prices</h3><ul class="lmp-dmd">' +
      '<li><strong>Primal solution</strong> = the dispatch: how many MW each plant runs. Available \u2212 dispatched = <strong>curtailment</strong>.</li>' +
      '<li><strong>Dual solution</strong> = the prices. In the textbook nodal form (one balance row per bus), the <strong>LMP at bus i is the shadow price of bus i\u2019s balance constraint</strong>: the change in optimal cost when that bus needs 1 more MW. This page measures it exactly that way, by re-solving the LP with +1 MW of load at each bus.</li>' +
      '<li><strong>Line shadow price \u03bc</strong> = cost saved per +1 MW of line limit (re-solved the same way). <strong>Complementary slackness:</strong> a line with spare room has \u03bc = $0; only full lines carry a price.</li>' +
      '<li>The two duals are linked: <span class="lmp-math">LMP[i] = LMP[reference] \u2212 \u03a3 over lines of \u03bc \u00d7 PTDF[line, i] (signed by flow direction)</span>. Energy part + congestion part.' + (an.hub.mode === 'bus' ? ' The reference bus here is the hub, so each bus\u2019s congestion part <em>is</em> its basis.' : '') + ' Check:</li></ul>';
    h += '<div class="tablewrap"><table class="lmp-table"><thead><tr><th scope="col">Bus</th><th scope="col">LMP from +1 MW re-solve</th><th scope="col">Reference LMP</th><th scope="col">Congestion part (\u2212\u03a3 \u03bc\u00b7PTDF)</th><th scope="col">Sum</th></tr></thead><tbody>';
    net.buses.forEach(function (b, k) {
      var dd = an.decomp[k], ok = Math.abs(dd.implied - an.lmp[k]) < 0.01;
      h += '<tr><th scope="row">' + esc(b.name) + '</th><td>' + money(an.lmp[k]) + '</td><td>' + money(dd.ref) + ' <span class="lmp-unit">(' + esc(refName(k)) + ')</span></td><td>' + smoney(dd.congestion) + '</td><td>' + money(dd.implied) + (ok ? ' \u2713' : ' <span class="lmp-unit">(differs: the 1 MW step crosses a plant limit)</span>') + '</td></tr>';
    });
    h += '</tbody></table></div>';
    var sumMuF = 0; an.lines.forEach(function (L) { if (L.shadow > 0) sumMuF += L.shadow * L.limit; });
    h += '<p><strong>Congestion rent</strong> = load payments \u2212 generator revenue = ' + dollars(an.loadPayments) + ' \u2212 ' + dollars(an.genRevenue) + ' = <strong>' + dollars(an.congestionRent) + '</strong>; \u03a3 \u03bc \u00d7 limit over full lines = ' + dollars(sumMuF) + '. In ERCOT this money funds congestion revenue rights (CRRs), the hedge for basis.</p>';
    h += '<p class="hint">Solver: dense two-phase simplex with Bland\u2019s rule; base case solved in ' + an.base.iterations + ' pivots, then re-solved once per bus and once per line. <span class="tag tag-calc">Calculated</span></p>';
    el.innerHTML = h;
  }

  /* ---------------- scenario buttons ---------------- */
  function scenBtn(k) { return '<button type="button" class="btn lmp-scenbtn" data-scenario="' + k + '" aria-pressed="' + (S.scen === k) + '">' + esc(SCENARIOS[k].label) + '</button>'; }
  // RS-10d: real-data range comes from the modeller (meta.range_sw_basis_home_hub, D5); never typed here
  function realRange() {
    var c = [window.BASIS_DATA && window.BASIS_DATA.summary && window.BASIS_DATA.summary.meta, window.MAP_DATA && window.MAP_DATA.meta];
    for (var i = 0; i < c.length; i++) { var R = c[i] && c[i].range_sw_basis_home_hub; if (R && isFinite(R.min) && isFinite(R.max)) return R; }
    return null;
  }
  function realNoteHTML() {
    var R = realRange(), t = '<strong>Deliberately extreme for teaching.</strong> ';
    if (R) t += 'In our ERCOT data, solar-weighted basis vs each node\u2019s own hub ranged from ' + smoney(R.min) + ' to ' + smoney(R.max) + ' $/MWh over 12 months. ';
    else t += 'This is a fictional snapshot, not a measure of typical ERCOT basis. ';
    return t + '<span class="lmp-reallinks"><a href="insights.html">See a real West Texas example &rarr;</a> <a href="map.html#node=GRYH_SLR_RN&amp;hub=HB_WEST">Check a real node &rarr;</a></span>';
  }
  function renderScenarioButtons() {
    $('lmp-scenarios').innerHTML = MAIN_SCEN.map(scenBtn).join('');
    $('lmp-adv-btns').innerHTML = ADV_SCEN.map(scenBtn).join('');
    if (ADV_SCEN.indexOf(S.scen) >= 0) $('lmp-adv').open = true;
    var sc = SCENARIOS[S.scen];
    $('lmp-takeaway').innerHTML = sc.take ? '<span class="lmp-take-k">Takeaway</span> ' + esc(sc.take) + (S.edited ? ' <em class="lmp-take-ed">(You edited this scenario, so this may no longer apply.)</em>' : '') : '';
    $('lmp-takeaway').hidden = !sc.take;
    $('lmp-scen-desc').innerHTML = (sc.extra ? '<strong>' + esc(sc.label) + ':</strong> ' : '') + esc(sc.desc);
    var real = $('lmp-real');
    if (S.scen === 'westNoon' && !S.edited) { real.innerHTML = realNoteHTML(); real.hidden = false; } else { real.hidden = true; real.innerHTML = ''; }
  }

  /* ---------------- controls ---------------- */
  function slider(kind, id, field, val, min, max, step, label, unit) {
    var iid = 'c-' + kind + '-' + id + '-' + field;
    return '<div class="lmp-ctl"><label for="' + iid + '">' + esc(label) + ' <output id="' + iid + '-o">' + esc(fmtVal(field, val)) + '</output>' + (unit ? ' <span class="lmp-unit">' + unit + '</span>' : '') + '</label>' +
      '<input type="range" id="' + iid + '" min="' + min + '" max="' + max + '" step="' + step + '" value="' + val + '" data-kind="' + kind + '" data-id="' + esc(id) + '" data-field="' + field + '"></div>';
  }
  function fmtVal(field, v) { return field === 'offer' ? money(v) : field === 'x' ? (+v).toFixed(2) : mw(v); }
  function busOptions(sel) { return S.net.buses.map(function (b) { return '<option value="' + esc(b.id) + '"' + (b.id === sel ? ' selected' : '') + '>' + esc(b.name) + '</option>'; }).join(''); }

  function renderControls() {
    var net = S.net, h = '';
    // hub
    var hub = S.hub || { mode: 'bus', bus: net.buses[0].id };
    h += '<fieldset class="lmp-fs"><legend>Hub (the price basis is measured against)</legend><div class="lmp-hubctl">' +
      '<label class="lmp-radio"><input type="radio" name="lmp-hubmode" value="bus" data-kind="hub" data-field="mode"' + (hub.mode !== 'avg' ? ' checked' : '') + '> One bus:</label> <select data-kind="hub" data-field="bus" aria-label="Hub bus"' + (hub.mode === 'avg' ? ' disabled' : '') + '>' + busOptions(hub.mode === 'bus' ? hub.bus : null) + '</select>' +
      '<label class="lmp-radio"><input type="radio" name="lmp-hubmode" value="avg" data-kind="hub" data-field="mode"' + (hub.mode === 'avg' ? ' checked' : '') + '> Load-weighted average of:</label> <span class="lmp-checks">' +
      net.buses.map(function (b) { var on = hub.mode === 'avg' ? hub.buses.indexOf(b.id) >= 0 : true; return '<label><input type="checkbox" data-kind="hubbus" data-id="' + esc(b.id) + '"' + (on ? ' checked' : '') + (hub.mode !== 'avg' ? ' disabled' : '') + '> ' + esc(b.name) + '</label>'; }).join(' ') +
      '</span></div><p class="hint">Real ERCOT hub prices (e.g. HB_WEST) are averages over a set of hub buses, so a hub is never just one plant&rsquo;s price.</p></fieldset>';
    // buses
    h += '<fieldset class="lmp-fs"><legend>Buses and loads</legend><div class="lmp-rows">';
    net.buses.forEach(function (b) {
      h += '<div class="lmp-row"><div class="lmp-ctl lmp-name"><label for="c-bus-' + esc(b.id) + '-name">Name</label><input type="text" id="c-bus-' + esc(b.id) + '-name" maxlength="14" value="' + esc(b.name) + '" data-kind="bus" data-id="' + esc(b.id) + '" data-field="name"></div>' +
        slider('bus', b.id, 'load', b.load, 0, 2000, 10, 'Load', 'MW') +
        '<button type="button" class="btn small ghost lmp-rm" data-act="rm-bus" data-id="' + esc(b.id) + '"' + (net.buses.length <= 1 ? ' disabled' : '') + ' aria-label="Remove bus ' + esc(b.name) + '">Remove</button></div>';
    });
    h += '</div><button type="button" class="btn small" data-act="add-bus"' + (net.buses.length >= 6 ? ' disabled' : '') + '>+ Add bus</button>' + (net.buses.length >= 6 ? ' <span class="hint">6 buses max.</span>' : '') + '</fieldset>';
    // lines
    h += '<fieldset class="lmp-fs"><legend>Lines</legend><div class="lmp-rows">';
    net.lines.forEach(function (l) {
      h += '<div class="lmp-row"><div class="lmp-ctl lmp-ends"><span class="lmp-lbl">Connects</span><select data-kind="line" data-id="' + esc(l.id) + '" data-field="from" aria-label="Line from">' + busOptions(l.from) + '</select> \u2013 <select data-kind="line" data-id="' + esc(l.id) + '" data-field="to" aria-label="Line to">' + busOptions(l.to) + '</select></div>' +
        slider('line', l.id, 'limit', l.limit, 0, 1500, 10, 'Limit', 'MW') +
        '<div class="lmp-ctl lmp-x"><label for="c-line-' + esc(l.id) + '-x">Reactance <span class="lmp-unit">p.u.</span></label><input type="number" id="c-line-' + esc(l.id) + '-x" min="0.01" max="2" step="0.01" value="' + l.x + '" data-kind="line" data-id="' + esc(l.id) + '" data-field="x"></div>' +
        '<button type="button" class="btn small ghost lmp-rm" data-act="rm-line" data-id="' + esc(l.id) + '" aria-label="Remove line">Remove</button></div>';
    });
    h += '</div><button type="button" class="btn small" data-act="add-line"' + (net.buses.length < 2 ? ' disabled' : '') + '>+ Add line</button> <span class="hint">Lower reactance = the line attracts more of the flow.</span></fieldset>';
    // gens
    h += '<fieldset class="lmp-fs"><legend>Generators</legend><div class="lmp-rows">';
    net.gens.forEach(function (g) {
      var ren = isRen(g.type);
      h += '<div class="lmp-row lmp-genrow"><div class="lmp-ctl lmp-name"><label for="c-gen-' + esc(g.id) + '-name">Name</label><input type="text" id="c-gen-' + esc(g.id) + '-name" maxlength="18" value="' + esc(g.name) + '" data-kind="gen" data-id="' + esc(g.id) + '" data-field="name"></div>' +
        '<div class="lmp-ctl"><label>Type <select data-kind="gen" data-id="' + esc(g.id) + '" data-field="type">' + ['solar', 'wind', 'gas', 'baseload'].map(function (t) { return '<option value="' + t + '"' + (t === g.type ? ' selected' : '') + '>' + TYPE_LABEL[t] + '</option>'; }).join('') + '</select></label> <label>at <select data-kind="gen" data-id="' + esc(g.id) + '" data-field="bus">' + busOptions(g.bus) + '</select></label></div>' +
        slider('gen', g.id, 'cap', g.cap, 0, 2000, 10, 'Capacity', 'MW') +
        (ren ? slider('gen', g.id, 'avail', Math.min(g.avail || 0, g.cap), 0, g.cap, 5, 'Available now', 'MW') : '') +
        slider('gen', g.id, 'offer', g.offer, -50, 200, 1, 'Offer', '/MWh') +
        '<button type="button" class="btn small ghost lmp-rm" data-act="rm-gen" data-id="' + esc(g.id) + '" aria-label="Remove generator ' + esc(g.name) + '">Remove</button></div>';
    });
    h += '</div><button type="button" class="btn small" data-act="add-gen">+ Add generator</button></fieldset>';
    $('lmp-controls').innerHTML = h;
  }

  function find(list, id) { for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i]; return null; }

  var SLOTS = [[0.5, 0.0], [0.5, 1.0], [0.06, 0.0], [0.25, 1.0], [0.7, 0.35], [0.2, 0.3], [0.75, 1.0], [0.3, 0.0]];
  function freeSlot() {
    var best = SLOTS[0], bd = -1;
    SLOTS.forEach(function (s) {
      var dmin = Infinity; S.net.buses.forEach(function (b) { var dx = b.nx - s[0], dy = b.ny - s[1]; dmin = Math.min(dmin, Math.sqrt(dx * dx + dy * dy)); });
      if (dmin > bd) { bd = dmin; best = s; }
    });
    return best;
  }

  function onAction(act, id) {
    var net = S.net;
    if (act === 'add-bus' && net.buses.length < 6) {
      var s = freeSlot(), b = { id: nid('b'), name: 'Bus ' + (net.buses.length + 1), load: 100, nx: s[0], ny: s[1], gside: s[1] > 0.5 ? 'down' : 'up', lside: s[0] > 0.5 ? 'left' : 'right' };
      // connect to nearest bus so it is not an island
      var near = null, nd = Infinity; net.buses.forEach(function (o) { var dx = o.nx - b.nx, dy = o.ny - b.ny, dd = dx * dx + dy * dy; if (dd < nd) { nd = dd; near = o; } });
      net.buses.push(b);
      if (near) net.lines.push({ id: nid('l'), from: near.id, to: b.id, x: 0.1, limit: 500 });
    } else if (act === 'rm-bus') {
      if (net.buses.length <= 1) return;
      net.buses = net.buses.filter(function (b) { return b.id !== id; });
      net.lines = net.lines.filter(function (l) { return l.from !== id && l.to !== id; });
      net.gens = net.gens.filter(function (g) { return g.bus !== id; });
      if (S.focus === id) S.focus = null;
      if (S.hub.mode === 'bus' && S.hub.bus === id) S.hub = { mode: 'bus', bus: net.buses[0].id };
      if (S.hub.mode === 'avg') S.hub.buses = S.hub.buses.filter(function (x) { return x !== id; });
    } else if (act === 'add-line') {
      var pair = null;
      for (var i = 0; i < net.buses.length && !pair; i++) for (var j = i + 1; j < net.buses.length && !pair; j++) {
        var a = net.buses[i].id, c = net.buses[j].id;
        if (!net.lines.some(function (l) { return (l.from === a && l.to === c) || (l.from === c && l.to === a); })) pair = [a, c];
      }
      if (!pair) pair = [net.buses[0].id, net.buses[1].id];
      net.lines.push({ id: nid('l'), from: pair[0], to: pair[1], x: 0.1, limit: 500 });
    } else if (act === 'rm-line') {
      net.lines = net.lines.filter(function (l) { return l.id !== id; });
    } else if (act === 'add-gen') {
      var fb = S.focus && find(net.buses, S.focus) ? S.focus : net.buses[0].id;
      net.gens.push({ id: nid('g'), name: 'New gas', type: 'gas', bus: fb, cap: 300, avail: 300, offer: 40 });
    } else if (act === 'rm-gen') {
      net.gens = net.gens.filter(function (g) { return g.id !== id; });
    } else return;
    markEdited(); renderControls(); recompute();
  }

  function onInput(e) {
    var t = e.target, kind = t.getAttribute('data-kind'), field = t.getAttribute('data-field'), id = t.getAttribute('data-id');
    if (!kind) return;
    var net = S.net, structural = false;
    if (kind === 'hub') {
      if (field === 'mode') {
        if (t.value === 'avg') S.hub = { mode: 'avg', buses: net.buses.map(function (b) { return b.id; }) };
        else S.hub = { mode: 'bus', bus: (S.an && S.an.hub && S.an.hub.mode === 'bus') ? S.an.hub.bus : net.buses[0].id };
        structural = true;
      } else if (field === 'bus') { S.hub = { mode: 'bus', bus: t.value }; }
    } else if (kind === 'hubbus') {
      if (S.hub.mode !== 'avg') return;
      var set = S.hub.buses.filter(function (x) { return x !== id; });
      if (t.checked) set.push(id);
      S.hub = { mode: 'avg', buses: set };
    } else {
      var obj = find(kind === 'bus' ? net.buses : kind === 'line' ? net.lines : net.gens, id);
      if (!obj) return;
      var v = t.value;
      if (field === 'name') { obj.name = v.trim() || obj.name; if (e.type === 'change') structural = true; }
      else if (field === 'type') { obj.type = v; if (isRen(v) && (obj.avail === undefined || obj.avail === null)) obj.avail = obj.cap; structural = true; }
      else if (field === 'bus' || field === 'from' || field === 'to') { obj[field] = v; }
      else {
        var x = parseFloat(v); if (!isFinite(x)) return;
        if (field === 'x') x = Math.max(0.01, x);
        obj[field] = x;
        if (kind === 'gen' && field === 'cap' && isRen(obj.type)) {
          var av = $('c-gen-' + id + '-avail');
          if (av) { av.max = x; if ((obj.avail || 0) > x) { obj.avail = x; av.value = x; } var ao = $('c-gen-' + id + '-avail-o'); if (ao) ao.textContent = fmtVal('avail', obj.avail); }
        }
        var o = $(t.id + '-o'); if (o) o.textContent = fmtVal(field, x);
      }
    }
    markEdited();
    if (structural) renderControls();
    recompute();
  }

  function setSun(f) {
    S.net.gens.forEach(function (g) { if (g.type === 'solar') g.avail = Math.round(g.cap * f); });
    markEdited(); renderControls(); recompute();
  }

  /* ---------------- drag + focus on the diagram ---------------- */
  var drag = null;
  function svgPoint(svg, e) {
    var m = svg.getScreenCTM(); if (!m) return null;
    var pt = svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY;
    return pt.matrixTransform(m.inverse());
  }
  function bindDiagram() {
    var svg = $('lmp-svg');
    svg.addEventListener('pointerdown', function (e) {
      var g = e.target.closest && e.target.closest('[data-bus]'); if (!g) return;
      var p = svgPoint(svg, e); if (!p) return;
      drag = { id: g.getAttribute('data-bus'), x: p.x, y: p.y, moved: false, pid: e.pointerId };
      try { svg.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      e.preventDefault();
    });
    svg.addEventListener('pointermove', function (e) {
      if (!drag) return;
      var p = svgPoint(svg, e); if (!p) return;
      if (!drag.moved && Math.abs(p.x - drag.x) + Math.abs(p.y - drag.y) < 6) return;
      drag.moved = true;
      var b = find(S.net.buses, drag.id), d = dims(); if (!b) return;
      var nx2 = Math.max(-0.05, Math.min(1.05, (p.x - d.x0) / d.xs)), ny2 = Math.max(-0.2, Math.min(1.1, (p.y - d.y0) / d.ys));
      if (d.compact && b.m) { b.m[0] = nx2; b.m[1] = ny2; } else { b.nx = nx2; b.ny = ny2; }
      renderDiagram();
    });
    function end() {
      if (!drag) return;
      var id = drag.id, moved = drag.moved; drag = null;
      if (!moved) { S.focus = id; renderDiagram(); renderPanel(); }
    }
    svg.addEventListener('pointerup', end);
    svg.addEventListener('pointercancel', function () { drag = null; });
    svg.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      var g = e.target.closest && e.target.closest('[data-bus]'); if (!g) return;
      e.preventDefault(); S.focus = g.getAttribute('data-bus'); renderDiagram(); renderPanel();
      var again = document.querySelector('#lmp-svg [data-bus="' + S.focus + '"]'); if (again) again.focus();
    });
  }

  /* ---------------- init ---------------- */
  function init() {
    document.addEventListener('click', function (e) {
      var t = e.target.closest ? e.target.closest('[data-scenario],[data-act],[data-sun],[data-focus]') : null;
      if (!t) return;
      if (t.hasAttribute('data-scenario')) {
        loadScenario(t.getAttribute('data-scenario'));
        if (t.closest('.lmp-ex')) { var top = $('h-scen'); if (top && top.scrollIntoView) top.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
      } else if (t.hasAttribute('data-act')) onAction(t.getAttribute('data-act'), t.getAttribute('data-id'));
      else if (t.hasAttribute('data-sun')) setSun(parseFloat(t.getAttribute('data-sun')));
      else if (t.hasAttribute('data-focus')) { S.focus = t.getAttribute('data-focus'); renderDiagram(); renderPanel(); }
    });
    var ctl = $('lmp-controls');
    ctl.addEventListener('input', onInput);
    ctl.addEventListener('change', function (e) { var t = e.target; if (t.tagName === 'SELECT' || t.type === 'radio' || t.type === 'checkbox' || t.type === 'text' || t.type === 'number') onInput(e); });
    bindDiagram();
    var lastW = 0, rt = null;
    window.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(function () { var bx = $('lmp-svgbox'); if (!bx) return; var w = bx.clientWidth; if (w !== lastW) { lastW = w; renderDiagram(); } }, 120); });
    // RS-10g: on phones the legend starts collapsed so "Why the prices differ" follows the diagram
    var lg = $('lmp-legend-d');
    if (lg && window.matchMedia) {
      var mq = window.matchMedia('(max-width: 600px)');
      var syncLg = function () { lg.open = !mq.matches; };
      syncLg();
      if (mq.addEventListener) mq.addEventListener('change', syncLg); else if (mq.addListener) mq.addListener(syncLg);
    }
    // RS-26d: deep link lmp.html#scenario=<key>
    function hashScen() { var m = /(?:^#|&)scenario=([A-Za-z]+)/.exec(location.hash || ''); return m && SCENARIOS[m[1]] ? m[1] : null; }
    window.addEventListener('hashchange', function () { var k = hashScen(); if (k && k !== S.scen) loadScenario(k); });
    loadScenario(hashScen() || 'westNoon');
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
