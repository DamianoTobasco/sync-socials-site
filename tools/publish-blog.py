#!/usr/bin/env python3
"""Build one reviewed Sync Socials guide in an isolated checkout. Never commits or pushes."""
import datetime as dt
import difflib
import json
import math
from html import escape, unescape
from pathlib import Path
import re
import sys
from zoneinfo import ZoneInfo
from xml.etree import ElementTree

ROOT = Path(__file__).resolve().parents[1]
BLOG = ROOT / 'blog'
BASE = 'https://sync-socials.com'
HOME = BASE + '/blog/'
NY = ZoneInfo('America/New_York')
SCHEMA = re.compile(r'<script type="application/ld\+json">(.+?)</script>', re.S)
STARTERS = {'claude-holiday-hours': 'cafe', 'chatgpt-linkedin-week': 'studio'}
SLUG = re.compile(r'[a-z0-9]+(?:-[a-z0-9]+)*')


def require(condition, message):
    if not condition:
        raise ValueError(message)


def once(text, before, after):
    require(text.count(before) == 1, 'Check layout marker ' + before[:55])
    return text.replace(before, after)


def ld(obj):
    return '<script type="application/ld+json">\n' + json.dumps(
        obj, ensure_ascii=False, indent=2).replace('<', r'\u003c') + '\n  </script>'


def today():
    return dt.datetime.now(NY).date()


def catalog():
    posts = {}
    for f in sorted(BLOG.glob('*/index.html')):
        match = SCHEMA.search(f.read_text())
        slug = f.parent.name
        require(match and SLUG.fullmatch(slug), 'Unrecognized blog page')
        data = json.loads(match[1])
        require(data['@type'] == 'BlogPosting' and data['url'] == HOME+slug+'/', 'Incorrect article URL')
        dt.date.fromisoformat(data['datePublished'])
        posts[slug] = data
    return dict(sorted(posts.items(), key=lambda item: (item[1]['datePublished'],item[0]), reverse=True))


def quota(posts, day):
    dates = [dt.date.fromisoformat(post['datePublished']) for post in posts.values()]
    require(not dates or max(dates) <= day, 'Unexpected future date in public blog')
    week = sum(d.isocalendar()[:2] == day.isocalendar()[:2] for d in dates)
    return {'date': day.isoformat(), 'publishedThisWeek': week,
            'available': day.weekday() in (1, 4) and week < 2 and day not in dates}


def cover(slug):
    return '/blog/'+STARTERS[slug]+'.webp' if slug in STARTERS else '/blog/'+slug+'/cover.webp'


def icon(page, name):
    return re.search(r'<svg class="icon '+name+r'"[^>]*>.*?</svg>', page)[0]


def minutes(text):
    return max(1, math.ceil(len(unescape(re.sub('<[^>]*>', ' ', text)).split()) / 210))


def inline(text, links):
    parts, pos = [], 0
    for m in re.finditer(r'\[([^\[\]\n]+)\]\(([^\s()]+)\)', text):
        href = m[2]
        if href.startswith('/'):
            path, _, anchor = href.partition('#')
            require(re.fullmatch(r'/[a-zA-Z0-9/_.-]*', path) and '//' not in path and '..' not in path, 'Unsafe path')
            dest = ROOT / path[1:]
            if dest.is_dir():
                dest = dest / 'index.html'
            require(ROOT in dest.resolve().parents and dest.is_file(), 'Missing page '+href)
            require(not anchor or f'id="{anchor}"' in dest.read_text(), 'Missing anchor '+href)
        else:
            require(re.fullmatch(r'https://[A-Za-z0-9.-]+/[^\s<>"\\]*', href), 'Use a public HTTPS source')
        links.add(href)
        parts += [escape(text[pos:m.start()]), f'<a href="{escape(href)}">{escape(m[1])}</a>']
        pos = m.end()
    result = ''.join(parts) + escape(text[pos:])
    require('](' not in result, 'Invalid link markup')
    return result


def article_body(post):
    links, ids, kinds, nav = set(), set(), set(), []
    story = ['<p class="lead">'+inline(post['lead'], links)+'</p>']
    for section in post['sections']:
        key = section['id']
        require(SLUG.fullmatch(key) and key not in ids | {'content','more'}, 'Invalid section key')
        ids.add(key)
        nav.append('<a href="#'+key+'">'+escape(section['nav'])+'</a>')
        story.append('<h2 id="'+key+'">'+escape(section['title'])+'</h2>')
        require(section['blocks'], 'Empty section')
        for block in section['blocks']:
            (kind, val), = block.items()
            kinds.add(kind)
            require(val, 'Empty block')
            if kind == 'p':
                html = '<p>'+inline(val, links)+'</p>'
            elif kind in ('example', 'prompt'):
                copy = escape(val).replace('\n','<br>')
                if kind == 'example':
                    html = '<blockquote class="example">'+copy+'</blockquote>'
                else:
                    html = ('<div class="prompt"><div><strong>Try this prompt</strong></div>'
                            '<blockquote>'+copy+'</blockquote></div>')
            elif kind == 'steps' and isinstance(val, list):
                html = '<ol class="steps">'+''.join('<li>'+inline(x,links)+'</li>' for x in val)+'</ol>'
            else:
                raise ValueError('Unknown block type')
            story.append(html)
    require(len(ids)>=2 and 'example' in kinds, 'Include a worked example and useful sections')
    require(any(l.startswith('/help/') for l in links) and len(links)>=2,
            'Link to the relevant help section and one other useful resource')
    return '\n            '.join(nav), '\n          '.join(story)


