import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalize, buildIndex, search } from '../js/search.js';

const index = buildIndex([
  { id: 1, name: 'Smelt Iron', profession: 'Mining', yellow: 130, gray: 140 },
  { id: 2, name: 'Iron Buckle', profession: 'Blacksmithing', yellow: 150, gray: 175 },
  { id: 3, name: 'Copper Chain Belt', profession: 'Blacksmithing', yellow: 70, gray: 110 },
  { id: 4, name: 'Ironforge Breastplate', profession: 'Blacksmithing', yellow: 200, gray: 220 },
  { id: 5, name: "Lil' Smoky", profession: 'Engineering', yellow: 205, gray: 205 },
  { id: 6, name: 'Enchant Bracer - Minor Health', profession: 'Enchanting', yellow: 80, gray: 120 },
  { id: 7, name: 'Iron Buckle', profession: 'Blacksmithing', yellow: 140, gray: 165 },
]);

/** @param {string} q */
const names = (q) => search(index, q).results.map((r) => `${r.name}|${r.yellow}`);

test('normalize: case, punctuation and apostrophes', () => {
  assert.equal(normalize("  Lil' SMOKY "), 'lil smoky');
  assert.equal(normalize('Enchant Bracer - Minor Health'), 'enchant bracer minor health');
  assert.equal(normalize('Stormrider’s Leather'), 'stormriders leather');
});

test('empty or blank query finds nothing', () => {
  assert.deepEqual(search(index, ''), { results: [], total: 0 });
  assert.deepEqual(search(index, '  - '), { results: [], total: 0 });
});

test('partial names, any case; name prefixes rank first', () => {
  assert.deepEqual(names('IRON'), [
    'Iron Buckle|140', 'Iron Buckle|150', 'Ironforge Breastplate|200', 'Smelt Iron|130',
  ]);
  assert.deepEqual(names('ron'), [
    'Iron Buckle|140', 'Iron Buckle|150', 'Ironforge Breastplate|200', 'Smelt Iron|130',
  ]);
});

test('every word must match, in the name or the profession', () => {
  assert.deepEqual(names('iron mining'), ['Smelt Iron|130']);
  assert.deepEqual(names('bracer health'), ['Enchant Bracer - Minor Health|80']);
  assert.deepEqual(names('bracer stamina'), []);
});

test('punctuation in the query is ignored', () => {
  assert.deepEqual(names('LIL SMO'), ["Lil' Smoky|205"]);
  assert.deepEqual(names("lil' smoky"), ["Lil' Smoky|205"]);
  assert.deepEqual(names('bracer - minor'), ['Enchant Bracer - Minor Health|80']);
});

test('limit caps results but total counts every match', () => {
  const { results, total } = search(index, 'iron', 2);
  assert.equal(results.length, 2);
  assert.equal(total, 4);
});
