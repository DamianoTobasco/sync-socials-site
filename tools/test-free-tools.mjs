import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, readdirSync} from 'node:fs';
const read=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8');
const slugs=readdirSync(new URL('../free-tools/',import.meta.url),{withFileTypes:true}).filter(d=>d.isDirectory()&&d.name!=='vendor').map(d=>d.name);
test('public pages have a single canonical, schema, site links and sitemap record',()=>{
  assert.equal(slugs.length,7);
  const hub=read('free-tools/index.html');
  for(const slug of ['',...slugs]){
    const path='/free-tools/'+(slug?slug+'/':'');
    const html=read(path.slice(1)+'index.html'),url='https://sync-socials.com'+path;
    assert.equal(html.split('<link rel="canonical" href="'+url+'">').length,2);
    assert.equal(read('sitemap.xml').split('<loc>'+url+'</loc>').length,2);
    const meta=JSON.parse(html.match(/<script type="application\/ld\+json">(.+?)<\/script>/)[1]);
    assert.equal(meta.url,url);
    assert.ok(read('llms.txt').includes(url));
    assert.ok(hub.includes('href="'+path+'"'));
    if(slug){assert.equal(meta.offers.price,'0');assert.ok(html.includes('data-tool="'+slug+'"'));}
    assert.match(html,/data-analytics-privacy-link/);
    assert.doesNotMatch(html,/checkout|data-ads|<script src="https:/);
  }
});
test('free actions lead to the editor and checkout remains explicit',()=>{
  const html=read('index.html');
  assert.ok(html.includes('href="/demo/"')&&html.includes('href="/demo/#shorts"'));
  assert.ok(html.includes('href="/free-tools/content-calendar/"'));
  const links=[...html.matchAll(/href="(https:\/\/app.sync-socials.com\/login\?mode=signup[^"]+)">([^<]+)</g)];
  assert.ok(links.length>=6);
  for(const [,url,text] of links){
    const next=new URL(url.replaceAll('&amp;','&')).searchParams.get('next');
    if(text.includes('trial'))assert.match(next,/^\/checkout\?offerKey=/);
    else assert.equal(next,'/app/create');
  }
  const page=read('demo/index.html');
  assert.match(page,/id="shorts"/);
  assert.equal((page.match(/<video /g)||[]).length,2);
  assert.doesNotMatch(page,/autoplay/);
  assert.match(page,/href="\/free-tools\/post-preview\/"/);
});
