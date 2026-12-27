#!/usr/bin/env node
// node tools/check-blog.mjs [slug]  —  BLOG_SHOTS optionally names a screenshot directory.
// For a worktree without the sibling app, set PLAYWRIGHT_PATH to its Playwright package.
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = realpathSync(fileURLToPath(new URL('../', import.meta.url)));
const site = 'https://sync-socials.com';
const { BLOG_SHOTS, PLAYWRIGHT_PATH } = process.env;
const slug = process.argv[2];
assert(process.argv.length <= 3 && (slug === undefined || /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)),
  'Usage: node tools/check-blog.mjs [slug]');
const guides = (slug ? [slug] : readdirSync(join(root, 'blog')).filter(name =>
  existsSync(join(root, 'blog', name, 'index.html')))).map(name => '/blog/' + name + '/');
assert(guides.length, 'No guides found');
const sitemap = readFileSync(join(root, 'sitemap.xml'), 'utf8');
const { chromium } = createRequire(import.meta.url)(resolve(PLAYWRIGHT_PATH || join(root, '../social-posting-saas/node_modules/playwright')));
if (BLOG_SHOTS) mkdirSync(BLOG_SHOTS, { recursive: true });

function localFile(url) {
  assert.equal(url.origin, site);
  const path = join(root, decodeURIComponent(url.pathname));
  const file = realpathSync(statSync(path).isDirectory() ? join(path, 'index.html') : path);
  assert(file.startsWith(root + sep), 'Path outside the site');
  return file;
}

const checked = new Set();
function checkLinks(links) {
  for (const href of links) {
    const url = new URL(href);
    if (url.origin !== site || checked.has(href)) continue;
    const file = localFile(url);
    if (url.hash) {
      const id = decodeURIComponent(url.hash.slice(1));
      const html = readFileSync(file, 'utf8');
      assert(html.includes('id="' + id + '"') || html.includes("id='" + id + "'"), 'Broken anchor ' + href);
    }
    checked.add(href);
  }
}

async function checkDocument(page, canonical, article) {
  await page.locator('.nav .eclipse-toggle[role=switch]').waitFor();
  const { links, share } = await page.evaluate(async ({ canonical, article }) => {
    const check = (ok, detail) => { if (!ok) throw Error(detail); };
    const all = selector => [...document.querySelectorAll(selector)];
    const meta = key => document.querySelector('meta[name="' + key + '"],meta[property="' + key + '"]')?.content;
    const schema = all('script[type="application/ld+json"]').flatMap(el => {
      const data = JSON.parse(el.textContent);
      return data['@graph'] || data;
    });
    check(document.title && meta('description') && !/noindex/i.test(meta('robots')), 'Missing metadata or noindex');
    check(document.querySelector('link[rel="canonical"]')?.href === canonical && meta('og:url') === canonical, 'Wrong canonical');
    check(schema.some(s => s.url === canonical && s['@type'] === (article ? 'BlogPosting' : 'Blog')), 'Wrong schema');
    check(meta('og:title') && meta('og:description') && meta('og:image:alt') &&
      meta('twitter:image') === meta('og:image') && meta('twitter:card') === 'summary_large_image', 'Incomplete share data');
    const share = new Image();
    share.src = meta('og:image');
    await share.decode();
    check(share.naturalWidth === 1200 && share.naturalHeight === 630, 'Expected a 1200 × 630 share image');
    check(all('h1').length === 1 && document.querySelector('main h2') &&
      all('h1,h2,h3').every(el => el.textContent.trim()), 'Check page headings');
    check(all('[id]').length === new Set(all('[id]').map(el => el.id)).size, 'Duplicate ID');
    const cover = document.querySelector('.panorama img');
    await Promise.all([...document.images].map(img => {
      check(img.hasAttribute('alt'), 'Missing alt on ' + img.src);
      img.loading = 'eager';
      return img.decode();
    }));
    check(cover && cover.naturalWidth >= 1200 && cover.naturalHeight >= 630, 'Missing or undersized cover');
    await document.fonts.ready;
    check(document.documentElement.scrollWidth <= innerWidth + 1, 'Page scrolls horizontally');
    const toggle = document.querySelector('.nav .eclipse-toggle');
    check(toggle.getAttribute('aria-checked') === String(document.documentElement.dataset.theme === 'dark'),
      'Incorrect theme switch state');
    // The decorative glow extends beyond the control. Measure text and control boxes
    // separately, after checking page overflow above with the glow visible.
    const glow = toggle.querySelector('canvas.eclipse-sky');
    check(glow?.offsetWidth >= toggle.offsetWidth, 'Missing eclipse');
    glow.hidden = true;
    for (const el of all('h1,h2,h3,p,blockquote,nav,button,.actions')) {
      const rect = el.getBoundingClientRect();
      if (!rect.width) continue;
      check(rect.left >= -1 && rect.right <= innerWidth + 1 && el.scrollWidth <= el.clientWidth + 2,
        'Overflow in ' + el.outerHTML.slice(0, 100));
    }
    glow.hidden = false;
    return { links: all('a[href]').map(a => a.href), share: share.src };
  }, { canonical, article });
  checkLinks(links);
  assert.equal(readFileSync(localFile(new URL(share))).readUInt16BE(0), 0xffd8, 'Share image must be JPEG');
  if (!article) for (const path of guides) assert(links.includes(site + path), 'Guide missing on blog: ' + path);
}

