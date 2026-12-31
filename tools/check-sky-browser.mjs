// Run with Node and Playwright. Serve the homepage locally without any network access.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {existsSync} from 'node:fs';

const root = fileURLToPath(new URL('../', import.meta.url));
const require = createRequire(import.meta.url);
const {chromium} = require(require.resolve('playwright', {paths:[root, root+'../social-posting-saas']}));
const browser = await chromium.launch();
const site = 'https://sync-socials.com';

async function check(viewport, reducedMotion, fallback = false) {
  const page = await browser.newPage({viewport, reducedMotion});
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    const file = root + (url.pathname.slice(1) || 'index.html');
    if (url.origin !== site || route.request().method() !== 'GET' || !existsSync(file)) return route.abort();
    return route.fulfill({path:file});
  });
  await page.addInitScript(fallback => {
    if (fallback) delete window.IntersectionObserver;
    // A moon by itself isn't a finished night scene. Count cloud draws too.
    window.cloudDraws = 0;
    const draw = CanvasRenderingContext2D.prototype.drawImage;
    CanvasRenderingContext2D.prototype.drawImage = function (...args) {
      if (this.canvas.classList?.contains('sky-canvas--night')) window.cloudDraws++;
      return draw.apply(this, args);
    };
  }, fallback);
  await page.goto(site + '/');
  const frames = n => page.evaluate(n => new Promise(resolve => {
    function frame() { if (--n) requestAnimationFrame(frame); else resolve(); }
    requestAnimationFrame(frame);
  }), n);
  const sizes = () => page.locator('[data-sky] .sky-canvas').evaluateAll(canvases => canvases.map(c => c.width));
  const clouds = () => page.evaluate(() => window.cloudDraws);
  const jump = selector => page.locator(selector).evaluate(el => el.scrollIntoView({behavior:'instant', block:'center'}));
  await frames(3);
  if (!fallback) {
    await page.setViewportSize({...viewport, height:viewport.height - 70});
    await page.evaluate(() => document.documentElement.dataset.theme = 'dark');
    await frames(3);
    assert.deepEqual(await sizes(), [300, 300], 'unseen panels should still have the default canvas size');
    assert.equal(await clouds(), 0);
    await jump('.sky-canvas--stars');
    await frames(3);
    const [stars, night] = await sizes();
    assert.ok(stars > 300 && night === 300);
    await jump('.sky-canvas--night');
    if (reducedMotion === 'no-preference') {
      await frames(2);
      await page.emulateMedia({reducedMotion:'reduce'});
    }
  }
  await page.waitForFunction(() => window.cloudDraws > 0);
  await frames(3);
  const still = await clouds();
  await frames(3);
  assert.equal(await clouds(), still, 'reduced motion should stop after painting');
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.waitForFunction(before => window.cloudDraws > before, still);
  assert.deepEqual(errors, []);
  await page.close();
}

try {
  await check({width:390, height:844}, 'reduce');
  await check({width:1440, height:900}, 'no-preference');
  await check({width:390, height:844}, 'reduce', true);
  console.log('PASS: deferred sky panels, direct jumps, motion changes, observer fallback');
} finally {
  await browser.close();
}
