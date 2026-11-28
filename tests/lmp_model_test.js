/* Hand-solvable tests for web/lmp_model.js (LP solver + DC-OPF + LMP/shadow prices).
   Run: open web/lmp_test.html in a browser (prints a table), or load lmp_model.js then this file and call
   runLMPTests(window.LMPModel) -> [{name, expected, got, pass}]. */
function runLMPTests(M) {
  var out = [];
  function near(a, b, tol) { return Math.abs(a - b) <= (tol || 1e-6); }
  function check(name, expected, got, pass) { out.push({ name: name, expected: expected, got: got, pass: !!pass }); }
  function nearAll(a, b, tol) { if (a.length !== b.length) return false; for (var i = 0; i < a.length; i++) if (!near(a[i], b[i], tol)) return false; return true; }
  function r2(v) { return Math.round(v * 100) / 100; }

  /* ---------- LP solver ---------- */
  var r = M.lpSolve([-3, -5], [
    { a: [1, 0], sense: '<=', b: 4 }, { a: [0, 2], sense: '<=', b: 12 }, { a: [3, 2], sense: '<=', b: 18 }]);
  check('LP1 textbook max 3x+5y (x<=4, 2y<=12, 3x+2y<=18)', 'x=2, y=6, obj=-36', 'x=' + r2(r.x[0]) + ', y=' + r2(r.x[1]) + ', obj=' + r2(r.obj),
    r.status === 'optimal' && near(r.x[0], 2) && near(r.x[1], 6) && near(r.obj, -36));

  r = M.lpSolve([2, 3], [{ a: [1, 1], sense: '=', b: 10 }, { a: [1, 0], sense: '>=', b: 3 }, { a: [0, 1], sense: '>=', b: 2 }]);
  check('LP2 equality + >= rows: min 2x+3y, x+y=10, x>=3, y>=2', 'x=8, y=2, obj=22', 'x=' + r2(r.x[0]) + ', y=' + r2(r.x[1]) + ', obj=' + r2(r.obj),
    r.status === 'optimal' && near(r.x[0], 8) && near(r.x[1], 2) && near(r.obj, 22));

  r = M.lpSolve([1, 1], [{ a: [1, 1], sense: '<=', b: 1 }, { a: [1, 1], sense: '>=', b: 3 }]);
  check('LP3 infeasible: x+y<=1 and x+y>=3', 'infeasible', r.status, r.status === 'infeasible');

  r = M.lpSolve([-1, 0], [{ a: [1, -1], sense: '<=', b: 1 }]);
  check('LP4 unbounded: min -x, x-y<=1', 'unbounded', r.status, r.status === 'unbounded');

  // Beale (1955) cycling example: plain Dantzig rule cycles; Bland's rule must terminate.
  r = M.lpSolve([0, 0, 0, -0.75, 20, -0.5, 6], [
    { a: [1, 0, 0, 0.25, -8, -1, 9], sense: '=', b: 0 },
    { a: [0, 1, 0, 0.5, -12, -0.5, 3], sense: '=', b: 0 },
    { a: [0, 0, 1, 0, 0, 1, 0], sense: '=', b: 1 }]);
  check('LP5 Beale cycling example (degenerate)', 'obj=-1.25', 'obj=' + (r.obj !== undefined ? r2(r.obj) : r.status) + ' in ' + r.iterations + ' pivots',
    r.status === 'optimal' && near(r.obj, -1.25));

  r = M.lpSolve([1, 1], [{ a: [1, 1], sense: '<=', b: -2 }]);
  check('LP6 negative RHS row flipped: x+y<=-2 infeasible', 'infeasible', r.status, r.status === 'infeasible');

  r = M.lpSolve([1, 2], [{ a: [1, 1], sense: '=', b: 5 }, { a: [2, 2], sense: '=', b: 10 }, { a: [1, 0], sense: '<=', b: 4 }]);
  check('LP7 redundant equality rows', 'x=4, y=1, obj=6', 'x=' + r2(r.x[0]) + ', y=' + r2(r.x[1]) + ', obj=' + r2(r.obj),
    r.status === 'optimal' && near(r.x[0], 4) && near(r.x[1], 1) && near(r.obj, 6));

  /* ---------- DC-OPF ---------- */
  function twoBus(limit, loadB, capA) {
    return { buses: [{ id: 'A', name: 'A', load: 0 }, { id: 'B', name: 'B', load: loadB }],
      lines: [{ id: 'l1', from: 'A', to: 'B', x: 0.1, limit: limit }],
      gens: [{ id: 'gA', name: 'Cheap A', type: 'gas', bus: 'A', cap: capA || 500, offer: 20 },
             { id: 'gB', name: 'Dear B', type: 'gas', bus: 'B', cap: 500, offer: 50 }] };
  }
  var a = M.analyze(twoBus(400, 300), { mode: 'bus', bus: 'B' });
  check('OPF1 2-bus uncongested (limit 400, load 300 at B)', 'LMP A=20, B=20; shadow 0; cost 6000',
    'LMP A=' + a.lmp[0] + ', B=' + a.lmp[1] + '; shadow ' + a.lines[0].shadow + '; cost ' + a.totalCost,
    nearAll(a.lmp, [20, 20]) && near(a.lines[0].shadow, 0) && near(a.totalCost, 6000));

  a = M.analyze(twoBus(200, 300), { mode: 'bus', bus: 'B' });
  check('OPF2 2-bus congested (limit 200)', 'pA=200, pB=100; LMP 20/50; shadow 30; basis A=-30; rent 6000',
    'pA=' + a.base.p[0] + ', pB=' + a.base.p[1] + '; LMP ' + a.lmp.join('/') + '; shadow ' + a.lines[0].shadow + '; basis A=' + a.basis[0] + '; rent ' + a.congestionRent,
    near(a.base.p[0], 200) && near(a.base.p[1], 100) && nearAll(a.lmp, [20, 50]) && near(a.lines[0].shadow, 30) && near(a.basis[0], -30) && near(a.congestionRent, 6000));

  var sh = twoBus(400, 600); sh.gens[1].cap = 100; sh.gens[0].cap = 500;   // 600 MW load, 500+100 = 600 exactly -> add 1 more
  sh.buses[1].load = 700;
  a = M.analyze(sh, { mode: 'bus', bus: 'B' });
  check('OPF3 not enough supply -> load shedding at VOLL', 'line caps A at 400: pA=400, pB=100, shed 200; LMP B=5000, A=20',
    'pA=' + a.base.p[0] + ', pB=' + a.base.p[1] + ', shed ' + a.shedMW + '; LMP B=' + a.lmp[1] + ', A=' + a.lmp[0],
    near(a.base.p[0], 400) && near(a.base.p[1], 100) && near(a.shedMW, 200) && near(a.lmp[1], 5000) && near(a.lmp[0], 20));

  // Scenario 2 shape: West solar export line binds
  var west = { buses: [{ id: 'W', name: 'West', load: 150 }, { id: 'H', name: 'Hub', load: 500 }, { id: 'N', name: 'North', load: 900 }, { id: 'S', name: 'South', load: 700 }],
    lines: [{ id: 'WH', from: 'W', to: 'H', x: 0.1, limit: 300 }, { id: 'HN', from: 'H', to: 'N', x: 0.1, limit: 1000 },
            { id: 'HS', from: 'H', to: 'S', x: 0.1, limit: 1000 }, { id: 'NS', from: 'N', to: 'S', x: 0.1, limit: 1000 }],
    gens: [{ id: 'ws', name: 'West solar', type: 'solar', bus: 'W', cap: 600, avail: 600, offer: -20 },
           { id: 'hg', name: 'Hub gas', type: 'gas', bus: 'H', cap: 1400, offer: 45 },
           { id: 'nn', name: 'North nuclear', type: 'baseload', bus: 'N', cap: 1000, offer: 15 },
           { id: 'sp', name: 'South peaker', type: 'gas', bus: 'S', cap: 600, offer: 80 }] };
  a = M.analyze(west, { mode: 'bus', bus: 'H' });
  check('OPF4 West solar at noon (export line 300 MW)', 'West LMP -20, Hub 45, basis -65; solar 450 of 600 (150 curtailed); shadow 65; rent 19500',
    'West ' + a.lmp[0] + ', Hub ' + a.lmp[1] + ', basis ' + a.basis[0] + '; solar ' + a.base.p[0] + ' (' + a.curtailedMW + ' curtailed); shadow ' + a.lines[0].shadow + '; rent ' + a.congestionRent,
    near(a.lmp[0], -20) && near(a.lmp[1], 45) && near(a.basis[0], -65) && near(a.base.p[0], 450) && near(a.curtailedMW, 150) && near(a.lines[0].shadow, 65) && near(a.congestionRent, 19500));

  // 3-bus loop: equal reactances, A cheap $20, B $50, load 300 at C, line A-C limit 180
  var loop = { buses: [{ id: 'A', name: 'A', load: 0 }, { id: 'B', name: 'B', load: 0 }, { id: 'C', name: 'C', load: 300 }],
    lines: [{ id: 'AB', from: 'A', to: 'B', x: 0.1, limit: 1000 }, { id: 'BC', from: 'B', to: 'C', x: 0.1, limit: 1000 }, { id: 'AC', from: 'A', to: 'C', x: 0.1, limit: 180 }],
    gens: [{ id: 'ga', name: 'A cheap', type: 'gas', bus: 'A', cap: 500, offer: 20 }, { id: 'gb', name: 'B dear', type: 'gas', bus: 'B', cap: 500, offer: 50 }] };
  var pt = M.buildPTDF(loop);
  check('PTDF triangle, equal x, slack = A (inject at C)', 'A->C: -2/3, A->B: -1/3, B->C: -1/3',
    'A->C ' + r2(pt.ptdf[2][2]) + ', A->B ' + r2(pt.ptdf[0][2]) + ', B->C ' + r2(pt.ptdf[1][2]),
    near(pt.ptdf[2][2], -2 / 3) && near(pt.ptdf[0][2], -1 / 3) && near(pt.ptdf[1][2], -1 / 3));
  a = M.analyze(loop, { mode: 'bus', bus: 'C' });
  check('OPF5 loop flow: LMP at C above every offer', 'pA=240, pB=60; LMP A=20, B=50, C=80; shadow A-C 90; flows A-B 60, B-C 120, A-C 180',
    'pA=' + a.base.p[0] + ', pB=' + a.base.p[1] + '; LMP ' + a.lmp.join('/') + '; shadow ' + a.lines[2].shadow + '; flows ' + a.base.flows.join('/'),
    near(a.base.p[0], 240) && near(a.base.p[1], 60) && nearAll(a.lmp, [20, 50, 80]) && near(a.lines[2].shadow, 90) && nearAll(a.base.flows, [60, 120, 180]));
  check('OPF6 dual identity LMP_i = LMP_ref - sign*mu*PTDF (loop)', 'implied 20/50/80',
    'implied ' + a.decomp.map(function (d) { return r2(d.implied); }).join('/'),
    nearAll(a.decomp.map(function (d) { return d.implied; }), [20, 50, 80], 1e-4));
  check('OPF7 congestion rent = mu x limit (loop)', '90 x 180 = 16200', String(r2(a.congestionRent)), near(a.congestionRent, 16200, 1e-4));
  check('OPF8 recipe for +1 MW at C', 'A -1 MW, B +2 MW',
    a.recipe[2].map(function (x) { return x.gen.name + ' ' + (x.delta > 0 ? '+' : '') + r2(x.delta); }).join(', '),
    a.recipe[2].length === 2 && near(a.recipe[2][0].delta, -1) && near(a.recipe[2][1].delta, 2));

  // Negative price, oversupply, no congestion
  var neg = { buses: [{ id: 'A', name: 'A', load: 100 }, { id: 'B', name: 'B', load: 100 }], lines: [{ id: 'l', from: 'A', to: 'B', x: 0.1, limit: 1000 }],
    gens: [{ id: 's', name: 'Solar', type: 'solar', bus: 'A', cap: 500, avail: 500, offer: -20 }, { id: 'g', name: 'Gas', type: 'gas', bus: 'B', cap: 500, offer: 40 }] };
  a = M.analyze(neg, { mode: 'bus', bus: 'B' });
  check('OPF9 oversupply, uncongested: one negative price', 'LMP -20/-20; basis 0; curtailed 300',
    'LMP ' + a.lmp.join('/') + '; basis ' + a.basis[0] + '; curtailed ' + a.curtailedMW,
    nearAll(a.lmp, [-20, -20]) && near(a.basis[0], 0) && near(a.curtailedMW, 300));

  // Islanded network: removing the only line must not break the model
  var isl = twoBus(200, 300); isl.lines = [];
  a = M.analyze(isl, { mode: 'bus', bus: 'B' });
  check('OPF10 islands (no lines): each island balances itself', 'pA=0, pB=300; LMP A=20, B=50',
    'pA=' + a.base.p[0] + ', pB=' + a.base.p[1] + '; LMP ' + a.lmp.join('/'),
    a.status === 'optimal' && near(a.base.p[0], 0) && near(a.base.p[1], 300) && nearAll(a.lmp, [20, 50]));

  // Load-weighted hub
  a = M.analyze(west, { mode: 'avg', buses: ['W', 'H'] });
  var hubExp = (150 * -20 + 500 * 45) / 650;
  check('OPF11 load-weighted hub (West 150 MW, Hub 500 MW)', 'hub = (150x-20 + 500x45)/650 = ' + r2(hubExp),
    String(r2(a.hubPrice)), near(a.hubPrice, hubExp, 1e-4));

  // Bus with no generation and zero load, connected
  var zero = { buses: [{ id: 'A', name: 'A', load: 0 }], lines: [], gens: [] };
  a = M.analyze(zero, { mode: 'bus', bus: 'A' });
  check('OPF12 empty island: +1 MW can only be shed', 'LMP 5000, cost 0', 'LMP ' + a.lmp[0] + ', cost ' + a.totalCost, near(a.lmp[0], 5000) && near(a.totalCost, 0));

  // Fuzz: 300 random networks (2-6 buses, loops, islands, negative offers). The model must always solve and
  // the dispatch must respect balance, bounds and line limits; LMPs must be finite.
  var seed = 12345;
  function rnd() { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; }
  var types = ['solar', 'wind', 'gas', 'baseload'], bad = 0, firstBad = '', idOK = 0, idTot = 0;
  for (var t = 0; t < 300; t++) {
    var nb = 2 + Math.floor(rnd() * 5), net = { buses: [], lines: [], gens: [] }, i;
    for (i = 0; i < nb; i++) net.buses.push({ id: 'b' + i, name: 'b' + i, load: Math.round(rnd() * 800) });
    var nl = Math.floor(rnd() * (nb + 2));
    for (i = 0; i < nl; i++) { var f = Math.floor(rnd() * nb), to = Math.floor(rnd() * nb); net.lines.push({ id: 'l' + i, from: 'b' + f, to: 'b' + to, x: 0.05 + rnd() * 0.3, limit: Math.round(rnd() * 500) }); }
    var ng = Math.floor(rnd() * 6);
    for (i = 0; i < ng; i++) { var cap = Math.round(rnd() * 900); net.gens.push({ id: 'g' + i, name: 'g' + i, type: types[Math.floor(rnd() * 4)], bus: 'b' + Math.floor(rnd() * nb), cap: cap, avail: Math.round(rnd() * cap), offer: Math.round(rnd() * 150 - 30) }); }
    var an = M.analyze(net, { mode: 'bus', bus: 'b0' }), why = '';
    if (an.status !== 'optimal') why = 'status ' + an.status;
    else {
      var tl = 0, tg = 0; an.base.load.forEach(function (v) { tl += v; });
      an.gens.forEach(function (g) { tg += g.p; if (g.p < -1e-6 || g.p > g.avail + 1e-6) why = 'gen bound'; });
      if (Math.abs(tg + an.shedMW - tl) > 1e-5) why = 'balance';
      an.lines.forEach(function (L) { if (Math.abs(L.flow) > L.limit + 1e-5) why = 'flow ' + L.flow + ' > ' + L.limit; });
      an.lmp.forEach(function (v) { if (!isFinite(v)) why = 'LMP not finite'; });
      an.decomp.forEach(function (d, k) { idTot++; if (Math.abs(d.implied - an.lmp[k]) < 1e-3) idOK++; });
    }
    if (why) { bad++; if (!firstBad) firstBad = 'case ' + t + ': ' + why; }
  }
  check('FUZZ 300 random networks: always solves, balance/bounds/limits hold', '0 failures', bad + ' failures' + (firstBad ? ' (' + firstBad + ')' : ''), bad === 0);
  out.push({ name: 'INFO dual identity LMP = ref - sum sign*mu*PTDF on fuzz buses (finite-difference duals; may differ at breakpoints / degenerate cases)', expected: 'informational', got: idOK + ' of ' + idTot + ' buses match', pass: true });

  return out;
}
if (typeof module !== 'undefined') module.exports = runLMPTests;
