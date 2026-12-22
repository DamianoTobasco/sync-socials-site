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
