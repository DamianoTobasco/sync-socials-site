"""Regenerate static tool pages without a network connection."""
from pathlib import Path
from html import escape as e
import json

site=Path(__file__).resolve().parents[1]
out=site/'free-tools'
base='https://sync-socials.com/free-tools/'
editor='https://app.sync-socials.com/login?mode=signup&amp;next=%2Fapp%2Fcreate'
tools={
'video-checker': ('Video compatibility checker', 'Check a video for Reels, TikTok and Shorts', 'Check file size, length and framing before you post. Your video stays on your device.', 'Choose an MP4, M4V or MOV. We read its metadata locally and compare it with the Sync Socials upload rules. A vertical 9:16 frame uses the full screen on most phones.', 'What this check covers', 'Your account permissions, audio rights, codecs and platform review still matter. TikTok sets the maximum length per account. For YouTube Shorts, the usual shape and length test is square or vertical and up to three minutes.', 'M5 4h14v16H5z M10 9l5 3-5 3z'),
'instagram-caption-generator': ('Instagram caption generator', 'Write an Instagram caption', 'Turn one detail from your post into three captions. Pick a tone, add your invitation and edit the result.', 'Start with something visible in the photo. A café might write “The first batch of orange buns is out of the oven.” Add an invitation like “Come by before noon.”', 'Which caption should I use?', 'Use the shortest version when the image tells the story. For a launch or event, keep the date and location near the top, before people have to expand the caption.', 'M7 3h10q4 0 4 4v10q0 4-4 4H7q-4 0-4-4V7q0-4 4-4 M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M17.5 6.5h.1'),
'tiktok-hook-generator': ('TikTok hook generator', 'Find your first line for TikTok', 'Get five opening lines for the same clip. Try a question, a reveal or a quick lesson.', 'Describe the result in a short phrase like “a silky iced latte”. Give your audience one concrete detail to look for in the first shot.', 'How do I test a hook?', 'Record two openings with the same footage. Keep the rest of the edit the same. Compare how many viewers stay through the first few seconds and which version starts a useful conversation.', 'M13 2L4 14h7l-1 8 10-13h-8z'),
'content-calendar': ('Social media calendar generator', 'Plan a week of social posts', 'Start with a sample week or build your own. Edit dates, platforms and captions, then export a calendar.', 'Pick a start date and a theme. Each day has one suggested post you can change or skip. Use the day controls to try a different sequence, or save a CSV to review with your team.', 'Does this schedule anything?', 'This planner is a local sample. Times are in your chosen local calendar. Copy one caption into Sync Socials to save a draft. Actual scheduling requires a connected channel and an eligible trial or paid plan.', 'M4 5h16v16H4z M8 3v4m8-4v4M4 10h16M8 14h2m4 0h2M8 17h2'),
'transcript-to-posts': ('YouTube transcript to social posts', 'Turn a transcript into social posts', 'Paste text from a video you own. Pull out useful lines and turn them into editable drafts for a week of posts.', 'Open the transcript for your video and copy a passage with at least a few complete sentences. The tool removes timestamps, groups ideas and preserves the original wording of each excerpt.', 'Can I paste a YouTube link?', 'Paste the transcript itself. This tool does not fetch videos. Review each excerpt for names, numbers and context before sharing. A short transcript produces fewer posts.', 'M3 5h18v14H3z M10 9l5 3-5 3z'),
'bio-generator': ('Social media bio generator', 'Write a short social media bio', 'Describe your work and who it helps. Try three versions, with optional on-device AI in supported browsers.', 'Use one line for what you do and a second for who benefits. Add a concrete next step such as “Book a tasting”. The character count updates as you edit.', 'Where does AI run?', 'The standard versions use templates in your browser. If your browser has a built-in language model ready, you can request a rewrite on this device. Otherwise you can copy a prompt into your own assistant. Check all generated details.', 'M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M4 21v-2a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v2'),
'post-preview': ('Social media post previewer', 'Preview your post on three platforms', 'Try different captions and see how one image or video fits Instagram, TikTok and YouTube Shorts.', 'Choose a file or use the sample. Switch platforms to compare framing, caption placement and the space taken up by buttons. Adjust your composition if a face or product lands behind a control.', 'Will the published post look identical?', 'These are approximate layouts for vertical video feeds. Real app controls, cropping and caption lengths vary by device and account. Check the final post in each app.', 'M2 12q10-16 20 0-10 16-20 0 M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0')
}
def icon(path):
    return f'<svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-linecap="round" stroke-width="1.8"><path d="{path}"/></svg>'
def card(slug):
    title,_,desc,*_,path=tools[slug]
    return f'<a class="ft-card" href="/free-tools/{slug}/"><span>{icon(path)}</span><h2>{e(title)}</h2><p>{e(desc)}</p><strong>Try it free ↗</strong></a>'
