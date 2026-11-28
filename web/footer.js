/* Shared site footer (RS-01). One copy for every page.
   Usage in a page:  <footer class="site" id="site-footer"></footer>  ...  <script src="footer.js?v=20261129a"></script>
   Reads the price end date from window.MAP_DATA.meta or window.BASIS_DATA.summary.meta (never typed here).
   Works from file://. Re-renders when data scripts finish loading. */
(function () {
  'use strict';
  var REPO = 'https://github.com/harrisoncho92/ercot-basis-explorer';
  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function label(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || '');
    return m ? MON[+m[2] - 1] + ' ' + (+m[3]) + ', ' + m[1] : null;
  }
  function through() {
    var M = window.MAP_DATA, B = window.BASIS_DATA, d = null;
    if (M && M.meta && M.meta.window_operating_days) d = M.meta.window_operating_days[1];
    else if (B && B.summary && B.summary.meta && B.summary.meta.window_operating_days) d = B.summary.meta.window_operating_days[1];
    return label(d);
  }
  function render() {
    var host = document.getElementById('site-footer');
    if (!host) return;
    var t = through();
    host.innerHTML = '<div class="wrap"><p class="disclaimer">Historical public data and estimates. Not investment advice, not a forecast. ' +
      'Not affiliated with or endorsed by ERCOT or any plant owner.</p>' +
      '<p class="site-footer-links"><a href="sources.html">Sources &amp; terms</a> &middot; ' +
      '<a href="' + REPO + '">Code on GitHub</a> &middot; ' +
      '<a href="sources.html#image-credits">Image credits</a>' +
      (t ? ' &middot; Prices through ' + t : '') + '</p></div>';
  }
  render();
  document.addEventListener('DOMContentLoaded', render);
  window.addEventListener('load', render);
})();
