/**
 * The Small Goods demo is deployed from this repo's root (vercel.json here) or
 * from demo/site (its own vercel.json): both must serve the same routes, and
 * the root one must not run this repo's build, which has no `public` folder.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

const read = (p: string) => JSON.parse(readFileSync(p, 'utf8')) as Record<string, unknown>;

test('the root vercel.json serves demo/site as it is, with the same routes as demo/site/vercel.json', () => {
  const root = read('vercel.json');
  const site = read('demo/site/vercel.json');
  assert.equal(root.outputDirectory, 'demo/site');
  assert.equal(root.buildCommand, null, 'no build: the site is plain HTML');
  assert.equal(root.installCommand, null);
  assert.deepEqual(root.rewrites, site.rewrites);
  assert.equal(root.cleanUrls, site.cleanUrls);
  for (const r of root.rewrites as { destination: string }[]) {
    assert.ok(existsSync(`demo/site${r.destination}.html`), `${r.destination} has a page`);
  }
});