async function checkCopy(page, button, text) {
  assert(text.trim(), 'Empty copy target');
  await page.evaluate(() => { window.copied = null; });
  await button.click();
  assert.equal(await page.evaluate(() => window.copied), text);
}

async function checkControls(page, canonical, article) {
  const summary = page.locator('.guides summary');
  const menu = page.locator('.guides .menu');
  await summary.press('Enter');
  const box = await menu.boundingBox();
  assert(box && box.x >= 0 && box.x + box.width <= page.viewportSize().width, 'Guides menu offscreen');
  await page.keyboard.press('Tab');
  assert(await menu.locator('a:focus').count(), 'Cannot tab into Guides');
  await page.keyboard.press('Escape');
  assert(await menu.isHidden() && await summary.evaluate(el => el === document.activeElement), 'Escape did not restore focus');
  if (article) {
    const sections = await page.locator('.rail a').all();
    assert(sections.length, 'Missing article navigation');
    for (const link of sections) {
      const hash = await link.getAttribute('href');
      await link.click();
      assert.equal(new URL(page.url()).hash, hash);
      const bounds = await page.locator(hash).boundingBox();
      const bar = await page.locator('.site-header').boundingBox();
      assert(bounds.y >= bar.y + bar.height - 1 && bounds.y < page.viewportSize().height, 'Hidden heading ' + hash);
    }
    await checkCopy(page, page.locator('.copy-link'), canonical);
  }
  for (const prompt of await page.locator('.prompt').all()) {
    await checkCopy(page, prompt.locator('button'), await prompt.locator('blockquote').innerText());
  }
}

const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
  for (const colorScheme of ['light', 'dark']) {
    const errors = [];
    const context = await browser.newContext({ offline: true, serviceWorkers: 'block', colorScheme, reducedMotion: 'reduce' });
    // Serve every request directly from the checkout. No HTTP server, live analytics or system clipboard.
    await context.addCookies([{ url: site, name: 'ss_growth_consent', value: 'denied' }]);
    await context.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.pathname.endsWith('/growth/config')) {
        return route.fulfill({ headers: { 'Access-Control-Allow-Origin': site }, json: { enabled: true } });
      }
      if (url.pathname.endsWith('/growth/visit')) errors.push('Analytics attempted despite denied consent');
      if (url.origin !== site || route.request().method() !== 'GET') return route.abort();
      try { return route.fulfill({ path: localFile(url) }); }
      catch { return route.fulfill({ status: 404, body: 'Missing local file' }); }
    });
    await context.addInitScript(() => {
      Object.defineProperty(navigator, 'clipboard', { value: { async writeText(text) { window.copied = text; } } });
    });
    const page = await context.newPage();
    page.setDefaultTimeout(5000);
    page.on('pageerror', err => errors.push(err.message));
    page.on('response', res => { if (res.status() >= 400) errors.push(res.url()); });
    for (const path of ['/blog/', ...guides]) {
      const canonical = site + path;
      assert(sitemap.includes('<loc>' + canonical + '</loc>'), 'Missing sitemap entry ' + canonical);
      for (const width of [320, 390, 1440]) {
        console.log(path, colorScheme, width);
        await page.setViewportSize({ width, height: width < 600 ? 844 : 960 });
        await page.goto(canonical);
        assert.equal(await page.locator('html').getAttribute('data-theme'), colorScheme);
        await checkDocument(page, canonical, path !== '/blog/');
        if (BLOG_SHOTS) {
          const name = path.split('/').at(-2);
          await page.screenshot({ path: join(BLOG_SHOTS, name + '-' + colorScheme + '-' + width + '.png'), fullPage: true });
        }
        await checkControls(page, canonical, path !== '/blog/');
        assert.deepEqual(errors, []);
      }
    }
    await context.close();
  }
  console.log('Blog checks passed. Guides checked', guides.length, '· Local links', checked.size);
} finally {
  await browser.close();
}
