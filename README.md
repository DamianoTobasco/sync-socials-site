# Sync Socials — marketing site

The public homepage for **sync-socials.com**. Pure static HTML/CSS/JS — no build
step, no dependencies. Hosted free on GitHub Pages, fronted by Cloudflare.

```
index.html      → the whole page
styles.css      → all styling (light + dark, brand: ivory + green)
script.js       → mobile menu, billing toggle, FAQ, scroll reveal
theme.js        → site-wide theme preference and fallback buttons
eclipse.js, eclipse.css → draggable day/night switch shared with the dashboard
referral.js     → partner credit on signup, independent of optional analytics
sky.js, sky.css → the animated sky behind every page (clouds, airliner, birds, night)
content-machine.js → the Content Studio section: mode switch and the live template preview
content-machine-engine.js → generated: the app's template drawing code (see Editing content)
assets/         → logos, product media, and page-specific social preview PNGs + SVG sources
CNAME           → tells GitHub Pages the custom domain is sync-socials.com
.nojekyll       → disables Jekyll so files serve as-is
```

The app login / signup CTAs point at **app.sync-socials.com** (your existing SaaS).

---

## Local preview

```bash
cd sync-socials-site
python3 -m http.server 4321
# open http://localhost:4321
```

---

## Deploy to GitHub Pages

**1. Create a repo and push**

```bash
cd sync-socials-site
git init
git add .
git commit -m "Sync Socials marketing site"
git branch -M main
git remote add origin https://github.com/<your-username>/sync-socials-site.git
git push -u origin main
```

**2. Turn on Pages**

GitHub repo → **Settings → Pages** → *Source:* **Deploy from a branch** →
Branch **main** / **/ (root)** → Save. The included `CNAME` makes Pages serve
the site at `sync-socials.com`.

---

## Point Cloudflare DNS at GitHub Pages

In the Cloudflare dashboard for **sync-socials.com → DNS**, add the apex records.
> ⚠️ Keep your existing `app` record (app.sync-socials.com → your droplet) untouched.

**Apex (`sync-socials.com`)** — four `A` records to GitHub's IPs:

| Type | Name | Content        | Proxy        |
|------|------|----------------|--------------|
| A    | @    | 185.199.108.153 | Proxied (orange) |
| A    | @    | 185.199.109.153 | Proxied |
| A    | @    | 185.199.110.153 | Proxied |
| A    | @    | 185.199.111.153 | Proxied |

**www (optional redirect to apex):**

| Type  | Name | Content                 | Proxy |
|-------|------|-------------------------|-------|
| CNAME | www  | `<your-username>.github.io` | Proxied |

**Cloudflare SSL/TLS:** set encryption mode to **Full** (not Flexible) to avoid a
redirect loop. Then in GitHub **Settings → Pages**, tick **Enforce HTTPS** once the
custom-domain check goes green (can take a few minutes to an hour).

That's it — `sync-socials.com` is live, free hosting, and your SaaS at
`app.sync-socials.com` keeps running exactly as before.

---

## Support widget and Cloudflare headers

`support-widget.js` embeds the app's `/support/widget` route. The marketing site's
production `Content-Security-Policy` is set in Cloudflare, outside this repository.
Its existing policy must include:

```text
frame-src 'self' https://app.sync-socials.com;
```

Applied on October 6, 2026 in the existing Cloudflare `Security response headers`
rule. Add this directive to the existing policy for the marketing hosts. Preserve every
other directive and security header, including `frame-ancestors 'none'` and
`X-Frame-Options: DENY`, which protect the marketing page itself. Do not add a
second CSP header: multiple policies are all enforced and cannot loosen one
another. Without `frame-src`, `default-src 'self'` blocks the support iframe.

`growth.js` also calls the app's `/api/growth` endpoints (config and visits), so
the same policy's `connect-src` must include `https://app.sync-socials.com`:

```text
connect-src 'self' https://www.facebook.com https://connect.facebook.net https://cloudflareinsights.com https://app.sync-socials.com;
```

As of October 7, 2026 the live header lacks it, so the browser blocks those
requests: no analytics choice is offered on the marketing site and no campaign
source is recorded there. Edit the same rule rather than adding a second header.

The app separately permits only its own and the two marketing origins in the
widget's `frame-ancestors`; other app routes retain their framing protection.
After publishing or changing Cloudflare rules, check the live response headers
and open Ask Sync on desktop and mobile. Confirm the iframe loads without a CSP
error, opens at the right size, and can send a support message. A successful
GitHub Pages deployment alone does not verify the external header configuration.

---

## Editing content

Everything is in plain `index.html`. Common edits:

