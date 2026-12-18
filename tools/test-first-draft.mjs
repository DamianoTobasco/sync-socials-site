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
    assert.match(prompt, /^Save (?:a|one) text draft in Sync Socials /);
    if (name === 'claude') {
      assert.match(prompt, /No hashtags, media or social accounts\. Leave it unscheduled\./);
    } else {
      assert.match(prompt, /Select no accounts\. Do not schedule or publish\./);
    }
  });
  assert.match(page, /<div hidden><button [^>]*data-copy-first-draft/);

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
