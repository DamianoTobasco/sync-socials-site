// Run with Node and Playwright. Use production origins to exercise cookie scope,
// but serve only local files and an inert app callback. No live requests.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {existsSync} from 'node:fs';

const require = createRequire(import.meta.url);
const root = fileURLToPath(new URL('../', import.meta.url));
const {chromium} = require(require.resolve('playwright', {paths:[root, root+'../social-posting-saas']}));
const browser = await chromium.launch();
const site = 'https://sync-socials.com';
const app = 'https://app.sync-socials.com';
const partner = 'Creator_One-9';
const errors = [];

async function setup({blocked = false} = {}) {
  const page = await browser.newPage({reducedMotion:'reduce', viewport:{width:390,height:844}});
  page.setDefaultTimeout(4500);
  page.on('pageerror', error => errors.push(error.message));
  await page.context().addCookies([{url:site,name:'ss_growth_consent',value:'denied'}]);
  await page.addInitScript(blocked => {
    if (blocked) {
      Object.defineProperty(window,'localStorage',{get(){throw Error('blocked');}});
      Object.defineProperty(document,'cookie',{get(){return '';},set(){}});
    }
    Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{window.copied = text;}}});
  }, blocked);
  await page.context().route('**/*', async route => {
    const req = route.request(), url = new URL(req.url());
    if (req.method() !== 'GET') errors.push(req.method() + ' ' + url.origin);
    if (url.origin === app && url.pathname === '/oauth/consent') {
      const cookies = await req.headerValue('cookie');
      return route.fulfill({contentType:'text/plain',body:cookies || ''});
    }
    if (url.origin !== site || !['document','script','stylesheet','image'].includes(req.resourceType())) return route.abort();
    const file = root + url.pathname.slice(1) + (url.pathname.endsWith('/') ? 'index.html':'');
    return existsSync(file) ? route.fulfill({path:file}) : route.abort();
  });
  return page;
}

function checkEditor(href, code) {
  const url = new URL(href);
  assert.equal(url.origin + url.pathname, app + '/login');
  assert.equal(url.searchParams.get('mode'), 'signup');
  assert.equal(url.searchParams.get('next'), '/app/create');
  assert.equal(url.searchParams.get('ref')?.toUpperCase(), code?.toUpperCase());
  assert.deepEqual([...url.searchParams.keys()].sort(), code ? ['mode','next','ref'] : ['mode','next']);
}
async function demoToPreview(blocked) {
  const page = await setup({blocked});
  await page.goto(site+'/demo/?ref='+partner+'&utm_content=review&private=omit#shorts');
  checkEditor(await page.locator('.intro .btn-primary').getAttribute('href'), partner);
  const chatGPT = new URL(await page.getByRole('link',{name:'Open in ChatGPT'}).getAttribute('href'));
  assert.equal(chatGPT.origin, 'https://chatgpt.com');
  assert.equal(chatGPT.search, '');
  if (!blocked && process.env.CHECK_DIR) {
    for (const width of [390, 820, 1440]) {
      await page.setViewportSize({width,height:844});
      await page.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}));
      await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
      await page.screenshot({path:process.env.CHECK_DIR+'/demo-referral-'+width+'.jpg',quality:84});
    }
  }
  await page.getByRole('button',{name:'Copy demo link'}).click();
  assert.equal(await page.evaluate(()=>window.copied), site+'/demo/');
  await page.getByRole('link',{name:'Preview your own clip'}).click();
  await page.waitForLoadState();
  assert.equal(new URL(page.url()).pathname,'/free-tools/post-preview/');
  const links = page.locator('[data-editor]');
  assert.equal(await links.count(), 2);
  for (const href of await links.evaluateAll(nodes=>nodes.map(a=>a.href))) checkEditor(href, partner);
  await page.close();
}
try {
  await demoToPreview(false);
  await demoToPreview(true);

  for (const [path, name] of [['/demo/','ref'],['/chatgpt.html','via'],['/claude.html','ref_code']]) {
    const page = await setup();
    await page.goto(site+path+'?'+name+'='+partner);
    const cookies = (await page.context().cookies(app)).filter(c=>c.name!=='ss_growth_consent');
    assert.deepEqual(cookies.map(c=>c.name),['ss_ref']);
    assert.equal(cookies[0].sameSite,'Lax');
    assert.equal(cookies[0].secure,true);
    assert.deepEqual(await page.context().cookies(['https://chatgpt.com','https://claude.ai']),[]);
    // Stand in for the browser returning from an external assistant.
    await page.goto(app+'/oauth/consent', {referer:'https://chatgpt.com/'});
    assert.ok((await page.locator('body').innerText()).split('; ').includes('ss_ref='+partner.toUpperCase()));
    await page.close();
  }

  const page = await setup();
  for (const value of ['', 'a'.repeat(41), 'a%3Bbad', '%3Cprivate%3E']) {
    await page.goto(site+'/demo/?ref='+value);
    checkEditor(await page.locator('.intro .btn-primary').getAttribute('href'));
    assert.equal((await page.context().cookies(app)).some(c=>c.name==='ss_ref'), false);
  }
  await page.goto(site+'/free-tools/transcript-to-posts/?ref=ONE');
  checkEditor(await page.locator('[data-editor]').first().getAttribute('href'), 'ONE');
  await page.goto(site+'/?via=TWO');
  await page.locator('[data-plan="yearly"]').first().click();
  const annual = new URL(await page.locator('a[data-yearly]').first().getAttribute('href'));
  assert.equal(annual.searchParams.get('ref'), 'TWO');
  assert.equal(annual.searchParams.get('next'), '/checkout?offerKey=growth_yearly');
  assert.deepEqual(await page.evaluate(()=>[...document.links].filter(a=>a.origin!==location.origin && a.origin!=='https://app.sync-socials.com' && a.href.includes('TWO')).map(a=>a.href)), []);
  await page.close();
  assert.deepEqual(errors, []);
  console.log('PASS: partner demo, post preview, blocked storage, assistant return, free tools and pricing links.');
} finally {
  await browser.close();
}
