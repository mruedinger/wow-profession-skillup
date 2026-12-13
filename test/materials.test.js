import { test } from 'node:test';
import assert from 'node:assert/strict';
import { breakdown } from '../js/materials.js';

// Items: 1 ore, 2 bar, 3 contact, 4 cloth, 5 bolt, 6 thread, 7 widget.
const sources = new Map([
  [2, { makes: 1, reagents: [[1, 1]] }],
  [3, { makes: 2, reagents: [[2, 1]] }],
  [5, { makes: 1, reagents: [[4, 5]] }],
  [7, { makes: 1, reagents: [[2, 3], [3, 1]] }],
]);

test('a crafted reagent becomes its materials; others are unchanged', () => {
  const b = breakdown([[5, 3], [6, 1]], 136, sources);
  assert.deepEqual([...b.raw], [[4, 2040], [6, 136]]);
  assert.deepEqual([...b.crafts], [[5, 408]]);
});

test('two crafting steps are traced all the way back, with whole crafts', () => {
  // 145 contacts at 2 per craft is 73 crafts, so 73 bars and 73 ore.
  const b = breakdown([[3, 1]], 145, sources);
  assert.deepEqual([...b.raw], [[1, 73]]);
  assert.deepEqual([...b.crafts], [[2, 73], [3, 73]]);
});

test('per craft, without rounding to whole crafts', () => {
  // 1 contact at 2 per craft is half a craft: half a bar, half an ore.
  const b = breakdown([[3, 1], [6, 2]], 1, sources, { whole: false });
  assert.deepEqual([...b.raw], [[1, 0.5], [6, 2]]);
  assert.deepEqual([...b.crafts], [[2, 0.5], [3, 0.5]]);
});

test('a shared intermediate is added up before rounding', () => {
  // 3 widgets need 9 bars and 3 contacts; 1 more contact each makes 6 contacts: 3 crafts, 3 bars.
  const b = breakdown([[7, 1], [3, 1]], 3, sources);
  assert.deepEqual([...b.crafts], [[2, 12], [3, 3], [7, 3]]);
  assert.deepEqual([...b.raw], [[1, 12]]);
});

test('a recipe with nothing crafted in it has no crafts', () => {
  const b = breakdown([[4, 2]], 73, sources);
  assert.deepEqual([...b.raw], [[4, 146]]);
  assert.equal(b.crafts.size, 0);
});
