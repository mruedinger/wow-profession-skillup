// Checks the bundled recipe data, so a bad refresh fails CI rather than reaching the site.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const data = JSON.parse(await readFile(new URL('../data/recipes.json', import.meta.url), 'utf8'));
/** @type {{ id: number, name: string, profession: string, yellow: number, gray: number }[]} */
const recipes = data.recipes;

test('recipe data is from Forever and well formed', () => {
  assert.equal(data.product, 'wowf');
  assert.ok(recipes.length > 1000, `${recipes.length} recipes`);
  for (const r of recipes) {
    const at = JSON.stringify(r);
    assert.ok(Number.isInteger(r.id) && r.id > 0, at);
    assert.ok(typeof r.name === 'string' && r.name.trim() === r.name && r.name !== '', at);
    assert.ok(Number.isInteger(r.yellow) && Number.isInteger(r.gray), at);
    assert.ok(r.yellow >= 1 && r.gray >= r.yellow && r.gray <= 999, at);
  }
});

test('every crafting profession has recipes', () => {
  const professions = new Set(recipes.map((r) => r.profession));
  for (const p of ['Alchemy', 'Blacksmithing', 'Cooking', 'Enchanting', 'Engineering', 'First Aid',
    'Leatherworking', 'Mining', 'Tailoring']) {
    assert.ok(professions.has(p), p);
  }
});

test('no exact duplicates', () => {
  const keys = recipes.map((r) => `${r.profession}|${r.name}|${r.yellow}|${r.gray}`);
  assert.equal(new Set(keys).size, keys.length);
});

test('Disenchant is 20 to 60 (checked in game)', () => {
  const d = recipes.find((r) => r.name === 'Disenchant');
  assert.ok(d);
  assert.equal(d.profession, 'Enchanting');
  assert.deepEqual([d.yellow, d.gray], [20, 60]);
});
