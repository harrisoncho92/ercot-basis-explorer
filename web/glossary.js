/* glossary.js - plain-English definitions + accessible popovers (owner: designer-ux, RS-23).
   Wording is the single source for docs/GLOSSARY.md. No numbers from data in here: definitions only.
   Markup:  <button type="button" class="gl" data-term="basis">basis</button>
            or <span data-gl="basis">basis</span> (GL.enhance turns it into the button; first use per page only)
   JS:      GL.term('basis', 'basis') returns the button HTML for dynamic content.
   A11y:    button with aria-expanded + aria-controls; Esc closes and returns focus; click outside closes.
   Works on file:// (no fetch, no modules). Styles: ux.css (.gl, .gl-pop). */
(function () {
  'use strict';
  var G = {
    ercot: { t: 'ERCOT', d: 'The Electric Reliability Council of Texas runs the power grid and wholesale electricity market for most of Texas. It publishes the prices this site uses.' },
    hub: { t: 'Hub', d: 'A regional benchmark price. ERCOT averages the prices at many grid points in a region into one hub price (HB_WEST, HB_NORTH, HB_SOUTH, HB_HOUSTON, HB_PAN). Contracts and hedges are often settled at a hub.' },
    node: { t: 'Node', d: 'The exact point on the grid where a power plant is paid (ERCOT calls it a resource node, one kind of settlement point). Its price can differ from the hub when transmission lines are full.' },
    basis: { t: 'Basis', d: 'Node price minus hub price, in $/MWh. Negative basis means the plant\u2019s own node paid less than the hub. If your contract settles at the hub, basis is a gain or a cost you keep.', more: ['index.html#what-basis', 'Basis in 60 seconds'] },
    'solar-weighted': { t: 'Solar-weighted', d: 'An average that counts each price by how much a solar plant produces at that time: noon prices count a lot, night prices count zero. It is the number that matters for a solar plant\u2019s revenue.', more: ['index.html#what-basis', 'Worked example'] },
    'simple-average': { t: 'Simple average', d: 'A plain average of every 15-minute price gap, day and night, whether or not solar is producing. Useful for context, not for solar revenue.' },
    lmp: { t: 'LMP', d: 'Locational marginal price: what it costs the grid to serve one more MW at one location. ERCOT node prices are built from LMPs.', more: ['lmp.html', 'What is LMP?'] },
    mw: { t: 'MW and MWh', d: 'MW (megawatt) is power: how big a plant is, or how fast it is producing right now. MWh (megawatt-hour) is energy: 1 MW for 1 hour. Prices are in dollars per MWh.' },
    kv: { t: 'kV', d: 'Kilovolts: the voltage of the substation where the node sits. 345 kV lines move bulk power across the state; 138 kV and below are more local.' },
    'load-zone': { t: 'Load zone', d: 'ERCOT groups the grid into load zones such as LZ_WEST or LZ_NORTH. Each node belongs to one, and each zone has a home hub. This site compares a node with its own zone hub by default.' },
    congestion: { t: 'Congestion', d: 'When a transmission line is full, cheaper power cannot flow to where it is needed, so prices on the two sides split. Congestion is the main cause of basis.', more: ['lmp.html', 'See it on a toy grid'] },
    curtailment: { t: 'Curtailment', d: 'When a plant is told to produce less than it could, usually because lines are full or prices are negative. Curtailed energy is never sold.' },
    'capture-price': { t: 'Capture price', d: 'The average price a plant actually gets, weighted by when it produces. For solar that is mostly daytime prices.' },
    'negative-price': { t: 'Negative price', d: 'ERCOT prices sometimes go below $0, usually when there is more wind and solar than the grid can use or move. A generator then pays to produce unless it cuts output.' },
    poi: { t: 'POI', d: 'Point of interconnection: the substation where your project connects to the grid. Your real price is set at the node there, which may not be the node of the nearest existing plant.' },
    hedge: { t: 'Hub-settled hedge', d: 'A contract that fixes your price and is settled at a hub. You still sell your power at your own node, so the basis (node minus hub) stays with you.' },
    ppa: { t: 'PPA', d: 'Power purchase agreement: a long-term contract to sell a plant\u2019s output at an agreed price. A hub-settled PPA leaves basis with the plant; a node-settled (busbar) PPA passes it to the buyer.' },
    bus: { t: 'Bus', d: 'In a grid model, a connection point where lines, plants and demand meet. In ERCOT terms, think of a bus as a node.' },
    load: { t: 'Load', d: 'Demand: the power that customers use at a location, in MW.' },
    'shadow-price': { t: 'Shadow price', d: 'How much the total cost of serving everyone would fall if a full line could carry 1 more MW, in $/MWh. In a simple two-sided split it equals the price gap across the line.' },
    binding: { t: 'Binding line', d: 'A line that is full (flow at its limit) and is holding back cheaper power. Only binding lines make prices differ between places.' },
    'marginal-plant': { t: 'Marginal plant', d: 'The plant that would supply the next MW at a location. Its offer sets the price there.' },
    'county-center': { t: 'Approximate location', d: 'When we cannot verify where a plant is, we draw its node at the center of its county. That is an approximate location, not the plant site, and it is never used as if it were exact.' },
    'eia-860m': { t: 'EIA-860M', d: 'A monthly U.S. Energy Information Administration list of power plants with their size and coordinates. We use it to place nodes on the map.' },
    'rt-price': { t: '15-minute real-time price', d: 'ERCOT\u2019s real-time settlement point price, published for every node and hub for each 15-minute interval (report NP6-905-CD). All historical prices on this site are these.' },
    'clear-sky': { t: 'Clear-sky profile', d: 'A hypothetical solar output shape that assumes a cloudless sky every day. It overstates real output. Every node uses the same profile, so differences between nodes isolate price.' },
    sced: { t: 'SCED', d: 'ERCOT\u2019s security-constrained economic dispatch, which sets every plant\u2019s output about every 5 minutes. Its 60-day disclosure shows what each plant could make and what it was told to make; we use it for actual output and curtailment.' },
    coverage: { t: 'Coverage', d: 'The share of expected 15-minute intervals that have data. Below 95% we withhold the number instead of filling gaps with zero.' }
  };

  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  var pop = null, cur = null, uid = 0;
  function ensurePop() {
    if (pop) return pop;
    pop = document.createElement('div');
    pop.id = 'gl-pop';
    pop.className = 'gl-pop';
    pop.setAttribute('role', 'dialog');
    pop.setAttribute('aria-modal', 'false');
    pop.setAttribute('aria-labelledby', 'gl-pop-t');
    pop.tabIndex = -1;
    pop.hidden = true;
    document.body.appendChild(pop);
    return pop;
  }

  function place() {
    if (!cur || !pop || pop.hidden) return;
    if (window.matchMedia && window.matchMedia('(max-width: 600px)').matches) { pop.classList.add('gl-sheet'); pop.style.left = pop.style.top = ''; return; }
    pop.classList.remove('gl-sheet');
    var r = cur.getBoundingClientRect(), vw = document.documentElement.clientWidth, vh = window.innerHeight;
    var w = pop.offsetWidth, h = pop.offsetHeight;
    var left = Math.max(12, Math.min(r.left, vw - w - 12));
    var top = r.bottom + 8;
    if (top + h > vh - 8 && r.top - h - 8 > 8) top = r.top - h - 8;
    pop.style.left = Math.round(left) + 'px';
    pop.style.top = Math.round(top) + 'px';
  }

  function open(btn) {
    var key = btn.getAttribute('data-term'), e = G[key];
    if (!e) return;
    if (cur === btn) { close(true); return; }
    if (cur) close(false);
    ensurePop();
    if (!btn.id) btn.id = 'gl-b' + (++uid);
    pop.innerHTML = '<p class="gl-t" id="gl-pop-t">' + esc(e.t) + '</p><p class="gl-d">' + esc(e.d) + '</p>' +
      (e.more ? '<p class="gl-more"><a href="' + esc(e.more[0]) + '">' + esc(e.more[1]) + ' \u2192</a></p>' : '') +
      '<button type="button" class="gl-x" aria-label="Close definition">\u00d7</button>';
    pop.hidden = false;
    cur = btn;
    btn.setAttribute('aria-expanded', 'true');
    btn.setAttribute('aria-controls', 'gl-pop');
    place();
    pop.focus({ preventScroll: true });
  }

  function close(restore) {
    if (!cur) return;
    var b = cur;
    cur = null;
    b.setAttribute('aria-expanded', 'false');
    if (pop) pop.hidden = true;
    if (restore && b.isConnected) b.focus({ preventScroll: true });
  }

  function term(key, label, all) {
    var e = G[key];
    if (!e) return esc(label || key);
    return '<button type="button" class="gl" data-term="' + esc(key) + '" aria-expanded="false" aria-haspopup="dialog">' + esc(label || e.t) + '</button>';
  }

  var seen = {};
  // turn [data-gl] placeholders into buttons, first occurrence per page only (data-gl-all="1" forces every one)
  function enhance(root) {
    root = root || document;
    var list = root.querySelectorAll('[data-gl]');
    for (var i = 0; i < list.length; i++) {
      var el = list[i], key = el.getAttribute('data-gl');
      if (!G[key]) { el.removeAttribute('data-gl'); continue; }
      if (seen[key] && !el.hasAttribute('data-gl-all')) { el.removeAttribute('data-gl'); continue; }
      seen[key] = 1;
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'gl'; b.setAttribute('data-term', key);
      b.setAttribute('aria-expanded', 'false'); b.setAttribute('aria-haspopup', 'dialog');
      b.innerHTML = el.innerHTML;
      el.parentNode.replaceChild(b, el);
    }
    var bs = root.querySelectorAll('button.gl[data-term]');
    for (var j = 0; j < bs.length; j++) seen[bs[j].getAttribute('data-term')] = 1;
  }

  document.addEventListener('click', function (e) {
    var t = e.target;
    var b = t.closest ? t.closest('button.gl[data-term]') : null;
    if (b) { e.preventDefault(); e.stopPropagation(); open(b); return; }
    if (t.closest && t.closest('.gl-x')) { close(true); return; }
    if (cur && pop && !pop.contains(t)) close(false);
  }, true);
  document.addEventListener('keydown', function (e) {
    if ((e.key === 'Escape' || e.key === 'Esc') && cur) { e.preventDefault(); close(true); }
  });
  window.addEventListener('resize', place);
  window.addEventListener('scroll', function () { if (cur) window.requestAnimationFrame(place); }, true);

  window.GLOSSARY = G;
  window.GL = { term: term, enhance: enhance, open: open, close: close, data: G };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { enhance(document); });
  else enhance(document);
})();
