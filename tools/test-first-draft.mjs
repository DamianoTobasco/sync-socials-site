import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';

const script = readFileSync(new URL('../script.js', import.meta.url), 'utf8');
const start = script.indexOf("document.querySelectorAll('[data-copy-first-draft]')");
assert.ok(start > 0);

for (const name of ['chatgpt', 'claude']) {
  const page = readFileSync(new URL('../' + name + '.html', import.meta.url), 'utf8');
  const prompt = page.match(/<blockquote id="first-draft">([^<>]+)<\/blockquote>/)[1];
  test(name + ' asks for a draft without selecting accounts or scheduling', () => {
    if (name === 'claude') {
      assert.match(prompt, /^Save (?:a|one) text draft in Sync Socials /);
      assert.match(prompt, /No hashtags, media or social accounts\. Leave it unscheduled\./);
    } else {
      // Exact first starter from the published 1.0.5 interface.defaultPrompt.
      assert.equal(prompt, "Save and show a text draft for a fictional cafe's Friday cinnamon rolls. Select no accounts. Don't schedule or publish.");
    }
  });
  assert.match(page, /<div hidden><button [^>]*data-copy-first-draft/);

  if (name === 'chatgpt') {
    const facts = readFileSync(new URL('../llms.txt', import.meta.url), 'utf8').split('## ChatGPT account linking')[1].split('## Claude plugin')[0];
    test('ChatGPT guides visitors through authorization and selecting the plugin before the free draft', () => {
      const intro = page.slice(page.indexOf('id="connection"'), page.indexOf('class="guide-toc"'));
      assert.match(intro, /https:\/\/chatgpt\.com\/plugins\/plugin_asdk_app_6aa34384b94c8191b55a7ec5877ee11f/);
      assert.match(intro, /Install plugin.*Connect.*workspace owner.*Allow access.*id="drafts"/s);
      assert.match(intro, /@.*select.*Sync Socials.*id="first-draft".*data-copy-first-draft/s);
      assert.match(intro, /href="https:\/\/chatgpt\.com\/" target="_blank" rel="noreferrer"/);
      assert.doesNotMatch(intro, /mode=signup/);
      assert.match(intro, /No card, trial, social account or API key/);
      assert.ok(facts.includes('> ' + prompt));
    });
    test('ChatGPT shows how to recover an existing draft before trying another save', () => {
      assert.match(page, /Draft · Not scheduled.*href="#draft-help"/s);
      assert.match(page, /id="draft-help".*same Sync Socials account and workspace.*next=%2Fapp%2Fdrafts.*href="#drafts"/s);
      assert.match(facts, /same Sync Socials account and workspace before/);
      assert.match(page, /id="preview".*Connect a social account.*leaves the post unscheduled/s);
    });
  }

  if (name === 'claude') {
    const facts = readFileSync(new URL('../llms.txt', import.meta.url), 'utf8').split('## Claude plugin and hosted connector')[1];
    test('Claude leads with the included connector and draft before any custom setup', () => {
      const start = page.slice(page.indexOf('id="connection"'), page.indexOf('id="manual-connection"'));
      assert.match(start, /https:\/\/claude\.ai\/customize\/plugins\/id\//);
      assert.match(start, /Added.*Connectors.*Allow access/s);
      assert.match(start, /id="drafts".*Connected.*Try in chat.*data-copy-first-draft/s);
      assert.match(start, /href="https:\/\/claude\.ai\/new"/);
      assert.doesNotMatch(start, /OAuth client ID|custom connector/);
      const manual = page.match(/<details [^>]*id="manual-connection"[^>]*>.*?<\/details>/s)?.[0];
      assert.ok(manual);
      assert.doesNotMatch(manual, /<details [^>]*\bopen\b/);
      assert.match(manual, /<summary>[^<]*missing[^<]*<\/summary>.*OAuth client ID/s);
      assert.match(facts, /Only if Sync Socials is missing from Connectors/);
    });

    test('Claude shows the same save request, permission and recovery path to visitors and assistants', () => {
      assert.ok(facts.includes('> ' + prompt));
      for (const source of [page, facts]) {
        assert.match(source, /Save Text Draft.*Allow once/);
        assert.match(source, /same Sync Socials account.*workspace/);
        assert.match(source, /connected X account on active paid Growth after the trial/);
        assert.doesNotMatch(source, /X instructions are awaiting|Use the dashboard for X/i);
      }
    });
  }

  function setup(clipboard) {
    const button = { parentElement: { hidden: true }, addEventListener(event, fn) { this[event] = fn; } };
    const document = {
      querySelectorAll: selector => selector === '[data-copy-first-draft]' ? [button] : [],
      getElementById: id => id === 'first-draft' && { textContent: prompt }
    };
    runInNewContext(script.slice(start), {document, navigator: {clipboard}, setTimeout() {}, clearTimeout() {}});
    return button;
  }
  test(name + ' copies only the visible draft request on click', async () => {
    let copied;
    const button = setup({writeText: async text => {copied = text;}});
    assert.equal(button.parentElement.hidden, false);
    assert.equal(copied, undefined);
    await button.click();
    assert.equal(copied, prompt);
    assert.equal(button.textContent, 'Prompt copied');
  });
  test(name + ' does not claim success on clipboard failure', async () => {
    assert.equal(setup().parentElement.hidden, true);
    const button = setup({writeText: async () => {throw new Error('denied');}});
    await button.click();
    assert.match(button.textContent, /manually/);
  });
}