def label_map(text, slugs):
    begin,end = '    // BEGIN BLOG ENTRIES','    // END BLOG ENTRIES'
    require(text.count(begin) == text.count(end) == 1, 'Missing growth entry markers')
    labels = []
    for slug in [''] + sorted(slugs):
        path = '/blog/' + (slug+'/' if slug else '')
        label = 'entry.blog' + ('.'+slug if slug else '')
        for suffix in ['', 'index.html']:
            labels.append(f"    ['{path}{suffix}', '{label}'],")
    return text.split(begin)[0]+begin+'\n'+'\n'.join(labels)+'\n'+end+text.split(end)[1]


def normalized(title):
    return ' '.join(sorted(re.findall('[a-z0-9]+',title.lower())))


def build(slug, day):
    require(SLUG.fullmatch(slug) and len(slug)<=69, 'Invalid slug')
    posts = catalog()
    require(quota(posts,day)['available'], 'Outside the Tuesday/Friday window or already at capacity')
    folder = BLOG / slug
    require(slug not in posts and not folder.is_symlink() and
            {f.name for f in folder.iterdir()} == {'post.json','cover.webp','share.jpg'}
            and all(f.is_file() and not f.is_symlink() for f in folder.iterdir()), 'Expected a new article with its own assets')
    post = json.loads((folder/'post.json').read_text())
    for key in ('headline','accent','topic','description','summary','alt','related','lead'):
        require(isinstance(post[key],str) and post[key].strip() and '\n' not in post[key], 'Missing field '+key)
    title, accent = post['headline'], post['accent']
    require(title.count(accent)==1 and post['related'] in posts, 'Check headline accent and related article')
    for prior in posts.values():
        ratio = difflib.SequenceMatcher(None,normalized(title),normalized(prior['headline'])).ratio()
        require(ratio < .84 and prior['description'] != post['description'], 'Possible duplicate of '+prior['url'])
    for name in ['cover.webp','share.jpg']:
        raw = (folder/name).read_bytes()
        require(raw[8:12]==b'WEBP' if name.endswith('webp') else raw.startswith(b'\xff\xd8\xff'), 'Invalid artwork')
        require(not any(f!=folder/name and f.read_bytes()==raw for f in BLOG.rglob('*'+Path(name).suffix)),
                'Reused artwork')
    nav, story = article_body(post)
    heading = escape(title).replace(escape(accent),'<em>'+escape(accent)+'</em>')
    count = minutes(story)
    topic = escape(post['topic'])
    date = day.isoformat()
    url = HOME+slug+'/'
    shared = url+'share.jpg'
    # Use the same navigation, assets, theme code and controls as the original articles.
    template = (BLOG/'chatgpt-linkedin-week/index.html').read_text()
    old = posts['chatgpt-linkedin-week']
    data = dict(old, headline=title, url=url, description=post['description'], datePublished=date,
                mainEntityOfPage=url, image=shared, articleSection=post['topic'])
    # Restrict metadata substitutions to <head>. The menu still links to the
    # original guides and must retain their own titles on every article.
    head, frame = template.split('  <main id="content">')[0].split('</head>')
    head = head.replace(SCHEMA.search(head)[0],ld(data))
    head = head.replace(old['url'],url).replace(old['image'],shared)
    head = head.replace(escape(old['headline']),escape(title)).replace(escape(old['description']),escape(post['description']))
    head = re.sub(r'image:alt" content="[^"]*"',lambda _: 'image:alt" content="'+escape(post['alt'])+'"',head)
    head += '</head>'+once(frame, 'class="reader filming"','class="reader guide"')
    growth_url = 'growth.js?v=blog-2'
    head = once(head,growth_url,growth_url+'-'+slug)
    back, arrow, clock = [icon(template, k) for k in ('back','arrow','clock')]
    meta = f'<span>{topic}</span><span>{clock}{count} min read</span>'
    related = post['related']
    stamp = f'{day.strftime("%b")} {day.day}, {day.year}'
    article = head+f'''  <main id="content">
    <article>
      <header class="panorama">
        <div class="scenery" aria-hidden="true">
          <img src="{cover(slug)}" alt="" fetchpriority="high" width="1774" height="887">
        </div>
        <div class="container intro">
          <div class="post-info"><a class="back" href="/blog/">{back} All posts</a>{meta}</div>
          <h1>{heading}</h1>
          <div class="author"><img src="/assets/logo-256.png" alt="" width="30" height="30"><span>By Sync Socials</span><time datetime="{date}">{stamp}</time></div>
        </div>
      </header>
      <div class="container reading">
        <div class="rail">
          <nav aria-label="Article contents">
            <h2>On this page</h2>
            {nav}
          </nav>
          <button type="button" class="copy-link" hidden>{icon(template,'link')}<span aria-live="polite">Copy link</span></button>
        </div>
        <div class="story">
          {story}
        </div>
      </div>
      <aside class="container onward" aria-label="Related article">
        <a href="/blog/{related}/">
          <img src="{cover(related)}" width="1774" height="887" loading="lazy" alt="">
          <span><small>Read next</small>{escape(posts[related]['headline'])}</span>{arrow}
        </a>
      </aside>
    </article>
  </main>
'''+template[template.index('  <footer class="container journal-footer">'):]
    home_file = BLOG/'index.html'
    home = home_file.read_text()
    index_ld = SCHEMA.search(home)
    journal = json.loads(index_ld[1])
    require({p['url'] for p in journal['blogPost']} == {p['url'] for p in posts.values()}, 'Archive out of sync')
    journal['blogPost'].insert(0,{k:data[k] for k in ('@type','headline','url','description','image','datePublished','author')})
    home = once(home,index_ld[0],ld(journal))
    home = re.sub('class="landing (cafe|guide)"','class="landing guide"',home)
    home = re.sub(r'growth\.js\?v=blog-[a-z0-9-]+',growth_url+'-'+slug,home)
    # Preserve the interactive lessons and demo that follow the archive.
    first = home.index('      <header class="panorama">')
    last = home.index('        <a href="https://ynteractive.com/',home.index('<div class="selection">'))
    cards = []
    for key,p in posts.items():
        source = (BLOG/key/'index.html').read_text()
        duration = re.search(r'(\d+ min read)',source)[1]
        cards.append(f'''        <a href="/blog/{key}/">
          <div class="cover camera"><img src="{cover(key)}" loading="lazy" alt="" width="1774" height="887"></div>
          <div class="meta">{escape(p['articleSection'])} guide <span>{duration}</span></div>
          <h3>{escape(p['headline'])} {arrow}</h3>
        </a>''')
    home = home[:first]+f'''      <header class="panorama">
        <div class="scenery" aria-hidden="true">
          <img src="{cover(slug)}" alt="" fetchpriority="high" width="1774" height="887">
        </div>
        <div class="container intro">
          <div class="post-info"><span class="feature">{icon(home,'star')} Featured guide</span>{meta}</div>
          <h1>{heading}</h1>
          <p class="dek">{escape(post['summary'])}</p>
          <div class="actions">
            <a class="go" href="/blog/{slug}/">Read the guide {arrow}</a>
            <a class="external" href="#more">All guides</a>
          </div>
        </div>
      </header>
    <section class="container explore" aria-labelledby="more">
      <h2 id="more">More to explore</h2>
      <div class="selection">
'''+ '\n'.join(cards)+'\n'+home[last:]
    sitemap = ROOT/'sitemap.xml'
    xml = sitemap.read_text()
    require(url not in xml,'URL already in sitemap')
    anchor = '<loc>'+HOME+'</loc>'
    xml = once(xml,anchor, f'<loc>{url}</loc>\n    <lastmod>{date}</lastmod>\n  </url>\n  <url>\n    '+anchor)
    xml = re.sub(r'('+re.escape(anchor)+r'\s*<lastmod>)[^<]+',lambda m:m[1]+date,xml)
    ElementTree.fromstring(xml)
    directory = ROOT/'llms.txt'
    lines = directory.read_text().splitlines()
    offset = next(i for i,x in enumerate(lines) if x.startswith('- [Sync Socials blog]'))+1
    lines.insert(offset, f"- [{title}]({url}) {post['summary']}")
    growth = ROOT/'growth.js'
    return {folder/'index.html':article,home_file:home,sitemap:xml,directory:'\n'.join(lines)+'\n',
            growth:label_map(growth.read_text(),[*posts,slug])}


if __name__=='__main__':
    day = today()
    if sys.argv[1:] == ['status']:
        posts = catalog()
        print(json.dumps({**quota(posts,day), 'headlines':[p['headline'] for p in posts.values()]},indent=2))
    elif len(sys.argv)==3 and sys.argv[1]=='build':
        for file,text in build(sys.argv[2],day).items():
            file.write_text(text)
            print(file.relative_to(ROOT))
    else:
        raise SystemExit('Usage: tools/publish-blog.py status | build <slug>')
