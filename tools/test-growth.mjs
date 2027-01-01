// Run with node --test tools/test-growth.mjs. No network or real cookies.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';

const script = readFileSync(new URL('../growth.js', import.meta.url), 'utf8');
const acquisition = 'ss_growth_acquisition';
async function visit(path, { consent = 'granted', privacy = {}, cookies = new Map(), referrer = '' } = {}) {
  if (consent) cookies.set('ss_growth_consent', consent);
  const visits = [];
  const document = {
    referrer,
    querySelector: selector => selector === '[data-analytics-privacy-link]' ? { addEventListener() {} } : null,
    get cookie() { return [...cookies].map(([key, val]) => key + '=' + val).join('; '); },
    set cookie(value) {
      const [key, val] = value.split(';')[0].split('=');
      if (!val) cookies.delete(key);
      else cookies.set(key, val);
    },
  };
  runInNewContext(script, {
    location: new URL(path, 'https://sync-socials.com'), document, navigator: privacy,
    URL, URLSearchParams, crypto, window: { addEventListener() {} }, setTimeout() {},
    async fetch(url, init) {
      if (url.endsWith('/config')) return { ok: true, json: async () => ({ enabled: true }) };
      visits.push(JSON.parse(init.body));
    },
  });
  await new Promise(resolve => setImmediate(resolve));
  const first = JSON.parse(decodeURIComponent(cookies.get(acquisition) || 'null'));
  return { first, cookies, visits };
}

test('only approved marketing pages get a content label, without paths or fragments', async () => {
  const { first, visits } = await visit('/chatgpt.html#private', { referrer: 'https://www.google.com/search?q=private' });
  assert.equal(first.source, 'www.google.com');
  assert.equal(first.content, 'entry.chatgpt');
  assert.equal(visits[0].content, first.content);
  assert.doesNotMatch(JSON.stringify({ first, visits }), /private|\.html/);
  for (const path of ['/unknown', '/data-deletion.html', 'https://app.sync-socials.com/chatgpt.html']) {
    assert.equal((await visit(path)).first.content, null);
  }
  assert.deepEqual((await visit('/app/settings')).visits, []);
});

test('only a lone AI source can accompany an entry label', async () => {
  const { first } = await visit('https://www.sync-socials.com/help/?utm_source=chatgpt.com');
  assert.equal(first.source, 'chatgpt.com');
  assert.equal(first.content, 'entry.help');
  for (const query of ['utm_source=partner', 'utm_source=chatgpt.com&utm_source=claude', 'utm_source=claude&utm_medium=paid', 'ref=xyz', 'fbclid=123', 'unknown=abc']) {
    assert.equal((await visit('/?' + query)).first.content, null, query);
  }
});

