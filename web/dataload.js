/* Map data loader helper (RS-13). Solar loads with the page; wind is loaded only on demand.
   Page setup (instead of map_data.js, which loads both parts eagerly):
     <script src="map_data_solar.js?v=..."></script>
     <script src="dataload.js?v=..."></script>
   Then, when the Wind toggle / tech filter is first used:
     MapDataLoader.loadWind().then(function () { redraw(); }, function (e) { showError(e); });
   Events on window: "mapdata:loading" {part}, "mapdata:loaded" {part}, "mapdata:error" {part}.
   Optional status element: <span id="mapdata-status" hidden></span> gets "Loading wind data (3.5 MB)..." text.
   The wind part merges its nodes into window.MAP_DATA itself (see map_data_wind.js); this file only injects the tag.
   Injection via <script> (not fetch) so it works on file://. */
(function () {
  'use strict';
  var base = (function () {
    var s = document.currentScript;
    return s && s.src ? s.src.replace(/[^\/]*(\?.*)?$/, '') : '';
  })();
  var q = (function () {
    var s = document.currentScript;
    return s && s.src && s.src.indexOf('?') >= 0 ? s.src.slice(s.src.indexOf('?')) : '';
  })();
  var parts = {};
  function status(msg) {
    var el = document.getElementById('mapdata-status');
    if (!el) return;
    el.textContent = msg || '';
    el.hidden = !msg;
  }
  function emit(name, part) {
    try { window.dispatchEvent(new CustomEvent(name, { detail: { part: part } })); } catch (e) { /* old browser */ }
  }
  function load(part, label) {
    if (parts[part]) return parts[part];
    var M = window.MAP_DATA;
    if (M && M.meta && (M.meta.parts || []).some(function (p) { return String(p.tech || p.name || p).toLowerCase().indexOf(part) >= 0; })) {
      parts[part] = Promise.resolve(M);
      return parts[part];
    }
    parts[part] = new Promise(function (resolve, reject) {
      var before = window.MAP_DATA ? Object.keys(window.MAP_DATA.nodes || {}).length : 0;
      var el = document.createElement('script');
      el.src = base + 'map_data_' + part + '.js' + q;
      status('Loading ' + label + ' data...');
      emit('mapdata:loading', part);
      el.onload = function () {
        status('');
        var after = window.MAP_DATA ? Object.keys(window.MAP_DATA.nodes || {}).length : 0;
        if (after <= before) { parts[part] = null; emit('mapdata:error', part); reject(new Error(label + ' data loaded but added no nodes')); return; }
        emit('mapdata:loaded', part);
        resolve(window.MAP_DATA);
      };
      el.onerror = function () {
        parts[part] = null; // allow retry
        status(label + ' data failed to load. Try again.');
        emit('mapdata:error', part);
        reject(new Error('could not load map_data_' + part + '.js'));
      };
      document.head.appendChild(el);
    });
    return parts[part];
  }
  window.MapDataLoader = {
    loadWind: function () { return load('wind', 'wind'); },
    hasWind: function () {
      var N = window.MAP_DATA && window.MAP_DATA.nodes || {};
      for (var k in N) if (N[k] && (N[k].tech === 'wind' || N[k].tech === 'both')) return true;
      return false;
    }
  };
})();
