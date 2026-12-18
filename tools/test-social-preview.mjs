import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';

const root = new URL('../', import.meta.url);
const preview = 'https://sync-socials.com/assets/og-home-v4.png';

test('the homepage card is a 1200 × 630 PNG below 1 MB', () => {
  const png = readFileSync(new URL('.' + new URL(preview).pathname, root));
  assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
  assert.equal(png.readUInt32BE(16), 1200);
  assert.equal(png.readUInt32BE(20), 630);
  assert.ok(png.length < 1_000_000);
});

const pages = [
  'index.html',
  ...readdirSync(root).filter(file => file.endsWith('-scheduler.html')),
  ...readdirSync(new URL('help/', root)).filter(file => file.endsWith('.html')).map(file => 'help/' + file),
];

for (const file of pages) {
  test(file + ' shares the same card in Open Graph, X and structured data', () => {
    const html = readFileSync(new URL(file, root), 'utf8');
    const tags = [...html.matchAll(/<meta (?:name|property)="([^"]+)" content="([^"]+)"/g)];
    function meta(key) {
      const matches = tags.filter(tag => tag[1] === key);
      assert.equal(matches.length, 1, key);
      return matches[0][2];
    }
    assert.equal(meta('twitter:card'), 'summary_large_image');
    for (const field of ['og:image', 'og:image:secure_url', 'twitter:image']) {
      assert.equal(meta(field), preview, field);
    }
    assert.equal(meta('og:image:type'), 'image/png');
    assert.equal(meta('og:image:width'), '1200');
    assert.equal(meta('og:image:height'), '630');
    assert.equal(meta('twitter:image:alt'), meta('og:image:alt'));
    const json = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1];
    const graph = JSON.parse(json)['@graph'];
    const image = graph.find(node => node['@type'] === 'ImageObject' && node['@id'] === meta('og:url') + '#primaryimage');
    assert.equal(image.url, preview);
    assert.equal(image.contentUrl, preview);
    assert.equal(image.caption, meta('og:image:alt'));
    assert.equal(image.width, 1200);
    assert.equal(image.height, 630);
  });
}
