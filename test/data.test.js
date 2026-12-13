// Checks the bundled recipe data, so a bad refresh fails CI rather than reaching the site.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { breakdown } from '../js/materials.js';

const data = JSON.parse(await readFile(new URL('../data/recipes.json', import.meta.url), 'utf8'));
/** @type {{ id: number, name: string, profession: string, orange?: number, yellow: number, gray: number,
 *   reagents?: [number, number][] }[]} */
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
    if ('orange' in r) assert.ok(Number.isInteger(r.orange) && r.orange >= 1 && r.orange <= r.yellow, at);
  }
});

test('most recipes have an orange level', () => {
  const known = recipes.filter((r) => r.orange !== undefined).length;
  assert.ok(known >= recipes.length * 0.8, `${known} of ${recipes.length}`);
});

/** @param {string} profession @param {string} name */
function levels(profession, name) {
  const r = recipes.find((x) => x.profession === profession && x.name === name);
  assert.ok(r, name);
  return [r.orange, r.yellow, r.gray];
}

test('orange levels: checked against the game and Wowhead', () => {
  // Recipe item, checked on Wowhead: "Requires Cooking (75)".
  assert.deepEqual(levels('Cooking', 'Westfall Stew'), [75, 115, 155]);
  // Trainer levels, checked at a Blacksmithing trainer in game.
  assert.deepEqual(levels('Blacksmithing', 'Copper Chain Pants'), [15, 50, 90]);
  assert.deepEqual(levels('Blacksmithing', 'Coarse Sharpening Stone'), [40, 40, 55]);
  // Trainer level from Wowhead.
  assert.deepEqual(levels('Tailoring', 'Azure Silk Hood'), [120, 130, 140]);
  // Learned with the profession.
  assert.deepEqual(levels('Tailoring', 'Bolt of Linen Cloth'), [1, 25, 50]);
  // Orange, yellow and gray all the same: no skill-ups (Wowhead shows 165 for every colour).
  assert.deepEqual(levels('Mining', 'Smelt Steel'), [165, 165, 165]);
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

const sources = new Map(Object.entries(data.crafted).map(([item, c]) => [Number(item), {
  makes: c.makes, reagents: recipes.find((r) => r.id === c.recipe)?.reagents,
}]));
/** @param {Map<number, number>} counts */
const named = (counts) => Object.fromEntries([...counts].map(([item, n]) => [data.items[item], n]));
/** @param {string} profession @param {string} name */
const reagentsOf = (profession, name) => recipes.find((r) => r.profession === profession && r.name === name)?.reagents;

test('every recipe but Disenchant has reagents, and every crafted reagent has a recipe', () => {
  assert.deepEqual(recipes.filter((r) => !r.reagents).map((r) => r.name), ['Disenchant']);
  for (const r of recipes) {
    for (const [item, count] of r.reagents ?? []) {
      assert.ok(Number.isInteger(item) && item > 0 && Number.isInteger(count) && count > 0, JSON.stringify(r));
    }
  }
  for (const [item, s] of sources) assert.ok(s.reagents && s.makes >= 1, String(item));
});

test('every recipe can be traced to raw materials', () => {
  for (const r of recipes) {
    if (!r.reagents) continue;
    const { raw } = breakdown(r.reagents, 1, sources);
    assert.ok(raw.size > 0 && [...raw.values()].every((n) => n > 0), r.name);
  }
});

test('breakdown: bolts become cloth; it stops at leather, essences and ore', () => {
  const belt = breakdown(reagentsOf('Tailoring', 'Runecloth Belt'), 136, sources);
  assert.deepEqual(named(belt.raw), { Runecloth: 2040, 'Rune Thread': 136 });
  assert.deepEqual(named(belt.crafts), { 'Bolt of Runecloth': 408 });
  const leather = breakdown(reagentsOf('Leatherworking', 'Rugged Armor Kit'), 1, sources);
  assert.deepEqual(named(leather.raw), { 'Rugged Leather': 5 });
  // Silver Contact makes 5 per craft.
  assert.equal(sources.get(4404)?.makes, 5);
  assert.deepEqual(named(breakdown([[3577, 1], [7076, 2]], 1, sources).raw), { 'Gold Ore': 1, 'Essence of Earth': 2 });
});