test('fixed blog labels match the published sitemap and the 80-character reporting limit', async () => {
  const sitemap = readFileSync(new URL('../sitemap.xml', import.meta.url), 'utf8');
  const pages = [...sitemap.matchAll(/<loc>https:\/\/sync-socials\.com(\/blog\/(?:([a-z0-9-]+)\/)?)<\/loc>/g)];
  assert.ok(pages.length >= 3);
  const paths = [];
  for (const [, path, slug] of pages) {
    const expected = slug ? 'entry.blog.' + slug : 'entry.blog';
    assert.ok(expected.length <= 80, expected);
    for (const url of [path, path + 'index.html']) {
      paths.push(url);
      const { first, visits } = await visit(url + '?utm_source=chatgpt.com#private');
      assert.equal(first.content, expected, url);
      assert.equal(first.source, 'chatgpt.com');
      assert.equal(visits[0].content, expected);
      assert.doesNotMatch(JSON.stringify({ first, visits }), /private|\/blog\/|index\.html/);
    }
  }
  const entries = [...script.matchAll(/\['(\/blog\/[^']*)',/g)].map(m => m[1]);
  assert.deepEqual(entries.sort(), paths.sort());
});

test('blog attribution never infers unknown paths or displaces a campaign or first touch', async () => {
  for (const path of ['/blog/unpublished-preview/', '/blog/private/123/', '/blog/?token=private', '/blog/?ref=partner']) {
    const { first, visits } = await visit(path);
    assert.equal(first.content, null);
    assert.doesNotMatch(JSON.stringify({ first, visits }), /unpublished-preview|private/);
  }
  const paid = await visit('/blog/?utm_content=campaign-4&ref=partner');
  assert.equal(paid.first.content, 'campaign-4');
  assert.equal(paid.first.referral, 'partner');
  const next = await visit('/blog/claude-holiday-hours/', { cookies: paid.cookies });
  assert.deepEqual(next.first, paid.first);
  assert.equal(next.visits[0].content, 'entry.blog.claude-holiday-hours');
});

test('campaigns and consented first touches survive subsequent visits', async () => {
  const paid = await visit('/?utm_source=meta&utm_campaign=summer&utm_medium=cpc&utm_content=ad-2&ref=partner');
  assert.equal(paid.first.content, 'ad-2');
  assert.equal(paid.first.referral, 'partner');
  const again = await visit('/claude.html', { cookies: paid.cookies });
  assert.deepEqual(again.first, paid.first);
  const organic = await visit('/instagram-scheduler.html');
  const next = await visit('/', { cookies: organic.cookies });
  assert.equal(next.first.content, 'entry.instagram');
  assert.equal(next.visits[0].content, 'entry.home');
});

test('no entry attribution without consent, after withdrawal, or under GPC or DNT', async () => {
  assert.deepEqual((await visit('/', { consent: null })).visits, []);
  assert.deepEqual((await visit('/blog/', { consent: null })).visits, []);
  for (const options of [{ consent: 'denied' }, { privacy: { globalPrivacyControl: true } }, { privacy: { doNotTrack: '1' } }]) {
    const { cookies } = await visit('/');
    for (const path of ['/chatgpt.html', '/blog/chatgpt-linkedin-week/']) {
      const result = await visit(path, { cookies: new Map(cookies), ...options });
      assert.equal(result.first, null);
      assert.deepEqual(result.visits, []);
    }
  }
});

test('tool and demo entry labels respect consent and omit private inputs', async () => {
  for(const [path, label] of [['/free-tools/','tools'],['/demo/','demo'],...['post-preview','video-checker','bio-generator','transcript-to-posts','instagram-caption-generator','content-calendar','tiktok-hook-generator'].map(slug=>['/free-tools/'+slug+'/',slug])]){
    const { first, visits }=await visit(path+'#private');
    assert.equal((await visit(path+'?caption=private')).first.content,null);
    assert.equal(first.content,'entry.'+label);
    assert.doesNotMatch(JSON.stringify({ first, visits }), /private|caption=/);
    assert.equal((await visit(path+'index.html')).first.content,'entry.'+label);
    assert.equal((await visit(path,{consent:'denied'})).first,null);
  }
});

const siteScript = readFileSync(new URL('../script.js', import.meta.url), 'utf8');
const adsKey = 'ss_meta_consent';

function pixelPage({ saved, persistence, privacy = {}, search = '' } = {}) {
  const appended = [], attempts = [], requests = [];
  const shared = new Map(), host = new Map(), writes = [], scripts = [];
  if (saved) shared.set(adsKey, saved);
  const timers = new Map(), listeners = new Map(), labels = new Map();
  const window = {
    addEventListener(type, callback) { listeners.set(type, callback); },
    dispatchEvent(event) { listeners.get(event.type)?.(event); },
    setTimeout(callback, delay) { timers.set(callback, delay); return callback; },
    clearTimeout(callback) { timers.delete(callback); },
  };
  function element(tag) {
    return {
      tag, style: {}, classList: { toggle() {} }, append() {}, remove() {}, querySelectorAll: () => [],
      setAttribute(key, value) { if (key === 'aria-label') labels.set(value, this); },
      addEventListener(type, callback) { this[type] = callback; },
    };
  }
  const document = {
    body: { ...element(), append(...nodes) { appended.push(...nodes); } }, createElement: element, querySelectorAll: () => [],
    getElementById: id => id === 'year' ? element() : null,
    querySelector: selector => ['.site-header', '.nav-toggle', '.mobile-menu', 'script[src*="growth.js"][data-ads="meta"]'].includes(selector) ? element() : null,
    getElementsByTagName: () => [{ parentNode: { insertBefore(node) { scripts.push(node); } } }],
    get cookie() {
      if (persistence === 'unreadable') throw new Error('Cookies unavailable');
      return [...shared, ...host].map(([key, value]) => key + '=' + value).join('; ');
    },
    set cookie(raw) {
      attempts.push(raw);
      if (persistence === 'blocked') throw new Error('Storage blocked');
      const [key, value] = raw.split(';')[0].split('=');
      if (key === adsKey && persistence === 'ignored') return;
      if (key === adsKey && persistence === 'throws') throw new Error('Consent write blocked');
      const jar = /; domain=sync-socials\.com/i.test(raw) ? shared : host;
      if (/; max-age=0(?:;|$)/i.test(raw) && /; path=\/(?:;|$)/i.test(raw)) jar.delete(key);
      else jar.set(key, value);
      writes.push(raw);
    },
  };
  const context = {
    window, document, location: new URL('https://www.sync-socials.com/' + search), navigator: privacy,
    URL, URLSearchParams, CustomEvent, setTimeout: window.setTimeout, clearTimeout: window.clearTimeout,
    async fetch(url) { requests.push(url); return { ok: false }; },
  };
  runInNewContext(siteScript, context);
  runInNewContext(script, context);
  function openSettings() {
    labels.clear();
    window.syncSocialsGrowth.settings();
    return labels;
  }
  return {
    shared, host, writes, scripts, timers, openSettings, appended, attempts, requests, labels,
    loadPixel() { scripts[0].onload?.(); },
    commands: () => Array.from(window.fbq?.queue || [], args => Array.from(args)),
    choose(caption) {
      openSettings().get(caption + ' advertising cookies').click();
    },
    attributionTimer: () => [...timers.keys()].find(callback => timers.get(callback) === 1200),
  };
}


test('privacy signals and blocked storage still allow advertising withdrawal', () => {
  for (const privacy of [{ globalPrivacyControl: true }, { doNotTrack: '1' }]) {
    const page = pixelPage({ saved: 'granted', privacy, persistence: 'blocked' });
    const button = page.appended.find(node => node.textContent === 'Cookie preferences');
    assert.ok(button);
    button.click();
    page.labels.get('Decline advertising cookies').click();
    assert.deepEqual(page.commands().at(-1), ['consent', 'revoke']);
    for (const name of ['ss_growth_acquisition', 'ss_growth_day']) {
      const clears = page.attempts.filter(raw => raw.startsWith(name + '=; Max-Age=0;'));
      assert.equal(clears.length, 2);
      assert.equal(clears.filter(raw => raw.includes('Domain=sync-socials.com')).length, 1);
    }
    assert.deepEqual(page.requests, []);
  }
});

test('the support widget can find the advertising panel by its privacy label', () => {
  assert.equal(pixelPage().openSettings().get('Site analytics privacy')?.tag, 'aside');
});

test('fresh and saved grants send one PageView only when the Pixel loads', () => {
  for (const saved of [undefined, 'granted']) {
    const page = pixelPage({ saved });
    if (!saved) page.choose('Allow');
    page.choose('Allow');
    assert.equal(page.scripts.length, 1);
    assert.deepEqual(page.commands().map(([command]) => command), ['init']);
    page.loadPixel();
    page.loadPixel();
    assert.deepEqual(page.commands().slice(1), [['track', 'PageView']]);
  }
});

test('rapid withdrawal and re-grant cannot revive a pending PageView', () => {
  const page = pixelPage();
  page.choose('Allow');
  page.choose('Decline');
  page.choose('Allow');
  page.loadPixel();
  assert.equal(page.scripts.length, 1);
  assert.deepEqual(page.commands().slice(1), [['consent', 'revoke']]);
});

for (const [source, persistence] of [['saved'], ['fresh'], ['saved', 'ignored'], ['saved', 'throws']]) {
  test(`refusal after a ${source} grant stops attribution even if the callback runs (consent write ${persistence || 'succeeds'})`, () => {
    const page = pixelPage({ saved: source === 'saved' ? 'granted' : undefined, persistence });
    if (source === 'fresh') page.choose('Allow');
    const timer = page.attributionTimer();
    assert.ok(timer);
    for (const jar of [page.shared, page.host]) {
      jar.set('ss_fbp', 'old');
      jar.set('ss_fbc', 'old');
    }
    page.host.set('_fbp', 'late-p');
    page.host.set('_fbc', 'late-c');
    page.choose('Decline');
    assert.equal(page.shared.get(adsKey), persistence ? 'granted' : 'denied');
    assert.equal(page.attributionTimer(), undefined);
    page.loadPixel();
    assert.equal(page.commands()[0][0], 'init');
    assert.deepEqual(page.commands().slice(1), [['consent', 'revoke']]);
    for (const jar of [page.shared, page.host]) {
      assert.ok(!jar.has('ss_fbp') && !jar.has('ss_fbc'));
    }
    assert.equal(page.host.get('_fbp'), 'late-p');
    assert.equal(page.host.get('_fbc'), 'late-c');
    page.writes.length = 0;
    timer(); // Simulate work already taken off the timer queue.
    assert.deepEqual(page.writes, []);
  });
}

test('no Pixel load or attribution without a readable, persisted advertising grant', () => {
  for (const options of [{}, { saved: 'denied' }, { saved: '%xx' }, { saved: 'granted', persistence: 'unreadable' },
    { persistence: 'ignored' }, { persistence: 'throws' }]) {
    const page = pixelPage({ ...options, search: '?fbclid=example' });
    if (['ignored', 'throws'].includes(options.persistence)) page.choose('Allow');
    assert.equal(page.scripts.length, 0);
    assert.deepEqual(page.commands(), []);
    assert.equal(page.attributionTimer(), undefined);
    assert.ok(!page.shared.has('ss_fbc'));
  }
});

test('Allow keeps immediate and delayed attribution while consent is current', () => {
  const page = pixelPage({ search: '?fbclid=example' });
  page.host.set('_fbp', 'first');
  page.choose('Allow');
  assert.equal(page.scripts.length, 1);
  assert.equal(page.shared.get('ss_fbp'), 'first');
  assert.match(page.shared.get('ss_fbc'), /^fb\.1\.\d+\.example$/);
  page.host.set('_fbp', 'later');
  page.host.set('_fbc', 'late-click');
  page.attributionTimer()();
  assert.equal(page.shared.get('ss_fbp'), 'later');
  assert.equal(page.shared.get('ss_fbc'), 'late-click');
});

test('Pixel load and delayed attribution recheck the cookie even without a local decision', () => {
  const page = pixelPage({ saved: 'granted', search: '?fbclid=example' });
  page.shared.delete(adsKey);
  page.host.set('_fbp', 'late');
  page.writes.length = 0;
  page.loadPixel();
  assert.deepEqual(page.commands().map(([command]) => command), ['init']);
  page.attributionTimer()();
  assert.deepEqual(page.writes, []);
});

test('re-grant waits for navigation and never replays PageView or stale work', () => {
  for (const saved of [undefined, 'granted']) {
    const page = pixelPage({ saved, privacy: { globalPrivacyControl: true } });
    const timer = page.attributionTimer();
    if (saved) page.loadPixel();
    page.choose('Decline');
    page.choose('Allow');
    assert.equal(page.shared.get(adsKey), 'granted');
    page.host.set('_fbp', 'late');
    timer?.();
    assert.ok(!page.shared.has('ss_fbp'));
    assert.equal(page.scripts.length, saved ? 1 : 0);
    assert.deepEqual(page.commands().slice(1), saved ? [['track', 'PageView'], ['consent', 'revoke']] : []);
    const next = pixelPage({ saved: page.shared.get(adsKey) });
    assert.equal(next.scripts.length, 1);
    next.loadPixel();
    assert.deepEqual(next.commands()[1], ['track', 'PageView']);
  }
});
