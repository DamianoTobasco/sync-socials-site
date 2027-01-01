import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {runInNewContext} from 'node:vm';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const script = read('draft-exercises.js');
const week = '?utm_source=facebook&utm_medium=organic_social&utm_campaign=ss_draft_week1&utm_content=';
const prints = week + 'prints_claude';
const mugs = week + 'mugs_chatgpt';

function render(pathname, search, clipboard) {
  const fields = {h2: {}, 'h2 + p': {}, '#first-draft': {}};
  const lines = [];
  const append = (...nodes) => lines.push(...nodes);
  const link = {closest: () => ({before: append})};
  const drafts = {querySelector: key => key === 'a[href="#preview"]' ? link : fields[key], append};
  let button;
  function createElement(tag) {
    if (tag === 'button') {
      button = {setAttribute(k, v) { this[k] = v; }, addEventListener(k, fn) { this[k] = fn; }};
      return button;
    }
    return {after() {}, append() {}};
  }
  const document = {getElementById: id => id === 'drafts' && drafts, createElement};
  const location = Object.freeze({pathname, search});
  runInNewContext(script, {location, document, URLSearchParams, navigator:{clipboard}, clearTimeout() {}, setTimeout() {}});
  return {button, fields, lines: lines.map(node => node.textContent).join(' ')};
}

test('the two guides select the exercise before enabling the copy button', () => {
  for (const guide of ['claude','chatgpt']) {
    assert.match(read(guide + '.html'), /id="first-draft".*src="draft-exercises\.js\?v=1".*src="script\.js\?v=/s);
  }
});

test('the print shop saves once, then edits the original draft', () => {
  const {fields, lines} = render('/claude.html', prints);
  assert.equal(fields['#first-draft'].textContent, 'Save one new text draft in Sync Socials called Print orders. Use the caption ‘Orders close at noon.’ Select no accounts. Don’t schedule or publish. Show me the draft link.');
  assert.match(lines, /same Claude chat.*Change noon to 2 pm in the draft you just saved.*Reopen the first link.*Draft · Not scheduled/);
});

test('only the second button copies the edit, with an honest clipboard fallback', async () => {
  const requests = [];
  const clipboard = {writeText: async text => requests.push(text)};
  assert.equal(render('/claude.html', prints).button, undefined);
  assert.equal(render('/chatgpt.html', mugs, clipboard).button, undefined);
  const {button} = render('/claude.html', prints, clipboard);
  assert.equal(button.textContent, 'Copy edit prompt');
  assert.equal(button['aria-live'], 'polite');
  assert.deepEqual(requests, []);
  await button.click();
  assert.deepEqual(requests, ['Change noon to 2 pm in the draft you just saved. Keep everything else the same. Leave it unscheduled and show me the link.']);
  assert.equal(button.textContent, 'Edit prompt copied');
  const denied = render('/claude.html', prints, {writeText: async () => { throw Error('blocked'); }});
  await denied.button.click();
  assert.match(denied.button.textContent, /manually/);
});

test('Facebook click IDs do not alter the pottery prompt or enter the guide', () => {
  const result = render('/chatgpt.html', mugs + '&fbclid=ignored');
  assert.deepEqual(result, render('/chatgpt.html', mugs));
  assert.equal(result.fields['#first-draft'].textContent, 'Save one text draft in Sync Socials called Mug drop. Use the exact caption ‘Blue mugs land Friday at 4.’ Select no accounts. Don’t schedule or publish. Show me the draft link.');
  assert.match(result.fields['h2 + p'].textContent, /@, select Sync Socials/);
  assert.match(result.lines, /Close the chat.*open Drafts.*Mug drop.*Draft · Not scheduled/);
});

test('preserve ordinary, ambiguous, mismatched and unrelated visits', () => {
  for (const [path, query] of [['/claude.html', prints], ['/chatgpt.html', mugs]]) {
    const fallback = render(path, '');
    for (const variant of [path === '/claude.html' ? mugs : prints, query + '&ref=partner',
      query + '&fbclid=a&fbclid=b', query + '&unknown=1', query + 'x',
      query.replace('facebook', 'unknown'), query.replace('organic_social', 'post'),
      query.replace('week1', 'week2'), query.replace('utm_source=facebook&', ''),
      ...Array.from(new URLSearchParams(query), ([key, value]) => query + '&' + key + '=' + value)]) {
      assert.deepEqual(render(path, variant), fallback, variant);
    }
    assert.deepEqual(render('/nested' + path, query), fallback);
  }
});
