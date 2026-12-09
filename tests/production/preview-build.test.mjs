import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, relative, sep } from 'node:path';
import { test } from 'node:test';
import { DIST, filesUnder, htmlUrls, localFile, tags } from '../lib/site-files.mjs';

const read = file => readFileSync(file, 'utf8');

test('deck preview publishes only the root redirect and deck page', () => {
  const files = filesUnder(DIST).map(file => relative(DIST, file).split(sep).join('/'));
  const htmlPages = files.filter(file => file.endsWith('.html')).sort();

  assert.deepEqual(htmlPages, ['deck/index.html', 'index.html']);
  assert.ok(files.some(file => file.startsWith('assets/')), 'Deck assets must be emitted');
  assert.ok(!files.some(file => /^(?:concepts|brandkit)\//.test(file)), 'Other page families must not be published');

  const root = read(join(DIST, 'index.html'));
  const refresh = tags(root).find(tag => tag.name === 'meta' && tag.attrs['http-equiv']?.toLowerCase() === 'refresh');
  assert.equal(refresh?.attrs.content, '0; url=/deck/');
  assert.match(root, /<a\b[^>]*href="\/deck\/"[^>]*>[^<]*\S[^<]*<\/a>/i);
});

test('deck preview local assets resolve from the published output', () => {
  const owner = join(DIST, 'deck/index.html');
  const html = read(owner);
  const resources = htmlUrls(html);

  assert.ok(resources.length > 0, 'Deck must reference emitted local media');
  for (const url of resources) localFile(url, owner, DIST);
});

test('deck preview ships without speaker notes', () => {
  const html = read(join(DIST, 'deck/index.html'));

  assert.ok(!/class="deck-notes"/.test(html), 'Speaker note blocks must not be published');
  assert.ok(!html.includes('Hi everyone, thanks for making time'), 'Slide 1 script must not be published');
  assert.match(html, /data-deck-notes-panel/, 'Notes panel shell stays so the controller boots');
});

test('deck preview ships without the presenter pace clock', () => {
  const html = read(join(DIST, 'deck/index.html'));

  assert.ok(!/data-deck-clock/.test(html), 'Pace clock element and hint must not be published');
  assert.ok(!/\bdata-at=/.test(html), 'Planned minute marks must not be published');
  assert.ok(!html.includes('clock</'), 'Clock key hint must not be published');
});

test('root redirects server-side so the fallback page never flashes', () => {
  const toml = readFileSync(fileURLToPath(new URL('../../netlify.toml', import.meta.url)), 'utf8');
  assert.match(toml, /\[\[redirects\]\]\s+from = "\/"\s+to = "\/deck\/"\s+status = 302\s+force = true/);

  const root = read(join(DIST, 'index.html'));
  assert.match(root, /main\s*\{[^}]*opacity:\s*0[^}]*animation:[^}]*3s/, 'Fallback link must stay hidden at first');
});
