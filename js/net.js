/* Network helper: try a direct fetch first; if the browser blocks it (CORS or mixed origin),
   retry through the tiny local proxy in server.py (only available when started with start.bat). */
(function (global) {
'use strict';
let proxyOK = null;
async function hasProxy() {
  if (proxyOK !== null) return proxyOK;
  try { const r = await fetch('__ping', { cache: 'no-store' }); proxyOK = r.ok && (await r.text()).trim() === 's2v'; }
  catch (e) { proxyOK = false; }
  return proxyOK;
}
async function smartFetch(url, opts = {}) {
  try { return await fetch(url, opts); }
  catch (e) {
    if (e && (e.name === 'AbortError' || e.name === 'TimeoutError')) throw e;
    if (await hasProxy()) {
      const r = await fetch('__proxy?u=' + encodeURIComponent(url), opts);
      if (r.status === 502 && r.headers.get('x-s2v-proxy-error')) throw new Error(r.headers.get('x-s2v-proxy-error'));
      return r;
    }
    throw e;
  }
}
global.Net = { smartFetch, hasProxy };
})(window);
