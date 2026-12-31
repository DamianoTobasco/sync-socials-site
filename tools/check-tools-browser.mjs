// Run with node tools/check-tools-browser.mjs and Playwright + Chromium installed.
// Only serves this checked-out site over loopback. Any external requests are blocked.
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {fileURLToPath} from 'node:url';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
const require=createRequire(import.meta.url);
const {chromium}=require(require.resolve('playwright',{paths:[process.cwd(),fileURLToPath(new URL('../../social-posting-saas/',import.meta.url))]}));
const fallbackMode=!!process.env.CHECK_STRICT_MEDIA;
// Chromium can request more assets at once than the five pending connections
// older Python servers accept. A dropped script makes the page look broken.
const srv=spawn('python3',['-u','-c',`
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
class LocalServer(ThreadingHTTPServer):
    request_queue_size = 64
with LocalServer(('127.0.0.1', 0), SimpleHTTPRequestHandler) as server:
    print(f'port {server.server_port}')
    server.serve_forever()
`],{cwd:new URL('../',import.meta.url),stdio:['ignore','pipe','ignore']});
let browser;
try{
  const origin='http://127.0.0.1:'+String((await once(srv.stdout,'data'))[0]).match(/port (\d+)/)[1];
  browser=await chromium.launch();
  const ctx=await browser.newContext({reducedMotion:'reduce',permissions:['clipboard-read','clipboard-write']});
  const p=await ctx.newPage(),errors=[],posts=[];
  p.setDefaultTimeout(4500);
  p.on('pageerror',e=>errors.push(e.message));
  await ctx.route('**/*',async r=>{
    if(r.request().method()!=='GET')posts.push(r.request().url());
    if(!r.request().url().startsWith(origin+'/'))return r.abort();
    if(r.request().isNavigationRequest()){
      const response=await r.fetch();
      const csp="default-src 'self'; img-src 'self' data: https: blob:; media-src 'self' blob:; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' data:; frame-src 'self' https://app.sync-socials.com; connect-src 'self' https://app.sync-socials.com";
      return r.fulfill({response,headers:{...response.headers(),'content-security-policy':fallbackMode?csp.replaceAll(' blob:',''):csp}});
    }
    return r.continue();
  });
  await ctx.addCookies([{url:origin,name:'ss_growth_consent',value:'denied'}]);
  const visit=async path=>{await p.goto(origin+path,{waitUntil:'domcontentloaded'});await p.evaluate(()=>document.fonts.ready)};
  const open=slug=>visit('/free-tools/'+slug+'/');
  const click=name=>p.getByRole('button',{name,exact:true}).first().click();
  const output=p.locator('#results textarea');
  await visit('/free-tools/');
  const tools=await p.locator('.ft-card').evaluateAll(a=>a.map(v=>v.pathname));
  assert.equal(tools.length,7);
  for(const path of ['/','/demo/','/free-tools/',...tools]){
    await visit(path);
    for(const width of [320,390,1024,1280,1440]){
      await p.setViewportSize({width,height:830});
      if(path.startsWith('/free-tools/')){
        await p.locator('#theme').click();
        if(path!='/free-tools/')assert.ok(await p.locator('#results h2').isVisible());
      }
      assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),path+' overflows at '+width);
    }
    if(process.env.CHECK_DIR){
      const name=path.split('/').filter(Boolean).pop()||'home';
      if(name==='demo')await p.locator('#shorts').scrollIntoViewIfNeeded();
      await p.screenshot({path:process.env.CHECK_DIR+'/'+name+'.jpg',quality:72});
    }
  }
  await open('instagram-caption-generator');
  await p.locator('#controls textarea').fill('<script>New release</script>');
  await click('Generate captions');
  assert.equal(await output.count(),3);assert.equal(await p.locator('#results script').count(),0);
  await click('Copy');assert.equal(await p.evaluate(()=>navigator.clipboard.readText()),await output.first().inputValue());
  await p.evaluate(()=>Object.defineProperty(navigator,'clipboard',{value:undefined}));
  await click('Copy & open editor');
  const fallback=await p.locator('#results a').first().getAttribute('href');
  assert.equal(new URL(fallback).searchParams.get('next'),'/app/create');assert.ok(!fallback.includes('script'));
  await open('tiktok-hook-generator');await click('Generate hooks');assert.equal(await output.count(),5);
  await open('bio-generator');await click('Generate bios');assert.equal(await output.count(),3);
  await click('Make an AI prompt');assert.equal(await output.count(),4);
  await open('content-calendar');
  await p.locator('input[type=date]').fill('2026-12-30');await click('Rebuild week');
  await output.fill('=SUM(1,2)');await p.locator('.ft-week button').nth(1).click();await output.fill('');
  await p.locator('.ft-week button').first().click();assert.equal(await output.inputValue(),'=SUM(1,2)');
  const got=p.waitForEvent('download');await click('Download CSV');
  const csv=readFileSync(await (await got).path(),'utf8');
  assert.match(csv,/"'=SUM\(1,2\)"/);assert.match(csv,/2027-01-05/);assert.doesNotMatch(csv,/2026-12-31/);
  await open('transcript-to-posts');assert.equal(await output.count(),5);
  await p.locator('#controls textarea').fill('0:01 One cup.\n0:02 Two cups.');await click('Create posts');
  assert.equal(await output.count(),2);assert.equal(await output.first().inputValue(),'One cup.');
  await p.locator('#controls textarea').fill('https://example.org');await click('Create posts');
  assert.equal(await output.count(),0);
  const file=fileURLToPath(new URL('../assets/demos/one-clip.mp4',import.meta.url));
  await open('post-preview');await click('Shorts');assert.equal(await p.locator('.ft-phone').getAttribute('data-layout'),'Shorts');
  await p.locator('#controls textarea').fill('Changed');assert.equal(await p.locator('.ft-phone pre').textContent(),'Changed');
  await p.locator('input[type=file]').setInputFiles(file);await click('Play preview');
  if(fallbackMode){
    await p.waitForFunction(()=>document.querySelector('.ft-phone canvas')?.width===540);
    const frame=await p.locator('.ft-phone canvas').evaluate(c=>c.toDataURL());
    await p.waitForFunction(first=>document.querySelector('.ft-phone canvas').toDataURL()!==first,frame);
  }else await p.waitForFunction(()=>document.querySelector('.ft-phone video').currentTime>0);
  await click('Pause preview');
  await p.locator('input[type=file]').setInputFiles(fileURLToPath(new URL('../free-tools/latte.jpg',import.meta.url)));
  if(fallbackMode)await p.waitForFunction(()=>document.querySelector('.ft-phone canvas')?.getContext('2d').getImageData(0,0,1,1).data[3]>0);
  else await p.waitForFunction(()=>document.querySelector('.ft-phone img').naturalWidth>0);
  await open('video-checker');await p.locator('input[type=file]').setInputFiles(file);
  await p.getByText(/540 × 960/).waitFor();await p.getByText(/Full-screen 9:16/).waitFor();
  await p.locator('input[type=file]').setInputFiles({name:'bad.mpg',mimeType:'video/mpeg',buffer:Buffer.alloc(1)});
  assert.equal(await p.locator('#controls video').count(),0);await p.getByText('Check your file').waitFor();
  await visit('/demo/');await p.locator('#shorts video').evaluate(v=>v.play());
  await p.waitForFunction(()=>document.querySelector('#shorts video').currentTime>0);
  assert.deepEqual(errors,[]);assert.deepEqual(posts,[]);
  console.log('PASS: seven tools, demo, signup return, local playback and exports, no network writes, 50 layout checks.');
}finally{await browser?.close();srv.kill()}
