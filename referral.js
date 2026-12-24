// Partner credit is independent of optional campaign analytics. No network requests.
(() => {
  'use strict';
  const key = 'ss_ref';
  const names = ['ref', 'via', 'ref_code'];
  const params = new URLSearchParams(location.search);
  const valid = value => /^[a-zA-Z0-9_-]{1,40}$/.test(value || '') ? value : null;
  const incoming = valid(names.map(name => params.get(name)?.trim()).find(Boolean));

  // The app reads this first-party cookie at workspace creation, including when
  // the browser returns from a ChatGPT or Claude connection without a query.
  const shared = location.protocol === 'https:' &&
    ['sync-socials.com', 'www.sync-socials.com'].includes(location.hostname);
  function readCookie() {
    try {
      const pair = document.cookie.split(';').map(s => s.trim()).find(s => s.startsWith(key + '='));
      return valid(pair?.slice(key.length + 1));
    } catch { return null; }
  }
  function readLocal() {
    try { return valid(localStorage.getItem(key)); } catch { return null; }
  }
  const partner = incoming || readCookie() || readLocal();
  if (!partner) return;

  if (incoming) {
    try { localStorage.setItem(key, incoming); } catch { /* Direct links still work. */ }
    if (shared) {
      // Matches the browser scope and lifetime used by the app's signup proxy.
      try {
        document.cookie = key + '=' + incoming.toUpperCase() +
          '; Domain=sync-socials.com; Path=/; Max-Age=34560000; SameSite=Lax; Secure';
      } catch { /* Fall back to the URL or local storage. */ }
    }
  }
  const noStorage = readCookie()?.toUpperCase() !== partner.toUpperCase() && readLocal() !== partner;

  function addPartner(link, attribute) {
    const raw = link.getAttribute(attribute);
    if (!raw) return;
    let url;
    try { url = new URL(raw, location.href); } catch { return; }
    const app = url.origin === 'https://app.sync-socials.com' && ['/login', '/app'].includes(url.pathname);
    // Allow the demo to hand off to the preview even if storage is blocked.
    const fallback = noStorage && url.origin === location.origin &&
      (url.pathname.startsWith('/free-tools/') || ['/', '/chatgpt.html', '/claude.html'].includes(url.pathname));
    if ((!app && !fallback) || names.some(name => url.searchParams.has(name))) return;
    url.searchParams.set('ref', partner);
    link.setAttribute(attribute, url.href);
  }
  document.querySelectorAll('a[href]').forEach(link => {
    addPartner(link, 'href');
    if (link.hasAttribute('data-monthly')) addPartner(link, 'data-monthly');
    if (link.hasAttribute('data-yearly')) addPartner(link, 'data-yearly');
  });
})();
