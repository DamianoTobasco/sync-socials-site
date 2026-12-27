"""Exercise a full release in a disposable checkout. No networking or Git writes."""
import datetime as dt
import importlib.util
import json
from pathlib import Path
import shutil
import tempfile
import unittest
from xml.etree import ElementTree

spec = importlib.util.spec_from_file_location("publisher", Path(__file__).with_name('publish-blog.py'))
b = importlib.util.module_from_spec(spec)
spec.loader.exec_module(b)
TUE = dt.date(2027, 1, 5)
FRI = TUE + dt.timedelta(days=3)


class PublishTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        src, root = b.ROOT, Path(temp.name).resolve()
        def restore():
            b.ROOT, b.BLOG = src, src/'blog'
        self.addCleanup(restore)
        b.ROOT, b.BLOG = root, root/'blog'
        # Keep the test stable as more guides are added.
        for key in b.STARTERS:
            shutil.copytree(src/'blog'/key,b.BLOG/key)
        for name in ('blog/index.html','sitemap.xml','llms.txt','growth.js','chatgpt.html'):
            shutil.copy(src/name,root/name)
        (root/'help').mkdir()
        shutil.copy(src/'help/timezones.html',root/'help/timezones.html')
        page = b.BLOG/'index.html'
        text = page.read_text()
        match = b.SCHEMA.search(text)
        obj = json.loads(match[1])
        obj['blogPost'] = [p for p in obj['blogPost'] if p['url'].rstrip('/').split('/')[-1] in b.STARTERS]
        page.write_text(text.replace(match[0],b.ld(obj)))
        self.post = dict(headline='The calendar for a new team',accent='calendar',topic='Calendar',
                         description='Dates & teams',summary='An example',alt='A calendar',
                         related='chatgpt-linkedin-week',lead='Review your schedule.',
                         sections=[dict(id='check',nav='Check',title='Check dates',blocks=[
                             {'p':'Check the [zone](/help/timezones.html) in [ChatGPT](/chatgpt.html).'}]),
                             dict(id='verify',nav='Verify',title='Confirm',blocks=[{'example':'<script>test</script>'}])])
        self.folder = b.BLOG/'sample'
        self.folder.mkdir()
        for name,raw in [('cover.webp',b'RIFF1234WEBP'),('share.jpg',b'\xff\xd8\xff')]:
            (self.folder/name).write_bytes(raw)

    def run_build(self):
        (self.folder/'post.json').write_text(json.dumps(self.post))
        return b.build('sample', TUE)

    def test_day_and_week_caps(self):
        posts = {'one':dict(datePublished=TUE.isoformat())}
        self.assertFalse(b.quota(posts,TUE)['available'])
        self.assertFalse(b.quota(posts,TUE+dt.timedelta(days=1))['available'])
        self.assertTrue(b.quota(posts,FRI)['available'])
        posts['two']=dict(datePublished=(TUE+dt.timedelta(days=1)).isoformat())
        self.assertFalse(b.quota(posts,FRI)['available'])
        self.assertTrue(b.quota(posts,TUE+dt.timedelta(days=7))['available'])

    def test_archive_and_article(self):
        output=self.run_build()
        article=output[self.folder/'index.html']
        self.assertIn('Dates &amp; teams',article)
        self.assertIn('&lt;script&gt;test',article)
        self.assertNotIn('<script>test',article)
        self.assertIn('<b>ChatGPT</b>Turn one video into five LinkedIn posts with ChatGPT',article)
        self.assertIn('/blog/sample/cover.webp',article)
        data=json.loads(b.SCHEMA.search(article)[1])
        self.assertEqual(data['headline'],self.post['headline'])
        self.assertEqual(data['datePublished'],TUE.isoformat())
        self.assertEqual(data['url'],b.HOME+'sample/')
        self.assertIn('entry.blog.sample',output[b.ROOT/'growth.js'])
        self.assertIn(data['url'],output[b.ROOT/'llms.txt'])
        xml=output[b.ROOT/'sitemap.xml']
        ElementTree.fromstring(xml)
        self.assertEqual(xml.count('<loc>'+data['url']+'</loc>'),1)
        index=output[b.BLOG/'index.html']
        for slug in ['sample',*b.STARTERS]:
            self.assertIn('href="/blog/'+slug+'/"',index)
        for lesson in ('cafe-claude-draft-holiday-hours', 'real-estate-open-house-post'):
            self.assertIn(f'href="https://ynteractive.com/content/sync-socials-{lesson}"', index)
        self.assertFalse((self.folder/'index.html').exists())

    def test_duplicate_broken_link_and_missing_example(self):
        self.post.update(headline='How to draft holiday hours in Claude',accent='holiday')
        with self.assertRaisesRegex(ValueError,'duplicate'):
            self.run_build()
        self.post.update(headline='A calendar for a new team',accent='calendar')
        self.post['sections'][1]['blocks']=[{'p':'Try [this](/not-real.html)'}]
        with self.assertRaisesRegex(ValueError,'Missing page'):
            self.run_build()
        self.post['sections'][1]['blocks']=[{'p':'A general opinion'}]
        with self.assertRaisesRegex(ValueError,'worked example'):
            self.run_build()

    def test_disallows_untrusted_links_and_reused_art(self):
        for link in ('//other.com','/../../file','javascript:alert','file:///x'):
            with self.assertRaises(ValueError):
                b.inline('[Example]('+link+')',set())
        shutil.copy(self.folder/'cover.webp',b.BLOG/'other.webp')
        with self.assertRaisesRegex(ValueError,'Reused artwork'):
            self.run_build()


if __name__=='__main__':
    unittest.main()