- **Prices** — search `data-monthly` / `data-yearly` in `index.html`.
- **CTA links** — search `app.sync-socials.com`.
- **Platforms** — the `.platform-grid` block in `index.html`.
- **Brand colors** — the `:root` (light) and `[data-theme="dark"]` blocks at the
  top of `styles.css`. They mirror the app's tokens (`--accent: #2f9d63`).
- **Social previews** — the homepage, scheduler pages and Help Center share
  `assets/og-home-v4.png`. To export the editable SVG, open it directly in
  Chromium at 1200×630 and 1× scale. Wait for Sora 800 and the adjacent
  `logo-256.png` to load, then capture the viewport as a PNG under 1 MB.
  Keep the headline inside the center square and clear of the bottom title overlay.
  Use a new filename for each release and update the Open Graph, X and JSON-LD
  metadata together. Edit `tools/build-help.py` and run `python3 tools/build-help.py .`
  to regenerate the Help Center.
- **Sky** — `sky.js` draws the animated sky and `sky.css` colours it; both are
  linked from every page. A page opts into the big sky hero with
  `<body class="has-sky-hero">` and `<section class="hero hero--sky">`, and a dark
  box becomes night sky with `data-sky="night"` (plane, moon, clouds) or
  `data-sky="stars"` (stars only). The far sky behind the rest of the page needs no
  markup; `<html data-sky-ambient="off">` turns it off for a page. Bump `?v=` on
  both files when either changes (the help pages take theirs from `SKY_VERSION` in
  `tools/build-help.py`).
- **Content Studio templates** — the live video preview on the homepage is drawn by
  the app's own template engine. `content-machine-engine.js` and the fonts under
  `assets/fonts/content-machine/` are generated from the app repo: run
  `node tools/build-content-machine.mjs <path to the app repo>` (the app needs its
  `node_modules`) whenever the templates change there, then bump `?v=` on
  `ENGINE_SRC` in `content-machine.js` and on the script tag in `index.html`. The
  template names and taglines in `index.html` are plain markup; keep them in step
  with the app's catalogue.
- **Help center** — the pages under `help/` are generated by `tools/build-help.py`
  (content lives in that script). Edit the script, run `python3 tools/build-help.py .`
  from this directory, and commit the regenerated HTML. Add new pages to `sitemap.xml`.
- **Search and agent discovery** — keep visible facts, JSON-LD and `llms.txt`
  consistent. Update `sitemap.xml` dates only when the corresponding page changes.
  See [SEO and discovery notes](docs/seo-discovery.md) for checks and publishing follow-up.

## Partner links

Use a partner's existing code with `?ref=CODE` on the homepage, demo, guides
or free tools. The site also accepts `via` and `ref_code`. Codes use 1–40
letters, digits, hyphens or underscores. The app verifies eligibility at signup.

Keep `/referral.js` before `script.js` and `free-tools/free.js` so the pricing
toggle and editor get their tagged destinations. The script makes no requests.
It remembers the code in local storage and sets the app's existing first-party
`ss_ref` cookie on our HTTPS marketing hosts. A ChatGPT or Claude connection can
then return in the same browser without sending the code to the assistant.
Changing browsers or blocking cookies can interrupt that path. The demo has a
direct signup option and preserves the code through the post preview even when
storage is unavailable. **Copy link** still shares the canonical public demo.

Run `node tools/check-referral-browser.mjs` with Playwright installed to check
the handoffs in Chromium. All traffic is intercepted locally.

## Free social media tools

Edit page copy in `tools/build-free-tools.py` and regenerate with `python3 -B tools/build-free-tools.py`. The generator only creates HTML. The seven forms, local file handling and exports live under `free-tools/`. The sample latte still is part of the café example, from [Mixkit 43245](https://mixkit.co/free-stock-video/close-up-to-a-coffee-latte-with-art-43245/). The vertical demo incorporates [solod_sha on Pexels](https://www.pexels.com/video/a-person-pouring-milk-on-a-glass-of-iced-coffee-9008406/).

On December 22, 2026 the Cloudflare response transform **Local file previews on the two free media tools** was placed after **Security response headers**. It sets the same CSP plus `blob:` in img-src and media-src only for /free-tools/post-preview/ and /free-tools/video-checker/ including their index.html forms on the marketing hosts. When changing the base policy, sync the scoped copy. Never allow blob scripts. Local video parsing only loads the bundled decoder if native playback or inspection fails. Its source and license are in free-tools/vendor.

Run the Node tests and the local Chromium smoke tests with Playwright available here or in the sibling app.

```sh
node --test tools/test*.mjs
node tools/check-tools-browser.mjs
CHECK_STRICT_MEDIA=1 node tools/check-tools-browser.mjs
```
