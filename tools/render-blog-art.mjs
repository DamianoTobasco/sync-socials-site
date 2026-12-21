#!/usr/bin/env node
// node tools/render-blog-art.mjs <slug> <art.png> [--replace]
// Supply original wide art with clear sky on the left for the headline.
// Uses cwebp, Chrome and the sibling app's Playwright. For a detached checkout,
// set PLAYWRIGHT_PATH to the absolute path of the Playwright package directory.
import { execFileSync } from 'node:child_process';
import { linkSync, lstatSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const usage = 'Usage: node tools/render-blog-art.mjs <slug> <art.png> [--replace]';
const files = ['cover.webp', 'share.jpg'];

function compress(source) {
  const png = readFileSync(source);
  if (png.length < 24 || png.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a') {
    throw new Error('The artwork must be a PNG.');
  }
  const width = png.readUInt32BE(16), height = png.readUInt32BE(20);
  if (width < 1200 || height < 630 || width / height < 1.7 || width / height > 2.25) {
    throw new Error('Use wide artwork of at least 1200 × 630, ideally 2:1.');
  }
  const resize = width > 2048 ? ['-resize', '2048', '0'] : [];
  return execFileSync('cwebp', ['-quiet', '-mt', '-m', '6', '-q', '87', ...resize, '-o', '-', '--', resolve(source)],
    { maxBuffer: 16 * 1024 * 1024 });
}

async function preview(art, headline, accent) {
  const require = createRequire(import.meta.url);
  const { chromium } = require(resolve(process.env.PLAYWRIGHT_PATH || join(root, '../social-posting-saas/node_modules/playwright')));
  const font = readFileSync(join(root, 'assets/fonts/sora.woff2')).toString('base64');
  const logo = readFileSync(join(root, 'assets/logo-256.png')).toString('base64');
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, offline: true });
    await page.setContent(`<!doctype html><html lang="en"><meta charset="utf-8">
      <style>
        @font-face{font-family:Sora;src:url(data:font/woff2;base64,${font}) format('woff2');font-weight:100 800}
        *{box-sizing:border-box}
        body{margin:0;color:#102720;font-family:Sora,sans-serif}
        body>img,.wash{position:absolute;inset:0;height:100%;width:100%;object-fit:cover;object-position:left center}
        .wash{background:linear-gradient(90deg,#f7fbf79e,#f7fbf975 31%,transparent 52%)}
        main{position:relative;padding-left:70px;width:554px;height:630px;display:flex;flex-direction:column;justify-content:center}
        header{display:flex;align-items:center;gap:13px;font-size:25px;font-weight:760;letter-spacing:-.05em;margin-bottom:38px}
        header img{border-radius:11px;box-shadow:0 3px 6px #0a241a29}
        header span{font-size:24px;font-weight:500;letter-spacing:-.03em;color:#24543e}
        header i{width:1.5px;height:26px;margin:0 3px;background:#2c564864;transform:skew(-14deg)}
        h1{flex:none;letter-spacing:-.055em;font-weight:735;line-height:1.13;margin:0;text-wrap:balance}
        em{font:italic 1.19em/1.06 Georgia,'Times New Roman',serif;color:#00603e;letter-spacing:-.053em;padding-inline:.07em}
      </style>
      <body><img src="data:image/webp;base64,${art.toString('base64')}"><div class="wash"></div>
      <main><header><img src="data:image/png;base64,${logo}" width="44" height="44">Sync Socials<i></i><span>Blog</span></header>
      <h1></h1></main></body></html>`);

    // Insert article copy as text nodes, never as HTML or JavaScript.
    await page.evaluate(async ({ headline, accent }) => {
      const title = document.querySelector('h1');
      const at = headline.indexOf(accent);
      const emphasis = document.createElement('em');
      emphasis.textContent = accent;
      title.append(headline.slice(0, at), emphasis, headline.slice(at + accent.length));
      await Promise.all([...document.images].map(image => image.decode()));
      await document.fonts.load('735 80px Sora');
      await document.fonts.ready;
      // Prefer the whole accent on one line if it costs at most 15% in size.
      let largest;
      for (let size = 80; size >= 46; size--) {
        title.style.fontSize = size + 'px';
        if (title.scrollHeight > 400 || title.scrollWidth > title.clientWidth) continue;
        largest ??= size;
        if (size < largest * .85) break;
        if (emphasis.getClientRects().length === 1) return;
      }
      if (!largest) throw new Error('Shorten the headline to fit the social preview.');
      title.style.fontSize = largest + 'px';
    }, { headline, accent });

    const jpeg = await page.screenshot({ type: 'jpeg', quality: 92 });
    return jpeg.length <= 300000 ? jpeg : await page.screenshot({ type: 'jpeg', quality: 84 });
  } finally {
    await browser.close();
  }
}

async function main() {
  const [slug, source, option, ...extra] = process.argv.slice(2);
  if (!slug || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || !source ||
      (option !== undefined && option !== '--replace') || extra.length) throw new Error(usage);
  const blog = join(root, 'blog'), dir = join(blog, slug), post = join(dir, 'post.json');
  if (!lstatSync(blog).isDirectory() || !lstatSync(dir).isDirectory() || !lstatSync(post).isFile()) {
    throw new Error('Use a real blog directory and post.json without symlinks.');
  }
  const { headline, accent } = JSON.parse(readFileSync(post, 'utf8'));
  if (typeof headline !== 'string' || typeof accent !== 'string' || !accent.trim() || !headline.includes(accent)) {
    throw new Error('The accent must be a nonempty phrase in the headline, with matching case.');
  }
  for (const file of files) {
    const target = lstatSync(join(dir, file), { throwIfNoEntry: false });
    if (target && !target.isFile()) throw new Error('Refusing to overwrite a symlink or non-file.');
    if (target && !option) throw new Error(file + ' already exists. Use --replace to regenerate the pair.');
  }

  const cover = compress(source);
  const share = await preview(cover, headline, accent);
  // Finish both renders before publishing either. Exclusive links protect any
  // artwork created by a concurrent run, even after the initial file check.
  const temp = mkdtempSync(join(dir, '.render-'));
  try {
    writeFileSync(join(temp, files[0]), cover);
    writeFileSync(join(temp, files[1]), share);
    const install = option === '--replace' ? renameSync : linkSync;
    for (const file of files) install(join(temp, file), join(dir, file));
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
  console.log(`blog/${slug}/cover.webp (${cover.length} bytes), share.jpg (1200 × 630, ${share.length} bytes)`);
}

main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
