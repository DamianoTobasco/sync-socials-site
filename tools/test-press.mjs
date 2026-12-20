import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { test } from 'node:test';

const root = new URL('../', import.meta.url);
const read = file => readFileSync(new URL(file, root), 'utf8');
const press = read('press/index.html');
const canonical = 'https://sync-socials.com/press/';
const movie = '/assets/demos/week-in-chatgpt.mp4';
const captions = '/assets/demos/week-in-chatgpt.vtt';

// Read static markup without depending on the order or line breaks of attributes.
function tags(html, name) {
  return [...html.matchAll(new RegExp('<' + name + '\\b[^>]*>', 'gi'))].map(([tag]) =>
    Object.fromEntries([...tag.matchAll(/\s([\w:-]+)(?:\s*=\s*(["'])(.*?)\2)?/gs)]
      .map(([, key, , value]) => [key, value ?? true])));
}
const links = tags(press, 'a');

test('press is discoverable from the homepage, sitemap and product facts', () => {
  assert.ok(tags(read('index.html'), 'a').some(a => new URL(a.href, new URL('/', canonical)).href === canonical));
  const locations = [...read('sitemap.xml').matchAll(/<loc>\s*(\S+)\s*<\/loc>/g)];
  assert.equal(locations.filter(([, url]) => url === canonical).length, 1);
  assert.ok(read('llms.txt').includes(canonical));
});

test('press has its own canonical URL and social preview', () => {
  assert.match(press, /<title>[^<]*Sync Socials[^<]*<\/title>/i);
  assert.equal(tags(press, 'link').find(link => link.rel === 'canonical')?.href, canonical);
  const meta = Object.fromEntries(tags(press, 'meta').map(tag => [tag.property ?? tag.name, tag.content]));
  for (const key of ['description', 'og:title', 'og:description', 'og:image', 'twitter:image']) {
    assert.ok(meta[key]?.trim(), key);
  }
  assert.equal(meta['og:url'], canonical);
  assert.equal(meta['twitter:card'], 'summary_large_image');
});

test('press lists external coverage separately from the official demo without review claims', () => {
  const data = [...press.matchAll(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>(.*?)<\/script>/gs)]
    .flatMap(([, json]) => {
      const value = JSON.parse(json);
      return value['@graph'] ?? value;
    });
  const page = data.find(node => node['@type'] === 'CollectionPage');
  assert.equal(page?.mainEntity?.['@type'], 'ItemList');
  assert.equal(page.video?.['@type'], 'VideoObject');
  assert.equal(page.video.contentUrl, new URL(movie, canonical).href);
  assert.doesNotMatch(JSON.stringify(data), /"(?:Review|AggregateRating|Rating|aggregateRating|review|reviewRating)"/);
  for (const url of [
    'https://ynteractive.com/content/sync-socials-cafe-claude-draft-holiday-hours',
    'https://ynteractive.com/content/ai-tools/marketing-social#tool-sync-socials',
    'https://pickaplugin.com/p/sync-socials',
    'https://www.gatherhq.com/a2aresearch/tools/social/damianotobasco-sync-socials-agent',
  ]) {
    assert.ok(links.some(a => a.href === url), url);
    assert.ok(page.mainEntity.itemListElement.some(item => item.url === url), url);
  }
});

test('the captioned demo plays on demand and media downloads resolve to local files', () => {
  const [video] = tags(press, 'video');
  assert.ok('controls' in video);
  assert.ok(!('autoplay' in video));
  assert.equal(video.preload, 'none');
  assert.ok(video.src === movie || tags(press, 'source').some(source => source.src === movie));
  assert.ok(tags(press, 'track').some(track =>
    track.kind === 'captions' && track.srclang === 'en' && track.src === captions));
  assert.ok(links.some(a => new URL(a.href, canonical).href === 'https://sync-socials.com/demo/'));
  assert.equal(tags(press, 'button').find(b => b.id === 'share')?.['data-url'], 'https://sync-socials.com/demo/');
  const downloads = links.filter(a => 'download' in a).map(a => a.href);
  for (const file of [movie, captions, '/assets/demos/week-in-chatgpt.png', '/assets/logo.png']) {
    assert.ok(downloads.includes(file), file);
  }
  for (const src of [...downloads, video.poster, captions]) {
    const url = new URL(src, canonical);
    assert.equal(url.origin, new URL(canonical).origin);
    assert.ok(statSync(new URL('.' + url.pathname, root)).size > 0, src);
  }
});
