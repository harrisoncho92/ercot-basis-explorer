/* lmp_model.js - "What is LMP?" teaching model (no DOM).
   DC optimal power flow written as a linear program and solved in the browser.
   Owner: modeller. Definitions: docs/DATA_CONTRACT.md, section "LMP teaching model".
   Exposes window.LMPModel = {lpSolve, buildPTDF, dispatch, analyze, VOLL}.
   Everything here is a fictional teaching network, not ERCOT data. */
(function (root) {
  'use strict';

  var VOLL = 5000;          // $/MWh value of lost load (Assumed): price of the load-shedding variable
  var TOL = 1e-9;

  /* ------------------------------------------------------------------
     1. LP solver: minimise c.x  s.t.  rows[i].a . x  (<= | >= | =)  rows[i].b,  x >= 0
        Dense two-phase tableau simplex with Bland's rule (no cycling).
        Returns {status:'optimal'|'infeasible'|'unbounded'|'iteration_limit', x, obj, iterations}
     ------------------------------------------------------------------ */
  function lpSolve(c, rows, opts) {
    opts = opts || {};
    var n = c.length, maxIter = opts.maxIter || 20000;
    var A = [], b = [], sense = [], i, j, k;
    for (i = 0; i < rows.length; i++) {
      var a = rows[i].a.slice(), bi = rows[i].b, s = rows[i].sense;
      if (s !== '<=' && s !== '>=' && s !== '=') throw new Error('bad sense ' + s);
      if (bi < 0) {
        for (j = 0; j < n; j++) a[j] = -a[j];
        bi = -bi; s = s === '<=' ? '>=' : (s === '>=' ? '<=' : '=');
      }
      A.push(a); b.push(bi); sense.push(s);
    }
    var m = A.length, nSlack = 0, nArt = 0;
    for (i = 0; i < m; i++) { if (sense[i] !== '=') nSlack++; if (sense[i] !== '<=') nArt++; }
    var N = n + nSlack + nArt;                 // column N holds the right-hand side
    var T = [], basis = [], isArt = [];
    for (j = 0; j < N; j++) isArt.push(false);
    var sc = n, ac = n + nSlack;
    for (i = 0; i < m; i++) {
      var row = new Array(N + 1);
      for (j = 0; j <= N; j++) row[j] = 0;
      for (j = 0; j < n; j++) row[j] = A[i][j];
      if (sense[i] === '<=') { row[sc] = 1; basis.push(sc); sc++; }
      else if (sense[i] === '>=') { row[sc] = -1; sc++; row[ac] = 1; isArt[ac] = true; basis.push(ac); ac++; }
      else { row[ac] = 1; isArt[ac] = true; basis.push(ac); ac++; }
      row[N] = b[i];
      T.push(row);
    }
    var iterations = 0;

    function pivot(r, col, z) {
      var pr = T[r], pv = pr[col], kk;
      for (kk = 0; kk <= N; kk++) pr[kk] /= pv;
      pr[col] = 1;
      for (var ii = 0; ii < T.length; ii++) {
        if (ii === r) continue;
        var f = T[ii][col];
        if (f !== 0) { var ri = T[ii]; for (kk = 0; kk <= N; kk++) ri[kk] -= f * pr[kk]; ri[col] = 0; }
      }
      var fz = z[col];
      if (fz !== 0) { for (kk = 0; kk <= N; kk++) z[kk] -= fz * pr[kk]; z[col] = 0; }
      basis[r] = col;
    }

    // run simplex on cost vector `cost` (length N); allowed[j] = column may enter
    function phase(cost, allowed) {
      var z = new Array(N + 1), jj, ii;
      for (jj = 0; jj <= N; jj++) z[jj] = jj < N ? cost[jj] : 0;
      for (ii = 0; ii < T.length; ii++) {
        var cb = cost[basis[ii]];
        if (cb !== 0) for (jj = 0; jj <= N; jj++) z[jj] -= cb * T[ii][jj];
      }
      var scale = 1;
      for (jj = 0; jj < N; jj++) scale = Math.max(scale, Math.abs(cost[jj]));
      var rtol = TOL * scale;
      for (;;) {
        if (++iterations > maxIter) return 'iteration_limit';
        var enter = -1;
        for (jj = 0; jj < N; jj++) if (allowed[jj] && z[jj] < -rtol) { enter = jj; break; }   // Bland: lowest index
        if (enter < 0) return 'optimal';
        var leave = -1, best = Infinity;
        for (ii = 0; ii < T.length; ii++) {
          var aij = T[ii][enter];
          if (aij > TOL) {
            var ratio = T[ii][N] / aij;
            if (ratio < best - TOL || (Math.abs(ratio - best) <= TOL && basis[ii] < basis[leave])) { best = ratio; leave = ii; }
          }
        }
        if (leave < 0) return 'unbounded';
        pivot(leave, enter, z);
      }
    }

    var allowAll = [], cost1 = [];
    for (j = 0; j < N; j++) { allowAll.push(true); cost1.push(isArt[j] ? 1 : 0); }
    if (nArt > 0) {
      var st1 = phase(cost1, allowAll);
      if (st1 !== 'optimal') return { status: st1, iterations: iterations };
      var infeas = 0, bsum = 1;
      for (i = 0; i < T.length; i++) { if (isArt[basis[i]]) infeas += T[i][N]; bsum += Math.abs(T[i][N]); }
      if (infeas > 1e-7 * bsum) return { status: 'infeasible', iterations: iterations };
      // drive zero-level artificials out of the basis; drop redundant rows
      var dummyZ = new Array(N + 1); for (j = 0; j <= N; j++) dummyZ[j] = 0;
      for (i = T.length - 1; i >= 0; i--) {
        if (!isArt[basis[i]]) continue;
        var pc = -1;
        for (j = 0; j < N; j++) if (!isArt[j] && Math.abs(T[i][j]) > 1e-9) { pc = j; break; }
        if (pc >= 0) pivot(i, pc, dummyZ); else { T.splice(i, 1); basis.splice(i, 1); }
      }
    }
    var cost2 = [], allow2 = [];
    for (j = 0; j < N; j++) { cost2.push(j < n ? c[j] : 0); allow2.push(!isArt[j]); }
    var st2 = phase(cost2, allow2);
    if (st2 !== 'optimal') return { status: st2, iterations: iterations };
    var x = []; for (j = 0; j < n; j++) x.push(0);
    for (i = 0; i < T.length; i++) if (basis[i] < n) x[basis[i]] = Math.max(0, T[i][N]);
    var obj = 0; for (j = 0; j < n; j++) obj += c[j] * x[j];
    return { status: 'optimal', x: x, obj: obj, iterations: iterations };
  }

  /* ------------------------------------------------------------------
     2. Network: PTDFs from the reduced B-matrix (one slack bus per island)
        net = {buses:[{id,name,load}], lines:[{id,from,to,x,limit}], gens:[{id,name,type,bus,cap,avail,offer}]}
     ------------------------------------------------------------------ */
  function invert(M) {
    var n = M.length, i, j, k;
    var A = M.map(function (r, ri) { var o = r.slice(); for (j = 0; j < n; j++) o.push(ri === j ? 1 : 0); return o; });
    for (k = 0; k < n; k++) {
      var p = k;
      for (i = k + 1; i < n; i++) if (Math.abs(A[i][k]) > Math.abs(A[p][k])) p = i;
      if (Math.abs(A[p][k]) < 1e-12) throw new Error('singular B-matrix');
      var t = A[k]; A[k] = A[p]; A[p] = t;
      var pv = A[k][k];
      for (j = 0; j < 2 * n; j++) A[k][j] /= pv;
      for (i = 0; i < n; i++) {
        if (i === k) continue;
        var f = A[i][k];
        if (f !== 0) for (j = 0; j < 2 * n; j++) A[i][j] -= f * A[k][j];
      }
    }
    return A.map(function (r) { return r.slice(n); });
  }

  function busIndex(net) { var m = {}; net.buses.forEach(function (b, i) { m[b.id] = i; }); return m; }

  function validLines(net, bi) {
    return net.lines.filter(function (l) { return bi[l.from] !== undefined && bi[l.to] !== undefined && l.from !== l.to; });
  }

  // refId (optional): preferred reference (slack) bus for its island; otherwise the island's first bus
  function buildPTDF(net, refId) {
    var bi = busIndex(net), nb = net.buses.length, lines = validLines(net, bi), i, j, k;
    // islands by union-find
    var parent = []; for (i = 0; i < nb; i++) parent.push(i);
    function find(a) { while (parent[a] !== a) { parent[a] = parent[parent[a]]; a = parent[a]; } return a; }
    lines.forEach(function (l) { var a = find(bi[l.from]), c = find(bi[l.to]); if (a !== c) parent[Math.max(a, c)] = Math.min(a, c); });
    var island = [], islandIds = [], slackOf = {};
    for (i = 0; i < nb; i++) { var r = find(i); island.push(r); if (slackOf[r] === undefined) { slackOf[r] = i; islandIds.push(r); } }
    if (refId !== undefined && bi[refId] !== undefined) slackOf[island[bi[refId]]] = bi[refId];
    var isSlack = []; for (i = 0; i < nb; i++) isSlack.push(slackOf[island[i]] === i);
    // full B
    var B = []; for (i = 0; i < nb; i++) { B.push([]); for (j = 0; j < nb; j++) B[i].push(0); }
    lines.forEach(function (l) {
      var f = bi[l.from], t = bi[l.to], y = 1 / Math.max(1e-4, +l.x || 0.1);
      B[f][f] += y; B[t][t] += y; B[f][t] -= y; B[t][f] -= y;
    });
    var keep = []; for (i = 0; i < nb; i++) if (!isSlack[i]) keep.push(i);
    var X = []; for (i = 0; i < nb; i++) { X.push([]); for (j = 0; j < nb; j++) X[i].push(0); }
    if (keep.length) {
      var Br = keep.map(function (r) { return keep.map(function (c) { return B[r][c]; }); });
      var Xr = invert(Br);
      for (i = 0; i < keep.length; i++) for (j = 0; j < keep.length; j++) X[keep[i]][keep[j]] = Xr[i][j];
    }
    // PTDF[l][k]: MW on line l (from->to) per 1 MW injected at bus k and withdrawn at k's island slack
    var ptdf = lines.map(function (l) {
      var f = bi[l.from], t = bi[l.to], xl = Math.max(1e-4, +l.x || 0.1), row = [];
      for (k = 0; k < nb; k++) { var v = (X[f][k] - X[t][k]) / xl; row.push(Math.abs(v) < 1e-12 ? 0 : v); }
      return row;
    });
    return { ptdf: ptdf, lines: lines, island: island, islands: islandIds, isSlack: isSlack, slackOf: slackOf, busIndex: bi };
  }

  /* ------------------------------------------------------------------
     3. Dispatch LP (one hour). Variables: p_g (gens), s_i (load shed per bus).
        min  sum offer_g p_g + VOLL sum s_i
        s.t. per island: sum p_g + sum s_i = sum load_i                      (power balance)
             per line:   -limit <= sum_k PTDF[l][k] (gen_k + s_k - load_k) <= limit
             0 <= p_g <= available_g,  0 <= s_i <= load_i
        opt: {loadBus: idx, loadDelta: MW, line: idx, limitDelta: MW}
     ------------------------------------------------------------------ */
  function availOf(g) {
    var cap = Math.max(0, +g.cap || 0);
    if (g.type === 'solar' || g.type === 'wind') return Math.min(cap, Math.max(0, +g.avail || 0));
    return cap;
  }

  function dispatch(net, opt, pt) {
    opt = opt || {};
    pt = pt || buildPTDF(net);
    var bi = pt.busIndex, nb = net.buses.length, gens = net.gens.filter(function (g) { return bi[g.bus] !== undefined; });
    var G = gens.length, nv = G + nb, i, l;
    var load = net.buses.map(function (b, k) { return Math.max(0, +b.load || 0) + (opt.loadBus === k ? (opt.loadDelta || 0) : 0); });
    var c = [], rows = [];
    gens.forEach(function (g) { c.push(+g.offer || 0); });
    for (i = 0; i < nb; i++) c.push(VOLL);
    function colBus(v) { return v < G ? bi[gens[v].bus] : v - G; }
    // power balance per island
    pt.islands.forEach(function (isl) {
      var a = [], rhs = 0, any = false;
      for (var v = 0; v < nv; v++) { var on = pt.island[colBus(v)] === isl ? 1 : 0; a.push(on); if (on) any = true; }
      for (i = 0; i < nb; i++) if (pt.island[i] === isl) rhs += load[i];
      if (any) rows.push({ a: a, sense: '=', b: rhs, tag: 'balance', island: isl });
    });
    // line limits
    pt.lines.forEach(function (ln, li) {
      var lim = Math.max(0, +ln.limit || 0) + (opt.line === li ? (opt.limitDelta || 0) : 0);
      var a = [], nz = false, off = 0;
      for (var v = 0; v < nv; v++) { var p = pt.ptdf[li][colBus(v)]; a.push(p); if (Math.abs(p) > 1e-12) nz = true; }
      for (i = 0; i < nb; i++) off += pt.ptdf[li][i] * load[i];
      if (!nz) return;
      rows.push({ a: a, sense: '<=', b: lim + off, tag: 'line+', line: li });
      rows.push({ a: a.slice(), sense: '>=', b: -lim + off, tag: 'line-', line: li });
    });
    // upper bounds
    for (var v = 0; v < nv; v++) {
      var ub = v < G ? availOf(gens[v]) : load[v - G];
      var a = []; for (var w = 0; w < nv; w++) a.push(w === v ? 1 : 0);
      rows.push({ a: a, sense: '<=', b: ub, tag: 'ub' });
    }
    var res = lpSolve(c, rows);
    if (res.status !== 'optimal') return { status: res.status };
    var p = res.x.slice(0, G), s = res.x.slice(G);
    var inj = []; for (i = 0; i < nb; i++) inj.push(s[i] - load[i]);
    gens.forEach(function (g, k) { inj[bi[g.bus]] += p[k]; });
    var flows = pt.lines.map(function (ln, li) { var f = 0; for (i = 0; i < nb; i++) f += pt.ptdf[li][i] * inj[i]; return clean(f); });
    return { status: 'optimal', cost: res.obj, gens: gens, p: p.map(clean), shed: s.map(clean), load: load, inj: inj.map(clean), flows: flows, iterations: res.iterations, rows: rows, c: c };
  }

  function clean(v) { return Math.abs(v) < 1e-7 ? 0 : Math.round(v * 1e6) / 1e6; }

  /* ------------------------------------------------------------------
     4. Analyze: LMPs by re-solving (+1 MW of load at each bus), line shadow prices
        by re-solving (+1 MW of limit), basis vs hub, curtailment, congestion rent.
        hub = {mode:'bus', bus:id} | {mode:'avg', buses:[ids]}  (avg = load-weighted)
     ------------------------------------------------------------------ */
  function analyze(net, hub) {
    var refId = hub ? (hub.mode === 'avg' ? (hub.buses || [])[0] : hub.bus) : undefined;
    var pt = buildPTDF(net, refId), base = dispatch(net, {}, pt);
    if (base.status !== 'optimal') return { status: base.status, pt: pt };
    var nb = net.buses.length, bi = pt.busIndex, i;
    var lmp = [], recipe = [];
    for (i = 0; i < nb; i++) {
      var up = dispatch(net, { loadBus: i, loadDelta: 1 }, pt);
      lmp.push(up.status === 'optimal' ? clean(up.cost - base.cost) : NaN);
      var r = [];
      if (up.status === 'optimal') {
        base.gens.forEach(function (g, k) { var d = clean(up.p[k] - base.p[k]); if (Math.abs(d) > 1e-6) r.push({ kind: 'gen', gen: g, delta: d }); });
        for (var q = 0; q < nb; q++) { var ds = clean(up.shed[q] - base.shed[q]); if (Math.abs(ds) > 1e-6) r.push({ kind: 'shed', bus: net.buses[q], delta: ds }); }
      }
      recipe.push(r);
    }
    var lines = pt.lines.map(function (ln, li) {
      var up = dispatch(net, { line: li, limitDelta: 1 }, pt);
      var sp = up.status === 'optimal' ? clean(base.cost - up.cost) : NaN;
      if (sp < 0 && sp > -1e-6) sp = 0;
      var f = base.flows[li], lim = Math.max(0, +ln.limit || 0);
      var atLimit = Math.abs(f) >= lim - 1e-6 && (lim > 0 || Math.abs(f) < 1e-9);
      return { line: ln, index: li, flow: f, limit: lim, shadow: sp, atLimit: atLimit, binding: atLimit && sp > 1e-6,
        fromName: net.buses[bi[ln.from]].name, toName: net.buses[bi[ln.to]].name,
        dirSign: f >= 0 ? 1 : -1 };
    });
    // hub price
    var hubPrice = NaN, hubLabel = '';
    if (hub && hub.mode === 'avg') {
      var ids = (hub.buses || []).filter(function (id) { return bi[id] !== undefined; });
      if (!ids.length) ids = net.buses.map(function (b) { return b.id; });
      var wsum = 0, psum = 0;
      ids.forEach(function (id) { var w = Math.max(0, +net.buses[bi[id]].load || 0); wsum += w; psum += w * lmp[bi[id]]; });
      if (wsum > 0) hubPrice = psum / wsum;
      else { psum = 0; ids.forEach(function (id) { psum += lmp[bi[id]]; }); hubPrice = psum / ids.length; }
      hubLabel = 'Load-weighted average of ' + ids.map(function (id) { return net.buses[bi[id]].name; }).join(', ');
      hub = { mode: 'avg', buses: ids };
    } else {
      var hid = hub && bi[hub.bus] !== undefined ? hub.bus : net.buses[0].id;
      hubPrice = lmp[bi[hid]]; hubLabel = net.buses[bi[hid]].name; hub = { mode: 'bus', bus: hid };
    }
    hubPrice = clean(hubPrice);
    var basis = lmp.map(function (v) { return clean(v - hubPrice); });
    // generation, curtailment, rent
    var genAt = []; for (i = 0; i < nb; i++) genAt.push(0);
    var gens = base.gens.map(function (g, k) {
      var av = availOf(g), p = base.p[k];
      genAt[bi[g.bus]] += p;
      var ren = g.type === 'solar' || g.type === 'wind';
      return { gen: g, p: p, avail: av, cap: Math.max(0, +g.cap || 0), renewable: ren, curtailed: ren ? clean(Math.max(0, av - p)) : 0,
        marginal: p > 1e-6 && p < av - 1e-6, revenue: p * lmp[bi[g.bus]] };
    });
    var rent = 0, loadPay = 0, genRev = 0, shedMW = 0, prodCost = 0;
    for (i = 0; i < nb; i++) {
      var served = base.load[i] - base.shed[i];
      rent += lmp[i] * (served - genAt[i]);
      loadPay += lmp[i] * served; genRev += lmp[i] * genAt[i]; shedMW += base.shed[i];
    }
    gens.forEach(function (g) { prodCost += g.p * (+g.gen.offer || 0); });
    // LMP decomposition check: LMP_i = LMP_ref(island) - sum_l sign(f_l) * mu_l * PTDF[l][i]
    var decomp = net.buses.map(function (b, k) {
      var ref = lmp[pt.slackOf[pt.island[k]]], cong = 0;
      lines.forEach(function (L) { if (L.shadow > 1e-9) cong -= L.dirSign * L.shadow * pt.ptdf[L.index][k]; });
      return { ref: ref, congestion: clean(cong), implied: clean(ref + cong) };
    });
    return {
      status: 'optimal', pt: pt, base: base, lmp: lmp, recipe: recipe, lines: lines, hub: hub, hubPrice: hubPrice, hubLabel: hubLabel,
      basis: basis, gens: gens, genAt: genAt, totalCost: clean(base.cost), prodCost: clean(prodCost), shedMW: clean(shedMW),
      congestionRent: clean(rent), loadPayments: clean(loadPay), genRevenue: clean(genRev),
      curtailedMW: clean(gens.reduce(function (s, g) { return s + g.curtailed; }, 0)), decomp: decomp
    };
  }

  root.LMPModel = { lpSolve: lpSolve, invert: invert, buildPTDF: buildPTDF, dispatch: dispatch, analyze: analyze, availOf: availOf, VOLL: VOLL };
})(typeof window !== 'undefined' ? window : this);
