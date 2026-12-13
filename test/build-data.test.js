import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  parseCsv, itemLearnLevels, orangeLevel, reagentLists, craftedReagents, craftingLoops,
} from '../scripts/build-data.mjs';
import { trainerLevels } from '../scripts/import-trainer-levels.mjs';

test('parseCsv: quotes, doubled quotes, commas and CRLF', () => {
  const rows = parseCsv('Name_lang,ID\r\n"Smelt Iron",3307\r\n"Say ""hi"", then go",5\r\nLil\' Smoky,7\r\n');
  assert.deepEqual(rows, [
    { Name_lang: 'Smelt Iron', ID: '3307' },
    { Name_lang: 'Say "hi", then go', ID: '5' },
    { Name_lang: "Lil' Smoky", ID: '7' },
  ]);
});

test('parseCsv: no trailing newline', () => {
  assert.deepEqual(parseCsv('a,b\n1,2'), [{ a: '1', b: '2' }]);
});

test('itemLearnLevels: a recipe item gives the level for the recipe it teaches', () => {
  const levels = itemLearnLevels({
    items: [
      { ID: '728', Display_lang: 'Recipe: Westfall Stew', RequiredSkill: '185', RequiredSkillRank: '75' },
      { ID: '2404', Display_lang: 'Deprecated Pattern: Light Winter Cloak', RequiredSkill: '165', RequiredSkillRank: '30' },
      { ID: '1', Display_lang: 'Pattern: Something OLD', RequiredSkill: '165', RequiredSkillRank: '125' },
      { ID: '2', Display_lang: 'Phytoblade', RequiredSkill: '182', RequiredSkillRank: '100' }, // not a recipe
    ],
    itemXEffects: [
      { ItemID: '728', ItemEffectID: '10' }, { ItemID: '728', ItemEffectID: '11' },
      { ItemID: '2404', ItemEffectID: '20' }, { ItemID: '2404', ItemEffectID: '21' },
      { ItemID: '1', ItemEffectID: '30' }, { ItemID: '1', ItemEffectID: '31' },
      { ItemID: '2', ItemEffectID: '40' },
    ],
    itemEffects: [
      { ID: '10', SpellID: '402265' }, { ID: '11', SpellID: '2543' },
      { ID: '20', SpellID: '402265' }, { ID: '21', SpellID: '2156' },
      { ID: '30', SpellID: '402265' }, { ID: '31', SpellID: '7000' },
      { ID: '40', SpellID: '14119' },
    ],
    spellEffects: [
      { SpellID: '402265', Effect: '36' }, { SpellID: '2543', Effect: '24' },
      { SpellID: '2156', Effect: '24' }, { SpellID: '7000', Effect: '24' }, { SpellID: '14119', Effect: '2' },
    ],
  });
  assert.deepEqual([...levels], [['2543', [{ skill: 185, rank: 75 }]]]);
});

test('orangeLevel: the lowest known level, only when no higher than yellow', () => {
  assert.equal(orangeLevel(110, [90, 70, undefined]), 70);
  assert.equal(orangeLevel(25, [undefined, undefined, 1]), 1);
  assert.equal(orangeLevel(165, [165]), 165);
  assert.equal(orangeLevel(295, [300]), undefined);
  assert.equal(orangeLevel(100, []), undefined);
});

test('reagentLists: pairs each item with its count and skips empty slots', () => {
  const lists = reagentLists([{ SpellID: '26085', Reagent_0: '14048', Reagent_1: '0', Reagent_2: '14341',
    ReagentCount_0: '3', ReagentCount_1: '0', ReagentCount_2: '1' }]);
  assert.deepEqual([...lists], [[26085, [[14048, 3], [14341, 1]]]]);
});

test('craftedReagents: smelting beats a transmute, 0 means 1, and leather stays raw', () => {
  const effect = (/** @type {number} */ spell, /** @type {number} */ item, makes = '1') => (
    { SpellID: String(spell), Effect: '24', EffectItemType: String(item), EffectBasePointsF: makes });
  const recipes = [
    { id: 1, name: 'Transmute: Iron to Gold', reagents: [[3575, 1]] },
    { id: 3, name: 'Smelt Gold', reagents: [[2776, 1]] },
    { id: 4, name: 'Smelt Gold Again', reagents: [[2776, 1]] },
    { id: 5, name: 'Silver Contact', reagents: [[2842, 1]] },
    { id: 6, name: 'SAF-T Tabs', reagents: [[2589, 1]] },
    { id: 7, name: 'Medium Leather', reagents: [[2318, 4]] },
    { id: 8, name: 'Everything', reagents: [[3577, 1], [4404, 1], [260784, 1], [2319, 1]] },
    { id: 9, name: 'Not a reagent', reagents: [[2589, 1]] },
  ];
  const crafted = craftedReagents(/** @type {any} */ (recipes), [
    effect(1, 3577), effect(4, 3577), effect(3, 3577), effect(5, 4404, '5'), effect(6, 260784, '0'),
    effect(7, 2319), effect(9, 999),
  ]);
  assert.deepEqual([...crafted], [
    [3577, { recipe: 3, makes: 1 }], [4404, { recipe: 5, makes: 5 }], [260784, { recipe: 6, makes: 1 }],
  ]);
});

test('craftingLoops: finds items that lead back to themselves', () => {
  const crafted = new Map([[10, { recipe: 1 }], [20, { recipe: 2 }], [30, { recipe: 3 }]]);
  /** @type {Map<number, [number, number][]>} */
  const reagents = new Map([[1, [[20, 1]]], [2, [[10, 1]]], [3, [[10, 1]]]]);
  assert.deepEqual(craftingLoops(crafted, reagents), [10, 20]);
  reagents.set(2, [[99, 1]]);
  assert.deepEqual(craftingLoops(crafted, reagents), []);
});

test('trainerLevels: keeps recipes, drops rank spells, lowest level per spell', () => {
  const levels = trainerLevels([
    [8760, 120, [120, 130, 135, 140], 'Azure Silk Hood'],
    [3908, 9999, null, 'Tailoring'],
    [12180, 200, null, 'Tailoring'],
    [2662, 15, [15, 50, 70, 90], 'Copper Chain Pants'],
    [2662, 20, [20, 50, 70, 90], 'Copper Chain Pants'],
  ]);
  assert.deepEqual(levels, [
    { id: 2662, name: 'Copper Chain Pants', learnedAt: 15 },
    { id: 8760, name: 'Azure Silk Hood', learnedAt: 120 },
  ]);
  assert.throws(() => trainerLevels([{ id: 1 }]));
});