def page(slug):
    home=not slug
    folder=out/slug
    folder.mkdir(exist_ok=True,parents=True)
    url=base+(slug+'/' if slug else '')
    if home:
        title='Free social media tools'
        h1='A head start on your next post'
        desc='Check a video, write a caption or plan a week. All seven tools work in your browser without signing in.'
        content='<div class="ft-grid">'+''.join(map(card,tools))+'</div>'
    else:
        title,h1,desc,intro,q,a,_=tools[slug]
        more={'video-checker':['post-preview','instagram-caption-generator','content-calendar'],'post-preview':['video-checker','tiktok-hook-generator','content-calendar']}.get(slug,[s for s in ['content-calendar','post-preview','transcript-to-posts','instagram-caption-generator'] if s!=slug][:3])
        content=f"""<noscript>Please enable JavaScript to use this tool. No account is required.</noscript>
        <div class="ft-work" id="work" data-tool="{slug}"><form id="controls"></form><div id="results" aria-label="Results" role="region"></div></div>
        <div class="ft-notes"><div><h2>How to use it</h2><p>{e(intro)}</p></div><div><h2>{e(q)}</h2><p>{e(a)}</p></div></div>
        <p class="ft-more">Try another tool</p><div class="ft-grid">{''.join(map(card,more))}</div>"""
    meta={'@context':'https://schema.org','@type':'CollectionPage' if home else 'WebApplication','name':title,'url':url,'description':desc,'publisher':{'@type':'Organization','name':'Sync Socials','url':'https://sync-socials.com/'}}
    if not home: meta.update(applicationCategory='MultimediaApplication',operatingSystem='Web',offers={'@type':'Offer','price':'0','priceCurrency':'USD'})
    title=('' if home else 'Free ')+title+' | Sync Socials'
    html=f"""<!doctype html>
<html lang="en" data-theme="light"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>{e(title)}</title>
<meta name="description" content="{e(desc)}"><link rel="canonical" href="{url}">
<meta property="og:type" content="website"><meta property="og:url" content="{url}"><meta property="og:title" content="{e(title)}"><meta property="og:description" content="{e(desc)}"><meta property="og:image" content="https://sync-socials.com/assets/og-home-v4.png">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/assets/logo-256.png"><link rel="stylesheet" href="/styles.css?v=26">
  <link rel="stylesheet" href="/eclipse.css?v=1">
  <link rel="modulepreload" href="/eclipse.js?v=1">
  <script defer src="/theme.js?v=1"></script><link rel="stylesheet" href="/sky.css?v=3"><link rel="stylesheet" href="/free-tools/free.css?v=2">
<script type="application/ld+json">{json.dumps(meta,ensure_ascii=False)}</script>
<script src="/referral.js?v=1" defer></script>
<script src="/free-tools/free.js?v=3" defer></script><script src="/sky.js?v=3" defer></script>
<script src="/growth.js?v=tools-1" data-endpoint="https://app.sync-socials.com/api/growth" defer></script>
</head><body class="has-sky-hero">
<header class="ft-head"><div class="container"><a class="brand" href="/"><img class="brand-badge" src="/assets/logo-256.png" alt="" width="34" height="34"><span class="brand-name">Sync Socials</span></a>
<nav aria-label="Tools"><a href="/free-tools/">All tools</a><a href="/demo/">Demo</a><button id="theme" type="button" aria-label="Toggle dark mode">◐</button><a href="{editor}" class="btn btn-primary" data-editor>Start free</a></nav></div></header>
<main><div class="hero hero--sky ft-sky"><div class="container hero-inner">
<a class="ft-kicker" href="/free-tools/">{'Sync Socials' if home else '← All tools'} &nbsp; / &nbsp; Free tools</a>
<h1>{e(h1)}</h1><p>{e(desc)}</p>
</div></div>
<div class="container ft-content">{content}
<section class="ft-end"><h2>Keep your drafts in one place.</h2><p>Save text drafts for free. Connect a channel and start an eligible trial or paid plan when you want to schedule.</p>
<a class="btn btn-primary" href="{editor}" data-editor>Open the editor</a> <a href="/#pricing">See pricing</a></section></div></main>
<footer class="container ft-foot"><a href="/">Sync Socials</a><a href="/help/">Help center</a><a href="/blog/">Guides</a><a href="https://app.sync-socials.com/privacy">Privacy</a><button data-analytics-privacy-link type="button">Analytics privacy</button></footer>
</body></html>
"""
    (folder/'index.html').write_text(html)
if __name__=='__main__':
    for slug in ['',*tools]:page(slug)
