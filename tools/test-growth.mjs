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
  for (const options of [{ consent: 'denied' }, { privacy: { globalPrivacyControl: true } }, { privacy: { doNotTrack: '1' } }]) {
    const { cookies } = await visit('/');
    const result = await visit('/chatgpt.html', { cookies, ...options });
    assert.equal(result.first, null);
    assert.deepEqual(result.visits, []);
  }
});
